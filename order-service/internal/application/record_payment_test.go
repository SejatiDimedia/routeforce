package application_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

type mockPaymentRepository struct {
	mu          sync.Mutex
	payments    map[string]*domain.PaymentCollection
	byKey       map[string]*domain.PaymentCollection
	byOrder     map[string][]*domain.PaymentCollection
	orderRepo   domain.OrderRepository
	outboxSaved []*domain.OutboxEvent
}

func newMockPaymentRepository(orderRepo domain.OrderRepository) *mockPaymentRepository {
	return &mockPaymentRepository{
		payments:  make(map[string]*domain.PaymentCollection),
		byKey:     make(map[string]*domain.PaymentCollection),
		byOrder:   make(map[string][]*domain.PaymentCollection),
		orderRepo: orderRepo,
	}
}

func (m *mockPaymentRepository) Save(ctx context.Context, payment *domain.PaymentCollection) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.payments[payment.ID] = payment
	m.byKey[payment.IdempotencyKey] = payment
	m.byOrder[payment.OrderID] = append(m.byOrder[payment.OrderID], payment)
	return nil
}

func (m *mockPaymentRepository) SaveWithOutboxAndOrderStatus(
	ctx context.Context,
	payment *domain.PaymentCollection,
	order *domain.Order,
	event *domain.OutboxEvent,
) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.payments[payment.ID] = payment
	m.byKey[payment.IdempotencyKey] = payment
	m.byOrder[payment.OrderID] = append(m.byOrder[payment.OrderID], payment)
	if m.orderRepo != nil && order != nil {
		_ = m.orderRepo.Update(ctx, order)
	}
	if event != nil {
		m.outboxSaved = append(m.outboxSaved, event)
	}
	return nil
}

func (m *mockPaymentRepository) FindByID(ctx context.Context, id string) (*domain.PaymentCollection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	p, ok := m.payments[id]
	if !ok {
		return nil, domain.ErrPaymentNotFound
	}
	return p, nil
}

func (m *mockPaymentRepository) FindByIdempotencyKey(ctx context.Context, key string) (*domain.PaymentCollection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	p, ok := m.byKey[key]
	if !ok {
		return nil, nil
	}
	return p, nil
}

func (m *mockPaymentRepository) FindByOrderID(ctx context.Context, orderID string) ([]*domain.PaymentCollection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.byOrder[orderID], nil
}

func (m *mockPaymentRepository) SumCollectedAmountByOrderID(ctx context.Context, orderID string) (float64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var total float64
	for _, p := range m.byOrder[orderID] {
		if p.Status != domain.PaymentCollectionFailed {
			total += p.Amount
		}
	}
	return total, nil
}

// 1. Happy path: Full payment transitions order to "paid"
func TestRecordPayment_FullPayment_Success(t *testing.T) {
	orderRepo := newMockOrderRepository()
	paymentRepo := newMockPaymentRepository(orderRepo)

	order, _ := domain.NewOrder("order-pay-1", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.AddItem("item-1", "prod-1", 2, 50000, "") // Total: 100.000
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)

	output, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-1",
		CollectedBy:    "staff-1",
		Amount:         100000,
		Method:         "cash",
		IdempotencyKey: "idemp-key-101",
	})

	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if output.PaymentStatus != string(domain.PaymentStatusPaid) {
		t.Errorf("expected payment status to be 'paid', got %s", output.PaymentStatus)
	}
	if output.TotalCollected != 100000 {
		t.Errorf("expected total collected 100000, got %f", output.TotalCollected)
	}
	if output.OutstandingBalance != 0 {
		t.Errorf("expected outstanding balance 0, got %f", output.OutstandingBalance)
	}
	if output.IsDuplicate {
		t.Errorf("expected is_duplicate to be false")
	}

	// Verify order in repo is updated
	savedOrder, _ := orderRepo.FindByID(context.Background(), "order-pay-1")
	if savedOrder.PaymentStatus != domain.PaymentStatusPaid {
		t.Errorf("expected saved order payment status to be paid, got %s", savedOrder.PaymentStatus)
	}

	// Verify outbox event created
	if len(paymentRepo.outboxSaved) != 1 {
		t.Errorf("expected 1 outbox event, got %d", len(paymentRepo.outboxSaved))
	}
}

// 2. Partial payment: transitions order to "partial"
func TestRecordPayment_PartialPayment_Success(t *testing.T) {
	orderRepo := newMockOrderRepository()
	paymentRepo := newMockPaymentRepository(orderRepo)

	order, _ := domain.NewOrder("order-pay-2", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.AddItem("item-1", "prod-1", 4, 50000, "") // Total: 200.000
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)

	// Step 1: Pay 80.000
	output1, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-2",
		CollectedBy:    "staff-1",
		Amount:         80000,
		Method:         "transfer",
		IdempotencyKey: "idemp-key-partial-1",
	})

	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if output1.PaymentStatus != string(domain.PaymentStatusPartial) {
		t.Errorf("expected payment status 'partial', got %s", output1.PaymentStatus)
	}
	if output1.OutstandingBalance != 120000 {
		t.Errorf("expected outstanding balance 120000, got %f", output1.OutstandingBalance)
	}

	// Step 2: Pay remaining 120.000 -> turns into 'paid'
	output2, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-2",
		CollectedBy:    "staff-1",
		Amount:         120000,
		Method:         "qris",
		IdempotencyKey: "idemp-key-partial-2",
	})

	if err != nil {
		t.Fatalf("expected no error on step 2, got %v", err)
	}
	if output2.PaymentStatus != string(domain.PaymentStatusPaid) {
		t.Errorf("expected payment status 'paid' after full settlement, got %s", output2.PaymentStatus)
	}
	if output2.OutstandingBalance != 0 {
		t.Errorf("expected outstanding balance 0, got %f", output2.OutstandingBalance)
	}
}

