package http

import (
	"errors"
	"strings"

	"github.com/gofiber/fiber/v2"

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
func (h *PaymentHandler) HandleCollectPayment(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req CollectPaymentRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	idempotencyKey := strings.TrimSpace(req.IdempotencyKey)
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(c.Get("Idempotency-Key"))
	}
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(c.Get("X-Idempotency-Key"))
	}

	output, err := h.recordPaymentUseCase.Execute(c.UserContext(), application.RecordPaymentInput{
		OrderID:        req.OrderID,
		CollectedBy:    claims.StaffID,
		Amount:         req.Amount,
		Method:         req.Method,
		IdempotencyKey: idempotencyKey,
	})
	if err != nil {
		return h.handlePaymentError(c, err)
	}

	statusCode := fiber.StatusCreated
	if output.IsDuplicate {
		statusCode = fiber.StatusOK
	}

	return c.Status(statusCode).JSON(output)
}

// HandleOrderPayments handles GET /api/v1/payments/orders/:id
func (h *PaymentHandler) HandleOrderPayments(c *fiber.Ctx) error {
	claims, ok := GetClaims(c)
	if !ok || claims == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	orderID := c.Params("id")
	if orderID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "missing order_id in path"})
	}

	payments, err := h.paymentRepo.FindByOrderID(c.UserContext(), orderID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to query payments"})
	}

	totalCollected, _ := h.paymentRepo.SumCollectedAmountByOrderID(c.UserContext(), orderID)

	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"order_id":        orderID,
		"total_collected": totalCollected,
		"payments":        payments,
	})
}

// HandlePaymentWebhook handles POST /api/v1/webhooks/payment
func (h *PaymentHandler) HandlePaymentWebhook(c *fiber.Ctx) error {
	var req PaymentWebhookRequestBody
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid json payload"})
	}

	idempotencyKey := strings.TrimSpace(req.IdempotencyKey)
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(c.Get("Idempotency-Key"))
	}
	if idempotencyKey == "" {
		idempotencyKey = strings.TrimSpace(c.Get("X-Idempotency-Key"))
	}

	collectedBy := strings.TrimSpace(req.CollectedBy)
	if collectedBy == "" {
		collectedBy = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22" // Default system/sales staff ID
	}

	output, err := h.recordPaymentUseCase.Execute(c.UserContext(), application.RecordPaymentInput{
		OrderID:        req.OrderID,
		CollectedBy:    collectedBy,
		Amount:         req.Amount,
		Method:         req.Method,
		IdempotencyKey: idempotencyKey,
	})
	if err != nil {
		return h.handlePaymentError(c, err)
	}

	statusCode := fiber.StatusCreated
	if output.IsDuplicate {
		statusCode = fiber.StatusOK
	}

	return c.Status(statusCode).JSON(output)
}

func (h *PaymentHandler) handlePaymentError(c *fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, domain.ErrEmptyIdempotencyKey),
		errors.Is(err, domain.ErrEmptyOrderID),
		errors.Is(err, domain.ErrEmptyCollectedBy),
		errors.Is(err, domain.ErrInvalidPaymentAmount),
		errors.Is(err, domain.ErrInvalidPaymentMethod):
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
	case errors.Is(err, domain.ErrOrderNotFound):
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
	case errors.Is(err, domain.ErrPaymentOverAmount),
		errors.Is(err, domain.ErrOrderAlreadyPaid),
		errors.Is(err, domain.ErrOrderCannotBeModified):
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{"error": err.Error()})
	default:
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
}
