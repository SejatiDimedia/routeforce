package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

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

// HandleOrders handles POST /api/v1/orders (Create) and GET /api/v1/orders (List)
func (h *OrderHandler) HandleOrders(w http.ResponseWriter, r *http.Request) {
	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	switch r.Method {
	case http.MethodPost:
		h.handleCreateOrder(w, r, claims)
	case http.MethodGet:
		h.handleListOrders(w, r, claims)
	default:
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
	}
}

func (h *OrderHandler) handleCreateOrder(w http.ResponseWriter, r *http.Request, claims *domain.TokenClaims) {
	var req CreateOrderRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	salesRepID := claims.StaffID
	initialStatus := req.Status
	if initialStatus == "" {
		initialStatus = string(domain.OrderStatusPending)
	}

	output, err := h.createOrderUseCase.Execute(r.Context(), application.CreateOrderInput{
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
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrProductNotFound):
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrInsufficientStock), errors.Is(err, domain.ErrCreditRiskRejected):
			respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
		default:
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return
	}

	respondJSON(w, http.StatusCreated, output)
}

func (h *OrderHandler) handleListOrders(w http.ResponseWriter, r *http.Request, claims *domain.TokenClaims) {
	filter := application.ListOrdersFilter{}

	query := r.URL.Query()
	if storeID := query.Get("store_id"); storeID != "" {
		filter.StoreID = &storeID
	}
	if status := query.Get("status"); status != "" {
		filter.Status = &status
	}

	// Sales Reps can only list their own orders. Supervisors/Owners can list all or filter by rep.
	if claims.Role == domain.RoleSalesRep {
		filter.SalesRepID = &claims.StaffID
	} else if reqRep := query.Get("sales_rep_id"); reqRep != "" {
		filter.SalesRepID = &reqRep
	}

	orders, err := h.listOrdersUseCase.Execute(r.Context(), filter)
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	respondJSON(w, http.StatusOK, orders)
}

// HandleOrderRoute handles /api/v1/orders/{id} and /api/v1/orders/{id}/cancel
func (h *OrderHandler) HandleOrderRoute(w http.ResponseWriter, r *http.Request) {
	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	path := strings.TrimPrefix(r.URL.Path, "/api/v1/orders/")
	parts := strings.Split(strings.Trim(path, "/"), "/")

	if len(parts) == 2 && parts[1] == "cancel" {
		// POST /api/v1/orders/{id}/cancel
		h.handleCancel(w, r, parts[0], claims)
		return
	}

	if len(parts) == 2 && parts[1] == "approve" {
		// POST /api/v1/orders/{id}/approve
		h.handleApprove(w, r, parts[0], claims)
		return
	}

	if len(parts) == 1 && parts[0] != "" {
		orderID := parts[0]
		switch r.Method {
		case http.MethodGet:
			h.handleGetByID(w, r, orderID, claims)
		case http.MethodPut:
			h.handleUpdate(w, r, orderID, claims)
		default:
			respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		}
		return
	}

	respondJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
}

func (h *OrderHandler) handleGetByID(w http.ResponseWriter, r *http.Request, orderID string, claims *domain.TokenClaims) {
	order, err := h.getOrderUseCase.Execute(r.Context(), orderID)
	if err != nil {
		if errors.Is(err, domain.ErrOrderNotFound) {
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
			return
		}
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	// Sales Reps can only view their own orders
	if claims.Role == domain.RoleSalesRep && order.SalesRepID != nil && *order.SalesRepID != claims.StaffID {
		respondJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cannot view other sales rep's order"})
		return
	}

	respondJSON(w, http.StatusOK, order)
}

func (h *OrderHandler) handleUpdate(w http.ResponseWriter, r *http.Request, orderID string, claims *domain.TokenClaims) {
	var req UpdateOrderRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	output, err := h.updateOrderUseCase.Execute(r.Context(), application.UpdateOrderInput{
		OrderID:    orderID,
		SalesRepID: claims.StaffID,
		Items:      req.Items,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrUnauthorizedOrderAccess):
			respondJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderCannotBeModified):
			respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrEmptyItems), errors.Is(err, domain.ErrInvalidQuantity):
			respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		default:
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return
	}

	respondJSON(w, http.StatusOK, output)
}

func (h *OrderHandler) handleCancel(w http.ResponseWriter, r *http.Request, orderID string, claims *domain.TokenClaims) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	isSuper := claims.Role == domain.RoleSupervisor || claims.Role == domain.RoleOwner
	err := h.cancelOrderUseCase.Execute(r.Context(), application.CancelOrderInput{
		OrderID:             orderID,
		SalesRepID:          claims.StaffID,
		IsSupervisorOrOwner: isSuper,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrUnauthorizedOrderAccess):
			respondJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderCannotBeCancelled):
			respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
		default:
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return
	}

	respondJSON(w, http.StatusOK, map[string]string{
		"message":  "order cancelled successfully",
		"order_id": orderID,
		"status":   string(domain.OrderStatusCancelled),
	})
}

func (h *OrderHandler) handleApprove(w http.ResponseWriter, r *http.Request, orderID string, claims *domain.TokenClaims) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	// Only Supervisor or Owner can approve orders
	if claims.Role != domain.RoleSupervisor && claims.Role != domain.RoleOwner {
		respondJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: only supervisor or owner can approve orders"})
		return
	}

	if h.approveOrderUseCase == nil {
		respondJSON(w, http.StatusNotImplemented, map[string]string{"error": "approve order not configured"})
		return
	}

	output, err := h.approveOrderUseCase.Execute(r.Context(), application.ApproveOrderInput{
		OrderID:    orderID,
		ApproverID: claims.StaffID,
	})
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		case errors.Is(err, domain.ErrOrderCannotBeModified):
			respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": "order cannot be approved: only pending orders can be approved"})
		default:
			respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		}
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"message":  "order approved successfully",
		"order_id": output.ID,
		"status":   output.Status,
	})
}
