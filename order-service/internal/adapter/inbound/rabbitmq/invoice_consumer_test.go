package rabbitmq

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"routeforce/order-service/internal/domain"
)

// MockAcknowledger merekam panggilan Ack dan Nack dari consumer.
type MockAcknowledger struct {
	AckCalls  []ackRecord
	NackCalls []nackRecord
}

type ackRecord struct {
	Tag      uint64
	Multiple bool
}

type nackRecord struct {
	Tag      uint64
	Multiple bool
	Requeue  bool
}

func (m *MockAcknowledger) Ack(tag uint64, multiple bool) error {
	m.AckCalls = append(m.AckCalls, ackRecord{Tag: tag, Multiple: multiple})
	return nil
}

func (m *MockAcknowledger) Nack(tag uint64, multiple bool, requeue bool) error {
	m.NackCalls = append(m.NackCalls, nackRecord{Tag: tag, Multiple: multiple, Requeue: requeue})
	return nil
}

func (m *MockAcknowledger) Reject(tag uint64, requeue bool) error {
	return m.Nack(tag, false, requeue)
}

// Mock repositories untuk isolasi unit test
type mockOrderRepo struct {
	domain.OrderRepository
	findByIDFunc func(ctx context.Context, id string) (*domain.Order, error)
}

func (m *mockOrderRepo) FindByID(ctx context.Context, id string) (*domain.Order, error) {
	if m.findByIDFunc != nil {
		return m.findByIDFunc(ctx, id)
	}
	return nil, errors.New("order not found")
}

type mockStoreRepo struct {
	domain.StoreRepository
	findByIDFunc func(ctx context.Context, id string) (*domain.Store, error)
}

func (m *mockStoreRepo) FindByID(ctx context.Context, id string) (*domain.Store, error) {
	if m.findByIDFunc != nil {
		return m.findByIDFunc(ctx, id)
	}
	return nil, nil
}

type mockStaffRepo struct {
	domain.StaffRepository
	findByIDFunc func(ctx context.Context, id string) (*domain.Staff, error)
}

func (m *mockStaffRepo) FindByID(ctx context.Context, id string) (*domain.Staff, error) {
	if m.findByIDFunc != nil {
		return m.findByIDFunc(ctx, id)
	}
	return nil, nil
}

type mockProductRepo struct {
	domain.ProductRepository
	findByIDFunc func(ctx context.Context, id string) (*domain.Product, error)
}

func (m *mockProductRepo) FindByID(ctx context.Context, id string) (*domain.Product, error) {
	if m.findByIDFunc != nil {
		return m.findByIDFunc(ctx, id)
	}
	return nil, nil
}

type mockInvoiceRepo struct {
	domain.InvoiceRepository
	createFunc        func(ctx context.Context, inv *domain.OrderInvoice) error
	findByOrderIDFunc func(ctx context.Context, orderID string) (*domain.OrderInvoice, error)
	updateReadyFunc   func(ctx context.Context, orderID string, filePath string, size int64, at time.Time) error
	updateFailedFunc  func(ctx context.Context, orderID string) error
	failedCalls       []string
	readyCalls        []string
}

func (m *mockInvoiceRepo) WithGenerationLock(_ context.Context, _ string, generate func() error) error {
	return generate()
}

func (m *mockInvoiceRepo) Create(ctx context.Context, inv *domain.OrderInvoice) error {
	if m.createFunc != nil {
		return m.createFunc(ctx, inv)
	}
	return nil
}

func (m *mockInvoiceRepo) FindByOrderID(ctx context.Context, orderID string) (*domain.OrderInvoice, error) {
	if m.findByOrderIDFunc != nil {
		return m.findByOrderIDFunc(ctx, orderID)
	}
	return nil, nil
}

func (m *mockInvoiceRepo) UpdateReady(ctx context.Context, orderID string, filePath string, size int64, at time.Time) error {
	m.readyCalls = append(m.readyCalls, orderID)
	if m.updateReadyFunc != nil {
		return m.updateReadyFunc(ctx, orderID, filePath, size, at)
	}
	return nil
}

