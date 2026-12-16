package application_test

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"routeforce/order-service/internal/application"
	"routeforce/order-service/internal/domain"
)

// MockOutboxRepository for unit testing
type mockOutboxRepository struct {
	events    map[string]*domain.OutboxEvent
	sentCalls map[string]time.Time
	saveFunc  func(ctx context.Context, event *domain.OutboxEvent) error
}

func newMockOutboxRepository() *mockOutboxRepository {
	return &mockOutboxRepository{
		events:    make(map[string]*domain.OutboxEvent),
		sentCalls: make(map[string]time.Time),
	}
}

func (m *mockOutboxRepository) Save(ctx context.Context, event *domain.OutboxEvent) error {
	if m.saveFunc != nil {
		return m.saveFunc(ctx, event)
	}
	m.events[event.ID] = event
	return nil
}

func (m *mockOutboxRepository) FindPendingEvents(ctx context.Context, limit int) ([]*domain.OutboxEvent, error) {
	var pending []*domain.OutboxEvent
	for _, e := range m.events {
		if e.Status == domain.OutboxStatusPending {
			pending = append(pending, e)
			if len(pending) >= limit {
				break
			}
		}
	}
	return pending, nil
}

func (m *mockOutboxRepository) MarkSent(ctx context.Context, id string, sentAt time.Time) error {
	m.sentCalls[id] = sentAt
	if e, ok := m.events[id]; ok {
		e.MarkSent(sentAt)
	}
	return nil
}

func (m *mockOutboxRepository) MarkFailed(ctx context.Context, id string) error {
	m.events[id].MarkFailed()
	return nil
}

func (m *mockOutboxRepository) RecordPublishFailure(ctx context.Context, id string) error {
	m.events[id].IncrementRetry()
	return nil
}

// MockEventPublisher for unit testing
type mockEventPublisher struct {
	publishedEvents []publishedCall
	publishErr      error
}

type publishedCall struct {
	Exchange   string
	RoutingKey string
	Payload    []byte
	MessageID  string
}

func (m *mockEventPublisher) Publish(ctx context.Context, exchange, routingKey, messageID string, payload []byte) error {
	if m.publishErr != nil {
		return m.publishErr
	}
	m.publishedEvents = append(m.publishedEvents, publishedCall{
		Exchange:   exchange,
		RoutingKey: routingKey,
		Payload:    payload,
		MessageID:  messageID,
	})
	return nil
}

// AAA Test 1: Happy Path - Successfully publish pending events
func TestOutboxPublisher_PublishPendingEvents_Success(t *testing.T) {
	// Arrange
	ctx := context.Background()
	repo := newMockOutboxRepository()
	publisher := &mockEventPublisher{}

	evt1, _ := domain.NewOutboxEvent("evt-1", "order", "ord-1", "order.created", []byte(`{"order_id":"ord-1"}`))
	evt2, _ := domain.NewOutboxEvent("evt-2", "order", "ord-2", "order.created", []byte(`{"order_id":"ord-2"}`))
	repo.events["evt-1"] = evt1
	repo.events["evt-2"] = evt2

	outboxWorker := application.NewOutboxPublisher(repo, publisher, "routeforce.events")

	// Act
	count, err := outboxWorker.PublishPendingEvents(ctx, 10)

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if count != 2 {
		t.Fatalf("expected 2 published events, got %d", count)
	}
	if len(publisher.publishedEvents) != 2 {
		t.Fatalf("expected 2 publisher calls, got %d", len(publisher.publishedEvents))
	}
	if len(repo.sentCalls) != 2 {
		t.Fatalf("expected 2 MarkSent calls, got %d", len(repo.sentCalls))
	}
	if evt1.Status != domain.OutboxStatusSent || evt2.Status != domain.OutboxStatusSent {
		t.Errorf("expected both events to have status 'sent'")
	}
	if publisher.publishedEvents[0].RoutingKey != "order.created" {
		t.Errorf("expected routing key 'order.created', got %s", publisher.publishedEvents[0].RoutingKey)
	}
}

