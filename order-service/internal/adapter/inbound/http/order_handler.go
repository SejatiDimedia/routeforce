package http

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type CreateOrderRequestBody struct {
	ID              string                             `json:"id,omitempty"`
	StoreID         string                             `json:"store_id"`
	VisitID         *string                            `json:"visit_id,omitempty"`
	Channel         string                             `json:"channel"`
	Status          string                             `json:"status,omitempty"`
	Items           []application.CreateOrderItemInput `json:"items"`
	CreatedAtClient time.Time                          `json:"created_at_client,omitempty"`
}

type UpdateOrderRequestBody struct {
	Items []application.CreateOrderItemInput `json:"items"`
}

// OrderHandler handles HTTP requests related to orders.
type OrderHandler struct {
	createOrderUseCase   *application.CreateOrderUseCase
	getOrderUseCase      *application.GetOrderUseCase
	listOrdersUseCase    *application.ListOrdersUseCase
	updateOrderUseCase   *application.UpdateOrderUseCase
	cancelOrderUseCase   *application.CancelOrderUseCase
	approveOrderUseCase  *application.ApproveOrderUseCase
	rejectOrderUseCase   *application.RejectOrderUseCase
	getAuditTrailUseCase *application.GetOrderAuditTrailUseCase
	invoiceRepo          domain.InvoiceRepository
	outboxRepo           domain.OutboxRepository
	auditTrailRepo       domain.AuditTrailRepository
}

// NewOrderHandler creates a new OrderHandler instance.
func NewOrderHandler(
	createOrderUseCase *application.CreateOrderUseCase,
	getOrderUseCase *application.GetOrderUseCase,
	listOrdersUseCase *application.ListOrdersUseCase,
	updateOrderUseCase *application.UpdateOrderUseCase,
	cancelOrderUseCase *application.CancelOrderUseCase,
) *OrderHandler {
	return &OrderHandler{
		createOrderUseCase: createOrderUseCase,
		getOrderUseCase:    getOrderUseCase,
		listOrdersUseCase:  listOrdersUseCase,
		updateOrderUseCase: updateOrderUseCase,
		cancelOrderUseCase: cancelOrderUseCase,
	}
}

func (h *OrderHandler) WithApproveOrder(approveOrderUseCase *application.ApproveOrderUseCase) *OrderHandler {
	h.approveOrderUseCase = approveOrderUseCase
	return h
}

func (h *OrderHandler) WithRejectOrder(rejectOrderUseCase *application.RejectOrderUseCase) *OrderHandler {
	h.rejectOrderUseCase = rejectOrderUseCase
	return h
}
func (h *OrderHandler) WithAuditTrail(getAuditTrailUseCase *application.GetOrderAuditTrailUseCase) *OrderHandler {
	h.getAuditTrailUseCase = getAuditTrailUseCase
	return h
}

func (h *OrderHandler) WithInvoiceRepo(invoiceRepo domain.InvoiceRepository) *OrderHandler {
	h.invoiceRepo = invoiceRepo
	return h
}

func (h *OrderHandler) WithOutboxRepo(outboxRepo domain.OutboxRepository) *OrderHandler {
	h.outboxRepo = outboxRepo
	return h
}

func (h *OrderHandler) WithAuditTrailRepo(auditTrailRepo domain.AuditTrailRepository) *OrderHandler {
	h.auditTrailRepo = auditTrailRepo
	return h
}

// CreateOrder handles POST /api/v1/orders
func (h *OrderHandler) CreateOrder(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req CreateOrderRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	salesRepID := claims.StaffID
	initialStatus := req.Status
	if initialStatus == "" {
		initialStatus = string(domain.OrderStatusPending)
	}

	output, err := h.createOrderUseCase.Execute(c.UserContext(), application.CreateOrderInput{
		OrderID:         req.ID,
		StoreID:         req.StoreID,
		SalesRepID:      &salesRepID,
		VisitID:         req.VisitID,
		Channel:         req.Channel,
		Status:          initialStatus,
		Items:           req.Items,
		CreatedAtClient: req.CreatedAtClient,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrEmptyStoreID), errors.Is(err, domain.ErrInvalidChannel), errors.Is(err, domain.ErrEmptyItems), errors.Is(err, domain.ErrInvalidQuantity):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrProductNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderAlreadyExists):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": domain.ErrOrderAlreadyExists.Error()})
		case errors.Is(err, domain.ErrInsufficientStock), errors.Is(err, domain.ErrCreditRiskRejected):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, application.ErrCreditRiskUnavailable), errors.Is(err, application.ErrInventoryUnavailable):
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusCreated).JSON(output)
}