func (m *mockInvoiceRepo) UpdateFailed(ctx context.Context, orderID string) error {
	m.failedCalls = append(m.failedCalls, orderID)
	if m.updateFailedFunc != nil {
		return m.updateFailedFunc(ctx, orderID)
	}
	return nil
}

// Test 1: Payload tanpa order_id harus di-NACK tanpa requeue (requeue: false -> masuk DLQ)
func TestInvoiceConsumer_MissingOrderID_RejectsToDLQ(t *testing.T) {
	mockAck := &MockAcknowledger{}
	consumer := NewInvoiceConsumer("", "", "", t.TempDir(), &mockOrderRepo{}, &mockStoreRepo{}, &mockStaffRepo{}, &mockProductRepo{}, &mockInvoiceRepo{})

	delivery := amqp.Delivery{
		Acknowledger: mockAck,
		DeliveryTag:  1,
		RoutingKey:   "order.confirmed",
		Body:         []byte(`{"status":"confirmed"}`), // Tanpa order_id
	}

	consumer.handleDelivery(context.Background(), delivery)

	if len(mockAck.NackCalls) != 1 {
		t.Fatalf("expected exactly 1 Nack call, got %d", len(mockAck.NackCalls))
	}
	nack := mockAck.NackCalls[0]
	if nack.Requeue != false {
		t.Errorf("expected Nack requeue=false (DLQ routing), got %v", nack.Requeue)
	}
	if len(mockAck.AckCalls) != 0 {
		t.Errorf("expected 0 Ack calls, got %d", len(mockAck.AckCalls))
	}
}

// Test 2: Order ID tidak ditemukan di DB harus di-NACK tanpa requeue (requeue: false -> masuk DLQ)
func TestInvoiceConsumer_OrderNotFound_RejectsToDLQ(t *testing.T) {
	mockAck := &MockAcknowledger{}
	orderRepo := &mockOrderRepo{
		findByIDFunc: func(ctx context.Context, id string) (*domain.Order, error) {
			return nil, errors.New("database: order not found")
		},
	}
	consumer := NewInvoiceConsumer("", "", "", t.TempDir(), orderRepo, &mockStoreRepo{}, &mockStaffRepo{}, &mockProductRepo{}, &mockInvoiceRepo{})

	delivery := amqp.Delivery{
		Acknowledger: mockAck,
		DeliveryTag:  2,
		RoutingKey:   "order.confirmed",
		Body:         []byte(`{"order_id":"ORD-NONEXISTENT-999"}`),
	}

	consumer.handleDelivery(context.Background(), delivery)

	if len(mockAck.NackCalls) != 1 {
		t.Fatalf("expected exactly 1 Nack call, got %d", len(mockAck.NackCalls))
	}
	nack := mockAck.NackCalls[0]
	if nack.Requeue != false {
		t.Errorf("expected Nack requeue=false (DLQ routing), got %v", nack.Requeue)
	}
	if len(mockAck.AckCalls) != 0 {
		t.Errorf("expected 0 Ack calls, got %d", len(mockAck.AckCalls))
	}
}

