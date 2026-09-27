package application

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"routeforce/order-service/internal/domain"
)

type RecordPaymentInput struct {
	OrderID        string  `json:"order_id"`
	CollectedBy    string  `json:"collected_by"`
	Amount         float64 `json:"amount"`
	Method         string  `json:"method"`
	IdempotencyKey string  `json:"idempotency_key"`
}

type RecordPaymentOutput struct {
	PaymentID          string  `json:"payment_id"`
	OrderID            string  `json:"order_id"`
	CollectedBy        string  `json:"collected_by"`
	Amount             float64 `json:"amount"`
	Method             string  `json:"method"`
	IdempotencyKey     string  `json:"idempotency_key"`
	PaymentStatus      string  `json:"payment_status"`
	TotalAmount        float64 `json:"total_amount"`
	TotalCollected     float64 `json:"total_collected"`
	OutstandingBalance float64 `json:"outstanding_balance"`
	IsDuplicate        bool    `json:"is_duplicate"`
	CreatedAt          string  `json:"created_at"`
}

type RecordPaymentUseCase struct {
	paymentRepo domain.PaymentRepository
	orderRepo   domain.OrderRepository
}

func NewRecordPaymentUseCase(
	paymentRepo domain.PaymentRepository,
	orderRepo domain.OrderRepository,
) *RecordPaymentUseCase {
	return &RecordPaymentUseCase{
		paymentRepo: paymentRepo,
		orderRepo:   orderRepo,
	}
}

func (uc *RecordPaymentUseCase) Execute(ctx context.Context, input RecordPaymentInput) (*RecordPaymentOutput, error) {
	idempotencyKey := strings.TrimSpace(input.IdempotencyKey)
	if idempotencyKey == "" {
		return nil, domain.ErrEmptyIdempotencyKey
	}

	orderID := strings.TrimSpace(input.OrderID)
	if orderID == "" {
		return nil, domain.ErrEmptyOrderID
	}

	// 1. Idempotency Check: if this idempotency key already exists, return previous record
	existingPayment, err := uc.paymentRepo.FindByIdempotencyKey(ctx, idempotencyKey)
	if err != nil {
		return nil, fmt.Errorf("failed to check idempotency key: %w", err)
	}
	if existingPayment != nil {
		order, err := uc.orderRepo.FindByID(ctx, existingPayment.OrderID)
		if err != nil {
			return nil, fmt.Errorf("failed to retrieve order for existing payment: %w", err)
		}
		totalCollected, _ := uc.paymentRepo.SumCollectedAmountByOrderID(ctx, existingPayment.OrderID)
		remaining := order.TotalAmount - totalCollected
		if remaining < 0 {
			remaining = 0
		}

		return &RecordPaymentOutput{
			PaymentID:          existingPayment.ID,
			OrderID:            existingPayment.OrderID,
			CollectedBy:        existingPayment.CollectedBy,
			Amount:             existingPayment.Amount,
			Method:             string(existingPayment.Method),
			IdempotencyKey:     existingPayment.IdempotencyKey,
			PaymentStatus:      string(order.PaymentStatus),
			TotalAmount:        order.TotalAmount,
			TotalCollected:     totalCollected,
			OutstandingBalance: remaining,
			IsDuplicate:        true,
			CreatedAt:          existingPayment.CreatedAt.Format(time.RFC3339),
		}, nil
	}

	// 2. Validate Order Existence & State
	order, err := uc.orderRepo.FindByID(ctx, orderID)
	if err != nil {
		return nil, domain.ErrOrderNotFound
	}
	if order.Status == domain.OrderStatusCancelled {
		return nil, domain.ErrOrderCannotBeModified
	}
	if order.PaymentStatus == domain.PaymentStatusPaid {
		return nil, domain.ErrOrderAlreadyPaid
	}

	// 3. Validate Amount & Balance
	if input.Amount <= 0 {
		return nil, domain.ErrInvalidPaymentAmount
	}

	alreadyCollected, err := uc.paymentRepo.SumCollectedAmountByOrderID(ctx, order.ID)
	if err != nil {
		return nil, fmt.Errorf("failed to calculate current collected balance: %w", err)
	}

	newTotalCollected := alreadyCollected + input.Amount
	// Floating point tolerance comparison (0.01)
	if newTotalCollected > order.TotalAmount+0.01 {
		return nil, domain.ErrPaymentOverAmount
	}

	// 4. Update Order Payment Status
	if newTotalCollected >= order.TotalAmount-0.01 {
		order.PaymentStatus = domain.PaymentStatusPaid
	} else {
		order.PaymentStatus = domain.PaymentStatusPartial
	}

	// 5. Initialize Payment Entity
	method := domain.PaymentMethod(strings.ToLower(strings.TrimSpace(input.Method)))
	payment, err := domain.NewPaymentCollection(
		uuid.New().String(),
		order.ID,
		input.CollectedBy,
		input.Amount,
		method,
		idempotencyKey,
		domain.PaymentCollectionVerified,
		time.Now().UTC(),
	)
	if err != nil {
		return nil, fmt.Errorf("payment validation failed: %w", err)
	}

	// 6. Create Outbox Event
	eventPayload := map[string]interface{}{
		"payment_id":           payment.ID,
		"order_id":             payment.OrderID,
		"collected_by":         payment.CollectedBy,
		"amount":               payment.Amount,
		"method":               string(payment.Method),
		"idempotency_key":      payment.IdempotencyKey,
		"order_payment_status": string(order.PaymentStatus),
		"collected_at":         payment.CreatedAt,
	}
	payloadBytes, err := json.Marshal(eventPayload)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal payment outbox event: %w", err)
	}

	outboxEvent, err := domain.NewOutboxEvent(
		uuid.New().String(),
		"payment",
		payment.ID,
		"payment.collected",
		payloadBytes,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create outbox event: %w", err)
	}

	// 7. Atomic Persistence
	if err := uc.paymentRepo.SaveWithOutboxAndOrderStatus(ctx, payment, order, outboxEvent); err != nil {
		return nil, fmt.Errorf("failed to persist payment transaction: %w", err)
	}

	remaining := order.TotalAmount - newTotalCollected
	if remaining < 0 {
		remaining = 0
	}

	return &RecordPaymentOutput{
		PaymentID:          payment.ID,
		OrderID:            payment.OrderID,
		CollectedBy:        payment.CollectedBy,
		Amount:             payment.Amount,
		Method:             string(payment.Method),
		IdempotencyKey:     payment.IdempotencyKey,
		PaymentStatus:      string(order.PaymentStatus),
		TotalAmount:        order.TotalAmount,
		TotalCollected:     newTotalCollected,
		OutstandingBalance: remaining,
		IsDuplicate:        false,
		CreatedAt:          payment.CreatedAt.Format(time.RFC3339),
	}, nil
}
