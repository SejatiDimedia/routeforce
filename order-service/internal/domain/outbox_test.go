package domain_test

import (
	"testing"
	"time"

	"routeforce/order-service/internal/domain"
)

func TestNewOutboxEvent_Success(t *testing.T) {
	payload := []byte(`{"order_id":"01HZY3K9P2XR8YW3N5G9E7U6Q1","store_id":"store-123"}`)
	event, err := domain.NewOutboxEvent("evt-1", "order", "01HZY3K9P2XR8YW3N5G9E7U6Q1", "order.created", payload)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	if event.ID != "evt-1" {
		t.Errorf("expected ID 'evt-1', got %s", event.ID)
	}
	if event.AggregateType != "order" {
		t.Errorf("expected aggregate type 'order', got %s", event.AggregateType)
	}
	if event.AggregateID != "01HZY3K9P2XR8YW3N5G9E7U6Q1" {
		t.Errorf("expected aggregate ID '01HZY3K9P2XR8YW3N5G9E7U6Q1', got %s", event.AggregateID)
	}
	if event.EventType != "order.created" {
		t.Errorf("expected event type 'order.created', got %s", event.EventType)
	}
	if event.Status != domain.OutboxStatusPending {
		t.Errorf("expected initial status 'pending', got %s", event.Status)
	}
	if event.RetryCount != 0 {
		t.Errorf("expected retry count 0, got %d", event.RetryCount)
	}
	if event.SentAt != nil {
		t.Errorf("expected sent_at nil initially, got %v", event.SentAt)
	}
}

func TestNewOutboxEvent_ValidationErrors(t *testing.T) {
	validPayload := []byte(`{"test":true}`)

	tests := []struct {
		name          string
		id            string
		aggregateType string
		aggregateID   string
		eventType     string
		payload       []byte
		expectedErr   error
	}{
		{
			name:          "empty id",
			id:            "",
			aggregateType: "order",
			aggregateID:   "123",
			eventType:     "order.created",
			payload:       validPayload,
			expectedErr:   nil, // returns generic error
		},
		{
			name:          "empty aggregate type",
			id:            "evt-1",
			aggregateType: "",
			aggregateID:   "123",
			eventType:     "order.created",
			payload:       validPayload,
			expectedErr:   domain.ErrEmptyAggregateType,
		},
		{
			name:          "empty aggregate id",
			id:            "evt-1",
			aggregateType: "order",
			aggregateID:   "",
			eventType:     "order.created",
			payload:       validPayload,
			expectedErr:   domain.ErrEmptyAggregateID,
		},
		{
			name:          "empty event type",
			id:            "evt-1",
			aggregateType: "order",
			aggregateID:   "123",
			eventType:     "",
			payload:       validPayload,
			expectedErr:   domain.ErrEmptyEventType,
		},
		{
			name:          "empty payload",
			id:            "evt-1",
			aggregateType: "order",
			aggregateID:   "123",
			eventType:     "order.created",
			payload:       nil,
			expectedErr:   domain.ErrEmptyPayload,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := domain.NewOutboxEvent(tt.id, tt.aggregateType, tt.aggregateID, tt.eventType, tt.payload)
			if err == nil {
				t.Fatalf("expected error for %s, got nil", tt.name)
			}
			if tt.expectedErr != nil && err != tt.expectedErr {
				t.Errorf("expected error %v, got %v", tt.expectedErr, err)
			}
		})
	}
}

func TestOutboxEvent_StateTransitions(t *testing.T) {
	payload := []byte(`{"test":true}`)
	event, err := domain.NewOutboxEvent("evt-1", "order", "123", "order.created", payload)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Test IncrementRetry
	event.IncrementRetry()
	if event.RetryCount != 1 {
		t.Errorf("expected retry count 1, got %d", event.RetryCount)
	}

	// Test MarkFailed
	event.MarkFailed()
	if event.Status != domain.OutboxStatusFailed {
		t.Errorf("expected status 'failed', got %s", event.Status)
	}

	// Test MarkSent
	now := time.Now()
	event.MarkSent(now)
	if event.Status != domain.OutboxStatusSent {
		t.Errorf("expected status 'sent', got %s", event.Status)
	}
	if event.SentAt == nil || event.SentAt.Unix() != now.UTC().Unix() {
		t.Errorf("expected SentAt %v, got %v", now.UTC(), event.SentAt)
	}
}