// Test 3: Order valid berhasil digenerate invoice & di-ACK (tidak masuk DLQ)
func TestInvoiceConsumer_ValidOrder_AcksSuccess(t *testing.T) {
	mockAck := &MockAcknowledger{}
	invRepo := &mockInvoiceRepo{}
	orderID := "ORD-VALID-001"
	storeID := "STR-001"

	orderRepo := &mockOrderRepo{
		findByIDFunc: func(ctx context.Context, id string) (*domain.Order, error) {
			return &domain.Order{
				ID:          orderID,
				StoreID:     storeID,
				Status:      domain.OrderStatusConfirmed,
				TotalAmount: 150000,
				CreatedAt:   time.Now(),
				Items: []domain.OrderItem{
					{
						ProductID:    "PRD-001",
						Qty:          2,
						PriceAtOrder: 75000,
					},
				},
			}, nil
		},
	}
	storeRepo := &mockStoreRepo{
		findByIDFunc: func(ctx context.Context, id string) (*domain.Store, error) {
			return &domain.Store{
				ID:      storeID,
				Name:    "Toko Berkah",
				Address: "Jl. Merdeka No. 10",
			}, nil
		},
	}
	prodRepo := &mockProductRepo{
		findByIDFunc: func(ctx context.Context, id string) (*domain.Product, error) {
			return &domain.Product{
				ID:   "PRD-001",
				SKU:  "SKU-BRK-01",
				Name: "Kopi Arabika 250g",
			}, nil
		},
	}

	tempDir := t.TempDir()
	consumer := NewInvoiceConsumer("", "", "", tempDir, orderRepo, storeRepo, &mockStaffRepo{}, prodRepo, invRepo)

	delivery := amqp.Delivery{
		Acknowledger: mockAck,
		DeliveryTag:  3,
		RoutingKey:   "order.confirmed",
		Body:         []byte(`{"order_id":"` + orderID + `"}`),
	}

	consumer.handleDelivery(context.Background(), delivery)

	if len(mockAck.NackCalls) != 0 {
		t.Errorf("expected 0 Nack calls, got %d", len(mockAck.NackCalls))
	}
	if len(mockAck.AckCalls) != 1 {
		t.Fatalf("expected exactly 1 Ack call, got %d", len(mockAck.AckCalls))
	}
	if len(invRepo.readyCalls) != 1 || invRepo.readyCalls[0] != orderID {
		t.Errorf("expected invoice repo UpdateReady called for %s", orderID)
	}

	// Pastikan file PDF benar-benar tersimpan di direktori
	files, err := os.ReadDir(tempDir)
	if err != nil || len(files) == 0 {
		t.Errorf("expected generated PDF file in %s, found %d files (err: %v)", tempDir, len(files), err)
	}
}

func TestInvoiceConsumer_ReadyUpdateFailure_RejectsToDLQ(t *testing.T) {
	ack := &MockAcknowledger{}
	orders := &mockOrderRepo{
		findByIDFunc: func(_ context.Context, id string) (*domain.Order, error) {
			return &domain.Order{ID: id, CreatedAt: time.Now()}, nil
		},
	}
	invoices := &mockInvoiceRepo{
		updateReadyFunc: func(context.Context, string, string, int64, time.Time) error {
			return errors.New("database unavailable")
		},
	}
	consumer := NewInvoiceConsumer("", "", "", t.TempDir(), orders, &mockStoreRepo{}, &mockStaffRepo{}, nil, invoices)
	consumer.handleDelivery(context.Background(), amqp.Delivery{
		Acknowledger: ack,
		DeliveryTag:  1,
		RoutingKey:   "order.confirmed",
		Body:         []byte(`{"order_id":"ORD-READY-UPDATE-FAILED"}`),
	})

	if len(invoices.readyCalls) != 1 || len(ack.AckCalls) != 0 || len(ack.NackCalls) != 1 || ack.NackCalls[0].Requeue {
		t.Fatalf("expected ready update followed by Nack without requeue, got updates=%v, Ack=%+v, Nack=%+v", invoices.readyCalls, ack.AckCalls, ack.NackCalls)
	}
}

