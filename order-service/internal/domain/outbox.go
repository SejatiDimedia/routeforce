package domain

import (
	"errors"
	"strings"
	"time"
)

var (
	ErrEmptyAggregateType  = errors.New("aggregate_type cannot be empty")
	ErrEmptyAggregateID    = errors.New("aggregate_id cannot be empty")
	ErrEmptyEventType      = errors.New("event_type cannot be empty")
	ErrEmptyPayload        = errors.New("payload cannot be empty")
	ErrOutboxEventNotFound = errors.New("outbox event not found")
	ErrEventUnroutable     = errors.New("event has no RabbitMQ route")
)

type OutboxStatus string

const (
	OutboxStatusPending OutboxStatus = "pending"
	OutboxStatusSent    OutboxStatus = "sent"
	OutboxStatusFailed  OutboxStatus = "failed"
)

func (s OutboxStatus) IsValid() bool {
	switch s {
	case OutboxStatusPending, OutboxStatusSent, OutboxStatusFailed:
		return true
	default:
		return false
	}
}

type OutboxEvent struct {
	ID            string
	AggregateType string
	AggregateID   string
	EventType     string
	Payload       []byte
	Status        OutboxStatus
	RetryCount    int
	CreatedAt     time.Time
	SentAt        *time.Time
}

func NewOutboxEvent(id, aggregateType, aggregateID, eventType string, payload []byte) (*OutboxEvent, error) {
	if strings.TrimSpace(id) == "" {
		return nil, errors.New("outbox event id cannot be empty")
	}
	if strings.TrimSpace(aggregateType) == "" {
		return nil, ErrEmptyAggregateType
	}
	if strings.TrimSpace(aggregateID) == "" {
		return nil, ErrEmptyAggregateID
	}
	if strings.TrimSpace(eventType) == "" {
		return nil, ErrEmptyEventType
	}
	if len(payload) == 0 {
		return nil, ErrEmptyPayload
	}

	return &OutboxEvent{
		ID:            strings.TrimSpace(id),
		AggregateType: strings.TrimSpace(aggregateType),
		AggregateID:   strings.TrimSpace(aggregateID),
		EventType:     strings.TrimSpace(eventType),
		Payload:       payload,
		Status:        OutboxStatusPending,
		RetryCount:    0,
		CreatedAt:     time.Now().UTC(),
		SentAt:        nil,
	}, nil
}

func (e *OutboxEvent) MarkSent(sentAt time.Time) {
	e.Status = OutboxStatusSent
	utc := sentAt.UTC()
	e.SentAt = &utc
}

func (e *OutboxEvent) MarkFailed() {
	e.Status = OutboxStatusFailed
}

func (e *OutboxEvent) IncrementRetry() {
	e.RetryCount++
}