// ListOrders handles GET /api/v1/orders
func (h *OrderHandler) ListOrders(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	filter := application.ListOrdersFilter{}

	if storeID := c.Query("store_id"); storeID != "" {
		filter.StoreID = &storeID
	}
	if status := c.Query("status"); status != "" {
		filter.Status = &status
	}

	// Sales Reps can only list their own orders. Supervisors/Owners can list all or filter by rep.
	if claims.Role == domain.RoleSalesRep {
		filter.SalesRepID = &claims.StaffID
	} else if reqRep := c.Query("sales_rep_id"); reqRep != "" {
		filter.SalesRepID = &reqRep
	}

	orders, err := h.listOrdersUseCase.Execute(c.UserContext(), filter)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusOK).JSON(orders)
}

// GetOrderByID handles GET /api/v1/orders/:id
func (h *OrderHandler) GetOrderByID(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	orderID := c.Params("id")
	order, err := h.getOrderUseCase.Execute(c.UserContext(), orderID)
	if err != nil {
		if errors.Is(err, domain.ErrOrderNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	// Sales Reps can only view their own orders
	if claims.Role == domain.RoleSalesRep && order.SalesRepID != nil && *order.SalesRepID != claims.StaffID {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "forbidden: cannot view other sales rep's order"})
	}

	return c.Status(fiber.StatusOK).JSON(order)
}

// UpdateOrder handles PUT /api/v1/orders/:id
func (h *OrderHandler) UpdateOrder(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	orderID := c.Params("id")
	var req UpdateOrderRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	output, err := h.updateOrderUseCase.Execute(c.UserContext(), application.UpdateOrderInput{
		OrderID:    orderID,
		SalesRepID: claims.StaffID,
		Items:      req.Items,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrUnauthorizedOrderAccess):
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderCannotBeModified):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrEmptyItems), errors.Is(err, domain.ErrInvalidQuantity):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(output)
}

// CancelOrder handles POST /api/v1/orders/:id/cancel
func (h *OrderHandler) CancelOrder(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	orderID := c.Params("id")
	isSuper := claims.Role == domain.RoleSupervisor || claims.Role == domain.RoleOwner
	err := h.cancelOrderUseCase.Execute(c.UserContext(), application.CancelOrderInput{
		OrderID:             orderID,
		SalesRepID:          claims.StaffID,
		IsSupervisorOrOwner: isSuper,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrUnauthorizedOrderAccess):
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderCannotBeCancelled):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"message":  "order cancelled successfully",
		"order_id": orderID,
		"status":   string(domain.OrderStatusCancelled),
	})
}

// ApproveOrder handles POST /api/v1/orders/:id/approve
// ApproveOrder handles POST /api/v1/orders/:id/approve
func (h *OrderHandler) ApproveOrder(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	// Only Supervisor or Owner can approve orders
	if claims.Role != domain.RoleSupervisor && claims.Role != domain.RoleOwner {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "forbidden: only supervisor or owner can approve orders"})
	}

	if h.approveOrderUseCase == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "approve order not configured"})
	}

	orderID := c.Params("id")
	type ApproveRequestBody struct {
		Reason string `json:"reason,omitempty"`
	}
	var req ApproveRequestBody
	_ = c.BodyParser(&req)

	approverName := claims.Name
	if approverName == "" {
		approverName = claims.Email
	}

	output, err := h.approveOrderUseCase.Execute(c.UserContext(), application.ApproveOrderInput{
		OrderID:      orderID,
		ApproverID:   claims.StaffID,
		ApproverRole: claims.Role,
		ApproverName: approverName,
		Reason:       req.Reason,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderCannotBeModified):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": "order cannot be approved: only pending orders can be approved"})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"message":                "order approval processed successfully",
		"order_id":               output.ID,
		"status":                 output.Status,
		"current_approval_level": output.CurrentApprovalLevel,
		"approval_tier":          output.ApprovalTier,
	})
}

// RejectOrder handles POST /api/v1/orders/:id/reject
func (h *OrderHandler) RejectOrder(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	// Only Supervisor or Owner can reject orders in the approval workflow
	if claims.Role != domain.RoleSupervisor && claims.Role != domain.RoleOwner {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "forbidden: only supervisor or owner can reject orders"})
	}

	if h.rejectOrderUseCase == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "reject order not configured"})
	}

	orderID := c.Params("id")
	type RejectRequestBody struct {
		Reason string `json:"reason"`
	}
	var req RejectRequestBody
	if err := c.BodyParser(&req); err != nil || strings.TrimSpace(req.Reason) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "rejection reason is mandatory for compliance audit trail",
		})
	}

	rejectorName := claims.Name
	if rejectorName == "" {
		rejectorName = claims.Email
	}

	output, err := h.rejectOrderUseCase.Execute(c.UserContext(), application.RejectOrderInput{
		OrderID:      orderID,
		RejectorID:   claims.StaffID,
		RejectorName: rejectorName,
		RejectorRole: claims.Role,
		Reason:       strings.TrimSpace(req.Reason),
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderCannotBeCancelled):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": "order cannot be rejected: only pending orders can be rejected"})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"message":          "order rejected successfully",
		"order_id":         output.ID,
		"status":           output.Status,
		"rejection_reason": output.RejectionReason,
	})
}

