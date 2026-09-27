package domain

import (
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
)

var (
	ErrInvalidPaymentAmount = errors.New("payment amount must be greater than zero")
	ErrInvalidPaymentMethod = errors.New("invalid payment method, must be 'cash', 'transfer', or 'qris'")
	ErrEmptyIdempotencyKey  = errors.New("idempotency_key cannot be empty")
	ErrEmptyOrderID         = errors.New("order_id cannot be empty")
	ErrEmptyCollectedBy     = errors.New("collected_by cannot be empty")
	ErrPaymentOverAmount    = errors.New("payment amount exceeds outstanding order balance")
	ErrOrderAlreadyPaid     = errors.New("order is already fully paid")
	ErrPaymentNotFound      = errors.New("payment collection not found")
)

type PaymentMethod string

const (
	PaymentMethodCash     PaymentMethod = "cash"
	PaymentMethodTransfer PaymentMethod = "transfer"
	PaymentMethodQRIS     PaymentMethod = "qris"
)

func (m PaymentMethod) IsValid() bool {
	switch m {
	case PaymentMethodCash, PaymentMethodTransfer, PaymentMethodQRIS:
		return true
	default:
		return false
	}
}

type PaymentCollectionStatus string

const (
	PaymentCollectionPending  PaymentCollectionStatus = "pending"
	PaymentCollectionVerified PaymentCollectionStatus = "verified"
	PaymentCollectionFailed   PaymentCollectionStatus = "failed"
)

func (s PaymentCollectionStatus) IsValid() bool {
	switch s {
	case PaymentCollectionPending, PaymentCollectionVerified, PaymentCollectionFailed:
		return true
	default:
		return false
	}
}

// PaymentCollection represents the payment record collected from an outlet.
type PaymentCollection struct {
	ID             string                  `json:"id"`
	OrderID        string                  `json:"order_id"`
	CollectedBy    string                  `json:"collected_by"`
	Amount         float64                 `json:"amount"`
	Method         PaymentMethod           `json:"method"`
	IdempotencyKey string                  `json:"idempotency_key"`
	Status         PaymentCollectionStatus `json:"status"`
	CreatedAt      time.Time               `json:"created_at"`
}

// NewPaymentCollection initializes and validates a new payment collection entity.
func NewPaymentCollection(
	id string,
	orderID string,
	collectedBy string,
	amount float64,
	method PaymentMethod,
	idempotencyKey string,
	status PaymentCollectionStatus,
	createdAt time.Time,
) (*PaymentCollection, error) {
	if strings.TrimSpace(orderID) == "" {
		return nil, ErrEmptyOrderID
	}
	if strings.TrimSpace(collectedBy) == "" {
		return nil, ErrEmptyCollectedBy
	}
	if amount <= 0 {
		return nil, ErrInvalidPaymentAmount
	}
	if !method.IsValid() {
		return nil, ErrInvalidPaymentMethod
	}
	if strings.TrimSpace(idempotencyKey) == "" {
		return nil, ErrEmptyIdempotencyKey
	}

	paymentID := id
	if strings.TrimSpace(paymentID) == "" {
		paymentID = uuid.New().String()
	}

	paymentStatus := status
	if !paymentStatus.IsValid() {
		paymentStatus = PaymentCollectionVerified
	}

	ts := createdAt
	if ts.IsZero() {
		ts = time.Now().UTC()
	}

	return &PaymentCollection{
		ID:             paymentID,
		OrderID:        strings.TrimSpace(orderID),
		CollectedBy:    strings.TrimSpace(collectedBy),
		Amount:         amount,
		Method:         method,
		IdempotencyKey: strings.TrimSpace(idempotencyKey),
		Status:         paymentStatus,
		CreatedAt:      ts,
	}, nil
}