// Test 4: Simulasi E2E Live RabbitMQ (apabila RabbitMQ sedang berjalan)
// Menguji penerbitan pesan racun (poison pill) ke queue kerja,
// verifikasi consumer me-reject pesan, dan verifikasi pesan mendarat di DLQ dengan metadata x-death.
func TestInvoiceConsumer_LiveRabbitMQ_DLQ_Simulation(t *testing.T) {
	rabbitURL := os.Getenv("RABBITMQ_URL")
	if rabbitURL == "" {
		rabbitURL = "amqp://guest:guest@localhost:5672/"
	}

	conn, err := amqp.Dial(rabbitURL)
	if err != nil {
		t.Skipf("skipping live RabbitMQ DLQ simulation: broker not reachable (%v)", err)
		return
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		t.Fatalf("failed to open channel: %v", err)
	}
	defer ch.Close()

	// 1. Declare DLX & DLQ
	dlx := "routeforce.dlx"
	dlq := "routeforce.invoices.dlq"
	dlqRoutingKey := "invoices.dead"
	_ = ch.ExchangeDeclare(dlx, "direct", true, false, false, false, nil)
	_, _ = ch.QueueDeclare(dlq, true, false, false, false, nil)
	_ = ch.QueueBind(dlq, dlqRoutingKey, dlx, false, nil)
	_, _ = ch.QueuePurge(dlq, false)

	// 2. Declare test work queue with DLQ settings
	testQueue := "test.routeforce.invoices.work"
	testExchange := "test.routeforce.events"
	testRoutingKey := "test.order.dlq"
	_ = ch.ExchangeDeclare(testExchange, "topic", true, false, false, false, nil)
	_, _ = ch.QueueDelete(testQueue, false, false, false)
	_, err = ch.QueueDeclare(testQueue, true, false, false, false, amqp.Table{
		"x-dead-letter-exchange":    dlx,
		"x-dead-letter-routing-key": dlqRoutingKey,
	})
	if err != nil {
		t.Fatalf("failed to declare test work queue: %v", err)
	}
	_ = ch.QueueBind(testQueue, testRoutingKey, testExchange, false, nil)

	// 3. Publish poison pill (order yang tidak ada di database)
	poisonPayload := []byte(`{"order_id":"POISON-ORDER-SIMULATION-999"}`)
	err = ch.PublishWithContext(context.Background(), testExchange, testRoutingKey, false, false, amqp.Publishing{
		ContentType: "application/json",
		Body:        poisonPayload,
	})
	if err != nil {
		t.Fatalf("failed to publish poison pill: %v", err)
	}

	// 4. Inisialisasi consumer yang gagal saat mencari order
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	mockOrder := &mockOrderRepo{
		findByIDFunc: func(ctx context.Context, id string) (*domain.Order, error) {
			return nil, errors.New("simulated error: order not found")
		},
	}
	consumer := &InvoiceConsumer{
		url:         rabbitURL,
		exchange:    testExchange,
		queueName:   testQueue,
		bindingKeys: []string{testRoutingKey},
		outputDir:   t.TempDir(),
		orderRepo:   mockOrder,
		storeRepo:   &mockStoreRepo{},
		staffRepo:   &mockStaffRepo{},
		productRepo: &mockProductRepo{},
		invoiceRepo: &mockInvoiceRepo{},
	}

	// Consume dari queue kerja dan jalankan handler
	msgs, err := ch.Consume(testQueue, "test-consumer", false, false, false, false, nil)
	if err != nil {
		t.Fatalf("failed to consume test queue: %v", err)
	}

	select {
	case msg := <-msgs:
		consumer.handleDelivery(ctx, msg)
	case <-time.After(3 * time.Second):
		t.Fatalf("timed out waiting for message in work queue")
	}

	// Dead-lettering happens asynchronously after the Nack reaches the broker.
	deadLetters, err := ch.Consume(dlq, "", false, false, false, false, nil)
	if err != nil {
		t.Fatalf("failed to consume DLQ: %v", err)
	}
	var dlqMsg amqp.Delivery
	select {
	case msg, ok := <-deadLetters:
		if !ok {
			t.Fatal("DLQ consumer closed before receiving the message")
		}
		dlqMsg = msg
	case <-ctx.Done():
		t.Fatalf("timed out waiting for message in DLQ %s", dlq)
	}
	_ = ch.Ack(dlqMsg.DeliveryTag, false)

	if string(dlqMsg.Body) != string(poisonPayload) {
		t.Errorf("expected DLQ payload %s, got %s", string(poisonPayload), string(dlqMsg.Body))
	}

	// Periksa header x-death yang ditempelkan oleh RabbitMQ
	if xDeath, exists := dlqMsg.Headers["x-death"]; !exists {
		t.Errorf("expected 'x-death' header in DLQ message, but none found")
	} else {
		t.Logf("Sukses! Pesan berhasil masuk ke DLQ dengan metadata x-death: %v", xDeath)
	}
}
