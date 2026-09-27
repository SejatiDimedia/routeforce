package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type CollectPaymentRequestBody struct {
	OrderID        string  `json:"order_id"`
	Amount         float64 `json:"amount"`
	Method         string  `json:"method"`
	IdempotencyKey string  `json:"idempotency_key"`
}

type PaymentWebhookRequestBody struct {
	OrderID        string  `json:"order_id"`
	Amount         float64 `json:"amount"`
	Method         string  `json:"method"`
	IdempotencyKey string  `json:"idempotency_key"`
	CollectedBy    string  `json:"collected_by,omitempty"`
}

// PaymentHandler handles collection and payment recording endpoints.
type PaymentHandler struct {
	recordPaymentUseCase *application.RecordPaymentUseCase
	paymentRepo          domain.PaymentRepository
}

func NewPaymentHandler(
	recordPaymentUseCase *application.RecordPaymentUseCase,
	paymentRepo domain.PaymentRepository,
) *PaymentHandler {
	return &PaymentHandler{
		recordPaymentUseCase: recordPaymentUseCase,
		paymentRepo:          paymentRepo,
	}
}

// HandleCollectPayment handles POST /api/v1/payments/collect (Authenticated Sales Rep)
func (h *PaymentHandler) HandleCollectPayment(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	var req CollectPaymentRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	idempotencyKey := strings.TrimSpace(req.IdempotencyKey)
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	}
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(r.Header.Get("X-Idempotency-Key"))
	}

	output, err := h.recordPaymentUseCase.Execute(r.Context(), application.RecordPaymentInput{
		OrderID:        req.OrderID,
		CollectedBy:    claims.StaffID,
		Amount:         req.Amount,
		Method:         req.Method,
		IdempotencyKey: idempotencyKey,
	})
	if err != nil {
		h.handlePaymentError(w, err)
		return
	}

	statusCode := http.StatusCreated
	if output.IsDuplicate {
		statusCode = http.StatusOK
	}

	respondJSON(w, statusCode, output)
}

// HandleOrderPayments handles GET /api/v1/payments/orders/{order_id}
func (h *PaymentHandler) HandleOrderPayments(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	claims, ok := GetClaims(r.Context())
	if !ok || claims == nil {
		respondJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	pathParts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(pathParts) < 4 {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "missing order_id in path"})
		return
	}
	orderID := pathParts[len(pathParts)-1]

	payments, err := h.paymentRepo.FindByOrderID(r.Context(), orderID)
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to query payments"})
		return
	}

	totalCollected, _ := h.paymentRepo.SumCollectedAmountByOrderID(r.Context(), orderID)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"order_id":        orderID,
		"total_collected": totalCollected,
		"payments":        payments,
	})
}

// HandlePaymentWebhook handles POST /api/v1/webhooks/payment (PRD line 329)
func (h *PaymentHandler) HandlePaymentWebhook(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	var req PaymentWebhookRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	idempotencyKey := strings.TrimSpace(req.IdempotencyKey)
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	}
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(r.Header.Get("X-Idempotency-Key"))
	}

	collectedBy := strings.TrimSpace(req.CollectedBy)
	if collectedBy == "" {
		collectedBy = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22" // Default system/sales staff ID
	}

	output, err := h.recordPaymentUseCase.Execute(r.Context(), application.RecordPaymentInput{
		OrderID:        req.OrderID,
		CollectedBy:    collectedBy,
		Amount:         req.Amount,
		Method:         req.Method,
		IdempotencyKey: idempotencyKey,
	})
	if err != nil {
		h.handlePaymentError(w, err)
		return
	}

	statusCode := http.StatusCreated
	if output.IsDuplicate {
		statusCode = http.StatusOK
	}

	respondJSON(w, statusCode, output)
}

func (h *PaymentHandler) handlePaymentError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrEmptyIdempotencyKey),
		errors.Is(err, domain.ErrEmptyOrderID),
		errors.Is(err, domain.ErrEmptyCollectedBy),
		errors.Is(err, domain.ErrInvalidPaymentAmount),
		errors.Is(err, domain.ErrInvalidPaymentMethod):
		respondJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
	case errors.Is(err, domain.ErrOrderNotFound):
		respondJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
	case errors.Is(err, domain.ErrPaymentOverAmount),
		errors.Is(err, domain.ErrOrderAlreadyPaid),
		errors.Is(err, domain.ErrOrderCannotBeModified):
		respondJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": err.Error()})
	default:
		respondJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
}