// 3. Idempotency test: duplicate idempotency key returns existing record without double recording
func TestRecordPayment_IdempotencyKey_DuplicateSafe(t *testing.T) {
	orderRepo := newMockOrderRepository()
	paymentRepo := newMockPaymentRepository(orderRepo)

	order, _ := domain.NewOrder("order-pay-3", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.AddItem("item-1", "prod-1", 2, 50000, "") // Total: 100.000
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)

	// First execution
	output1, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-3",
		CollectedBy:    "staff-1",
		Amount:         50000,
		Method:         "cash",
		IdempotencyKey: "idemp-retry-token-999",
	})
	if err != nil {
		t.Fatalf("first execution error: %v", err)
	}
	if output1.IsDuplicate {
		t.Errorf("expected first execution IsDuplicate to be false")
	}

	// Second execution with SAME idempotency key (simulating retry / flaky network)
	output2, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-3",
		CollectedBy:    "staff-1",
		Amount:         50000,
		Method:         "cash",
		IdempotencyKey: "idemp-retry-token-999",
	})
	if err != nil {
		t.Fatalf("second execution error: %v", err)
	}
	if !output2.IsDuplicate {
		t.Errorf("expected second execution IsDuplicate to be true")
	}
	if output2.PaymentID != output1.PaymentID {
		t.Errorf("expected duplicate response to return same PaymentID %s, got %s", output1.PaymentID, output2.PaymentID)
	}

	// Verify total collected in repo is STILL 50.000 (NOT 100.000)
	totalCollected, _ := paymentRepo.SumCollectedAmountByOrderID(context.Background(), "order-pay-3")
	if totalCollected != 50000 {
		t.Errorf("expected total collected in DB to remain 50000, got %f (double recorded!)", totalCollected)
	}
}

// 4. Overpayment check: returns ErrPaymentOverAmount
func TestRecordPayment_Overpayment_Rejected(t *testing.T) {
	orderRepo := newMockOrderRepository()
	paymentRepo := newMockPaymentRepository(orderRepo)

	order, _ := domain.NewOrder("order-pay-4", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.AddItem("item-1", "prod-1", 1, 50000, "") // Total: 50.000
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)

	_, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-4",
		CollectedBy:    "staff-1",
		Amount:         100000, // Exceeds 50.000!
		Method:         "cash",
		IdempotencyKey: "idemp-overpay-1",
	})

	if !errors.Is(err, domain.ErrPaymentOverAmount) {
		t.Errorf("expected ErrPaymentOverAmount, got %v", err)
	}
}

// 5. Already fully paid order: returns ErrOrderAlreadyPaid
func TestRecordPayment_AlreadyPaid_Rejected(t *testing.T) {
	orderRepo := newMockOrderRepository()
	paymentRepo := newMockPaymentRepository(orderRepo)

	order, _ := domain.NewOrder("order-pay-5", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.AddItem("item-1", "prod-1", 1, 50000, "")
	order.PaymentStatus = domain.PaymentStatusPaid
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)

	_, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-5",
		CollectedBy:    "staff-1",
		Amount:         50000,
		Method:         "cash",
		IdempotencyKey: "idemp-paid-order-1",
	})

	if !errors.Is(err, domain.ErrOrderAlreadyPaid) {
		t.Errorf("expected ErrOrderAlreadyPaid, got %v", err)
	}
}

// 6. Cancelled order: cannot record payment
func TestRecordPayment_CancelledOrder_Rejected(t *testing.T) {
	orderRepo := newMockOrderRepository()
	paymentRepo := newMockPaymentRepository(orderRepo)

	order, _ := domain.NewOrder("order-pay-6", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.AddItem("item-1", "prod-1", 1, 50000, "")
	_ = order.Cancel()
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)

	_, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-6",
		CollectedBy:    "staff-1",
		Amount:         50000,
		Method:         "cash",
		IdempotencyKey: "idemp-cancelled-1",
	})

	if !errors.Is(err, domain.ErrOrderCannotBeModified) {
		t.Errorf("expected ErrOrderCannotBeModified, got %v", err)
	}
}

// 7. Invalid amount and missing idempotency key
func TestRecordPayment_ValidationFailures(t *testing.T) {
	orderRepo := newMockOrderRepository()
	paymentRepo := newMockPaymentRepository(orderRepo)

	order, _ := domain.NewOrder("order-pay-7", "store-1", nil, nil, domain.ChannelFieldVisit, time.Now())
	_ = order.AddItem("item-1", "prod-1", 1, 50000, "")
	_ = orderRepo.Save(context.Background(), order)

	uc := application.NewRecordPaymentUseCase(paymentRepo, orderRepo)

	// Missing Idempotency Key
	_, err := uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-7",
		CollectedBy:    "staff-1",
		Amount:         50000,
		Method:         "cash",
		IdempotencyKey: "",
	})
	if !errors.Is(err, domain.ErrEmptyIdempotencyKey) {
		t.Errorf("expected ErrEmptyIdempotencyKey, got %v", err)
	}

	// Negative amount
	_, err = uc.Execute(context.Background(), application.RecordPaymentInput{
		OrderID:        "order-pay-7",
		CollectedBy:    "staff-1",
		Amount:         -1000,
		Method:         "cash",
		IdempotencyKey: "key-negative",
	})
	if !errors.Is(err, domain.ErrInvalidPaymentAmount) {
		t.Errorf("expected ErrInvalidPaymentAmount, got %v", err)
	}
}
