package application

import (
	"context"
	"errors"
	"fmt"
	"log"
	"time"

	"routeforce/order-service/internal/domain"
)

type OutboxPublisher struct {
	outboxRepo domain.OutboxRepository
	publisher  domain.EventPublisher
	exchange   string
}

func NewOutboxPublisher(outboxRepo domain.OutboxRepository, publisher domain.EventPublisher, exchange string) *OutboxPublisher {
	if exchange == "" {
		exchange = "routeforce.events"
	}
	return &OutboxPublisher{
		outboxRepo: outboxRepo,
		publisher:  publisher,
		exchange:   exchange,
	}
}

// PublishPendingEvents processes up to batchSize pending events and publishes them to RabbitMQ.
// Returns the number of successfully published events and any fatal error.
func (p *OutboxPublisher) PublishPendingEvents(ctx context.Context, batchSize int) (int, error) {
	if batchSize <= 0 {
		batchSize = 50
	}

	events, err := p.outboxRepo.FindPendingEvents(ctx, batchSize)
	if err != nil {
		return 0, fmt.Errorf("failed to query pending outbox events: %w", err)
	}

	if len(events) == 0 {
		return 0, nil
	}

	publishedCount := 0
	for _, event := range events {
		err := p.publisher.Publish(ctx, p.exchange, event.EventType, event.ID, event.Payload)
		if err != nil {
			if ctx.Err() != nil {
				return publishedCount, ctx.Err()
			}
			log.Printf("[OutboxPublisher] Failed to publish event %s (type: %s): %v", event.ID, event.EventType, err)
			if recordErr := p.outboxRepo.RecordPublishFailure(ctx, event.ID); recordErr != nil {
				return publishedCount, fmt.Errorf("record publish failure for %s: %w", event.ID, recordErr)
			}
			// Keep unrelated events moving when a routing key has no bound queue.
			// On a connection failure, retry on the next poll rather than dialing for every event.
			if !errors.Is(err, domain.ErrEventUnroutable) {
				break
			}
			continue
		}

		if err := p.outboxRepo.MarkSent(ctx, event.ID, time.Now()); err != nil {
			log.Printf("[OutboxPublisher] Warning: published event %s but failed to mark sent: %v", event.ID, err)
			continue
		}

		publishedCount++
	}

	return publishedCount, nil
}

// Start begins a polling loop that periodically publishes pending events until ctx is cancelled.
func (p *OutboxPublisher) Start(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	log.Printf("[OutboxPublisher] Background worker started with interval %v on exchange '%s'", interval, p.exchange)
	for {
		select {
		case <-ctx.Done():
			log.Println("[OutboxPublisher] Worker received cancellation, stopping...")
			return
		case <-ticker.C:
			count, err := p.PublishPendingEvents(ctx, 50)
			if err != nil {
				log.Printf("[OutboxPublisher] Error processing pending events: %v", err)
			} else if count > 0 {
				log.Printf("[OutboxPublisher] Successfully published %d event(s)", count)
			}
		}
	}
}
