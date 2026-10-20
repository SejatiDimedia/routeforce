package http

import (
	"errors"
	"time"

	"github.com/gofiber/fiber/v2"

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
	createOrderUseCase  *application.CreateOrderUseCase
	getOrderUseCase     *application.GetOrderUseCase
	listOrdersUseCase   *application.ListOrdersUseCase
	updateOrderUseCase  *application.UpdateOrderUseCase
	cancelOrderUseCase  *application.CancelOrderUseCase
	approveOrderUseCase *application.ApproveOrderUseCase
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
		case errors.Is(err, domain.ErrInsufficientStock), errors.Is(err, domain.ErrCreditRiskRejected):
			return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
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
	output, err := h.approveOrderUseCase.Execute(c.UserContext(), application.ApproveOrderInput{
		OrderID:    orderID,
		ApproverID: claims.StaffID,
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
		"message":  "order approved successfully",
		"order_id": output.ID,
		"status":   output.Status,
	})
}