// GetAuditTrail handles GET /api/v1/orders/:id/audit-trail
func (h *OrderHandler) GetAuditTrail(c *fiber.Ctx) error {
	orderID := c.Params("id")
	if orderID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "order_id is required"})
	}

	if h.getAuditTrailUseCase == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "audit trail service not configured"})
	}

	entries, err := h.getAuditTrailUseCase.Execute(c.UserContext(), orderID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"order_id": orderID,
		"total":    len(entries),
		"entries":  entries,
	})
}

// GetInvoiceMetadata handles GET /api/v1/orders/:id/invoice
func (h *OrderHandler) GetInvoiceMetadata(c *fiber.Ctx) error {
	orderID := c.Params("id")
	if orderID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "order_id is required"})
	}

	if h.invoiceRepo == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "invoice repository not configured"})
	}

	inv, err := h.invoiceRepo.FindByOrderID(c.UserContext(), orderID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	if inv == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "invoice not found for this order"})
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"id":             inv.ID,
		"order_id":       inv.OrderID,
		"invoice_number": inv.InvoiceNumber,
		"status":         inv.Status,
		"file_size":      inv.FileSizeBytes,
		"generated_at":   inv.GeneratedAt,
		"created_at":     inv.CreatedAt,
		"download_url":   fmt.Sprintf("/api/v1/orders/%s/invoice/download", inv.OrderID),
	})
}

// DownloadInvoicePDF handles GET /api/v1/orders/:id/invoice/download
func (h *OrderHandler) DownloadInvoicePDF(c *fiber.Ctx) error {
	orderID := c.Params("id")
	if orderID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "order_id is required"})
	}

	if h.invoiceRepo == nil {
		return c.Status(fiber.StatusNotImplemented).JSON(fiber.Map{"error": "invoice repository not configured"})
	}

	inv, err := h.invoiceRepo.FindByOrderID(c.UserContext(), orderID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	if inv == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "invoice record not found"})
	}

	if inv.Status != domain.InvoiceStatusReady {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{
			"error":  "invoice is still being generated or failed",
			"status": inv.Status,
		})
	}

	if _, err := os.Stat(inv.FilePath); os.IsNotExist(err) {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "invoice pdf file not found on disk"})
	}

	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"INV-%s.pdf\"", inv.OrderID))
	return c.SendFile(inv.FilePath)
}

// RegenerateInvoice handles POST /api/v1/orders/:id/invoice/regenerate
func (h *OrderHandler) RegenerateInvoice(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	orderID := c.Params("id")
	if orderID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "order_id is required"})
	}

	// 1. Verify order exists and is confirmed
	orderOutput, err := h.getOrderUseCase.Execute(c.UserContext(), orderID)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "order not found"})
	}

	if orderOutput.Status != string(domain.OrderStatusConfirmed) {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "only confirmed orders have invoices that can be regenerated"})
	}

	// 2. Set invoice status to generating if repo exists
	if h.invoiceRepo != nil {
		_ = h.invoiceRepo.UpdateGenerating(c.UserContext(), orderID)
	}

	// 3. Publish outbox event 'invoice.regenerate'
	if h.outboxRepo != nil {
		eventPayload := map[string]interface{}{
			"order_id":     orderID,
			"requested_by": claims.StaffID,
			"actor_name":   claims.Name,
			"timestamp":    time.Now().UTC(),
		}
		payloadBytes, _ := json.Marshal(eventPayload)
		outboxEvent, err := domain.NewOutboxEvent(
			uuid.New().String(),
			"order",
			orderID,
			"invoice.regenerate",
			payloadBytes,
		)
		if err == nil {
			_ = h.outboxRepo.Save(c.UserContext(), outboxEvent)
		}
	}

	// 4. Log to Audit Trail
	if h.auditTrailRepo != nil {
		actorID := claims.StaffID
		if err := h.auditTrailRepo.Save(c.UserContext(), &domain.AuditTrailEntry{
			OrderID:       orderID,
			ActorID:       &actorID,
			ActorName:     claims.Name,
			ActorRole:     string(claims.Role),
			Action:        "INVOICE_REGENERATED",
			PreviousState: "ready",
			NewState:      "generating",
			Reason:        "Manual invoice PDF regeneration requested",
			CreatedAt:     time.Now().UTC(),
		}); err != nil {
			log.Printf("[OrderHandler] Failed to save audit trail for regenerate: %v", err)
		}
	}

	return c.Status(fiber.StatusAccepted).JSON(fiber.Map{
		"message":  "invoice regeneration scheduled",
		"order_id": orderID,
		"status":   "generating",
	})
}
