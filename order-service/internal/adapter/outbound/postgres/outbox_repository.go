package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type OutboxPostgresRepository struct {
	db *sql.DB
}

func NewOutboxPostgresRepository(db *sql.DB) *OutboxPostgresRepository {
	return &OutboxPostgresRepository{db: db}
}

func (r *OutboxPostgresRepository) Save(ctx context.Context, event *domain.OutboxEvent) error {
	return insertOutboxEvent(ctx, r.db, event)
}

func insertOutboxEvent(ctx context.Context, db interface {
	ExecContext(context.Context, string, ...any) (sql.Result, error)
}, event *domain.OutboxEvent) error {
	query := `
		INSERT INTO outbox_event (
			id, aggregate_type, aggregate_id, event_type, payload, status, retry_count, created_at, sent_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`
	_, err := db.ExecContext(
		ctx,
		query,
		event.ID,
		event.AggregateType,
		event.AggregateID,
		event.EventType,
		event.Payload,
		string(event.Status),
		event.RetryCount,
		event.CreatedAt,
		event.SentAt,
	)
	if err != nil {
		return fmt.Errorf("failed to insert outbox event: %w", err)
	}
	return nil
}

func (r *OutboxPostgresRepository) FindPendingEvents(ctx context.Context, limit int) ([]*domain.OutboxEvent, error) {
	if limit <= 0 {
		limit = 50
	}

	query := `
		SELECT id, aggregate_type, aggregate_id, event_type, payload, status, retry_count, created_at, sent_at
		FROM outbox_event
		WHERE status = 'pending'
		ORDER BY retry_count ASC, created_at ASC, id ASC
		LIMIT $1
	`

	rows, err := r.db.QueryContext(ctx, query, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to query pending outbox events: %w", err)
	}
	defer rows.Close()

	var events []*domain.OutboxEvent
	for rows.Next() {
		var (
			id            string
			aggregateType string
			aggregateID   string
			eventType     string
			payload       []byte
			statusStr     string
			retryCount    int
			createdAt     time.Time
			sentAt        sql.NullTime
		)

		err := rows.Scan(
			&id,
			&aggregateType,
			&aggregateID,
			&eventType,
			&payload,
			&statusStr,
			&retryCount,
			&createdAt,
			&sentAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan outbox event: %w", err)
		}

		var sentAtPtr *time.Time
		if sentAt.Valid {
			t := sentAt.Time
			sentAtPtr = &t
		}

		events = append(events, &domain.OutboxEvent{
			ID:            id,
			AggregateType: aggregateType,
			AggregateID:   aggregateID,
			EventType:     eventType,
			Payload:       payload,
			Status:        domain.OutboxStatus(statusStr),
			RetryCount:    retryCount,
			CreatedAt:     createdAt,
			SentAt:        sentAtPtr,
		})
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating outbox event rows: %w", err)
	}

	return events, nil
}

func (r *OutboxPostgresRepository) MarkSent(ctx context.Context, id string, sentAt time.Time) error {
	query := `
		UPDATE outbox_event
		SET status = 'sent', sent_at = COALESCE(sent_at, $2)
		WHERE id = $1 AND status IN ('pending', 'sent')
	`
	res, err := r.db.ExecContext(ctx, query, id, sentAt.UTC())
	if err != nil {
		return fmt.Errorf("failed to mark outbox event as sent: %w", err)
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return domain.ErrOutboxEventNotFound
	}
	return nil
}

func (r *OutboxPostgresRepository) RecordPublishFailure(ctx context.Context, id string) error {
	const query = `UPDATE outbox_event SET retry_count = retry_count + 1 WHERE id = $1 AND status = 'pending'`
	if _, err := r.db.ExecContext(ctx, query, id); err != nil {
		return fmt.Errorf("failed to record outbox attempt: %w", err)
	}
	return nil
}

func (r *OutboxPostgresRepository) MarkFailed(ctx context.Context, id string) error {
	query := `
		UPDATE outbox_event
		SET status = 'failed'
		WHERE id = $1
	`
	res, err := r.db.ExecContext(ctx, query, id)
	if err != nil {
		return fmt.Errorf("failed to mark outbox event as failed: %w", err)
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return domain.ErrOutboxEventNotFound
	}
	return nil
}