// AAA Test 2: Negative Case - Broker failure leaves event pending with incremented retry
func TestOutboxPublisher_PublishPendingEvents_BrokerFailure(t *testing.T) {
	// Arrange
	ctx := context.Background()
	repo := newMockOutboxRepository()
	publisher := &mockEventPublisher{
		publishErr: errors.New("connection closed by rabbitmq broker"),
	}

	evt1, _ := domain.NewOutboxEvent("evt-1", "order", "ord-1", "order.created", []byte(`{"order_id":"ord-1"}`))
	repo.events["evt-1"] = evt1

	outboxWorker := application.NewOutboxPublisher(repo, publisher, "routeforce.events")

	// Act
	count, err := outboxWorker.PublishPendingEvents(ctx, 10)

	// Assert
	if err != nil {
		t.Fatalf("expected no fatal error, got %v", err)
	}
	if count != 0 {
		t.Errorf("expected 0 published count, got %d", count)
	}
	if len(repo.sentCalls) != 0 {
		t.Errorf("expected 0 MarkSent calls, got %d", len(repo.sentCalls))
	}
	if evt1.RetryCount != 1 {
		t.Errorf("expected retry count 1, got %d", evt1.RetryCount)
	}
	if evt1.Status != domain.OutboxStatusPending {
		t.Errorf("expected status to remain pending, got %s", evt1.Status)
	}
}

func TestOutboxPublisher_RetriesAfterBrokerRecovery(t *testing.T) {
	ctx := context.Background()
	repo := newMockOutboxRepository()
	publisher := &mockEventPublisher{publishErr: errors.New("connection closed by broker")}
	event, _ := domain.NewOutboxEvent("evt-1", "order", "ord-1", "order.created", []byte(`{"order_id":"ord-1"}`))
	repo.events[event.ID] = event
	worker := application.NewOutboxPublisher(repo, publisher, "routeforce.events")

	for attempt := 1; attempt <= 6; attempt++ {
		count, err := worker.PublishPendingEvents(ctx, 10)
		if err != nil || count != 0 || event.Status != domain.OutboxStatusPending || event.RetryCount != attempt {
			t.Fatalf("attempt %d should leave the event pending, got count=%d event=%+v err=%v", attempt, count, event, err)
		}
	}
	publisher.publishErr = nil

	count, err := worker.PublishPendingEvents(ctx, 10)
	if err != nil || count != 1 || event.Status != domain.OutboxStatusSent {
		t.Fatalf("expected event sent after broker recovery, got count=%d event=%+v err=%v", count, event, err)
	}
	if len(publisher.publishedEvents) != 1 || publisher.publishedEvents[0].MessageID != event.ID {
		t.Fatalf("expected stable outbox message ID, got %+v", publisher.publishedEvents)
	}
}

// AAA Test 4: Atomic Outbox Persistence in CreateOrderUseCase
func TestCreateOrder_GeneratesOutboxEvent(t *testing.T) {
	// Arrange
	ctx := context.Background()
	mockOrderRepo := &MockOrderRepository{}
	mockPriceProvider := &MockPriceProvider{}

	useCase := withTestInventory(application.NewCreateOrderUseCase(mockOrderRepo, mockPriceProvider), "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33")

	input := application.CreateOrderInput{
		StoreID: "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		Channel: "field_visit",
		Items: []application.CreateOrderItemInput{
			{ProductID: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44", Qty: 2},
		},
	}

	// Act
	output, err := useCase.Execute(ctx, input)

	// Assert
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if output.OrderID == "" {
		t.Fatalf("expected non-empty order ID")
	}
	if mockOrderRepo.SavedOutboxEvent == nil {
		t.Fatalf("expected OutboxEvent to be created and saved atomically with order")
	}

	evt := mockOrderRepo.SavedOutboxEvent
	if evt.AggregateType != "order" {
		t.Errorf("expected aggregate type 'order', got %s", evt.AggregateType)
	}
	if evt.AggregateID != output.OrderID {
		t.Errorf("expected aggregate ID %s, got %s", output.OrderID, evt.AggregateID)
	}
	if evt.EventType != "order.created" {
		t.Errorf("expected event type 'order.created', got %s", evt.EventType)
	}
	if evt.Status != domain.OutboxStatusPending {
		t.Errorf("expected initial outbox status 'pending', got %s", evt.Status)
	}

	// Verify payload contains items and order details
	var payload map[string]interface{}
	if err := json.Unmarshal(evt.Payload, &payload); err != nil {
		t.Fatalf("failed to unmarshal outbox payload: %v", err)
	}
	if payload["order_id"] != output.OrderID {
		t.Errorf("payload order_id mismatch: %v vs %v", payload["order_id"], output.OrderID)
	}
	if payload["channel"] != "field_visit" {
		t.Errorf("payload channel mismatch: %v", payload["channel"])
	}
	items, ok := payload["items"].([]interface{})
	if !ok || len(items) != 1 {
		t.Errorf("expected 1 item in outbox payload, got %v", payload["items"])
	}
}
