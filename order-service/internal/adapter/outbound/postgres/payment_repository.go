package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type PaymentPostgresRepository struct {
	db *sql.DB
}

func NewPaymentPostgresRepository(db *sql.DB) *PaymentPostgresRepository {
	return &PaymentPostgresRepository{db: db}
}

func (r *PaymentPostgresRepository) Save(ctx context.Context, payment *domain.PaymentCollection) error {
	query := `
		INSERT INTO payment_collection (
			id,
			order_id,
			collected_by,
			amount,
			method,
			idempotency_key,
			status,
			created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (idempotency_key) DO UPDATE SET
			status = EXCLUDED.status;
	`
	_, err := r.db.ExecContext(
		ctx,
		query,
		payment.ID,
		payment.OrderID,
		payment.CollectedBy,
		payment.Amount,
		string(payment.Method),
		payment.IdempotencyKey,
		string(payment.Status),
		payment.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to save payment collection: %w", err)
	}
	return nil
}

func (r *PaymentPostgresRepository) SaveWithOutboxAndOrderStatus(
	ctx context.Context,
	payment *domain.PaymentCollection,
	order *domain.Order,
	event *domain.OutboxEvent,
) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	// 1. Insert PaymentCollection
	insertPayment := `
		INSERT INTO payment_collection (
			id,
			order_id,
			collected_by,
			amount,
			method,
			idempotency_key,
			status,
			created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8);
	`
	_, err = tx.ExecContext(
		ctx,
		insertPayment,
		payment.ID,
		payment.OrderID,
		payment.CollectedBy,
		payment.Amount,
		string(payment.Method),
		payment.IdempotencyKey,
		string(payment.Status),
		payment.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to insert payment collection: %w", err)
	}

	// 2. Update Order payment_status
	if order != nil {
		updateOrder := `
			UPDATE "order"
			SET payment_status = $1
			WHERE id = $2;
		`
		_, err = tx.ExecContext(ctx, updateOrder, string(order.PaymentStatus), order.ID)
		if err != nil {
			return fmt.Errorf("failed to update order payment status: %w", err)
		}
	}

	// 3. Insert Outbox Event
	if event != nil {
		insertOutbox := `
			INSERT INTO outbox_event (
				id,
				aggregate_type,
				aggregate_id,
				event_type,
				payload,
				status,
				created_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7);
		`
		_, err = tx.ExecContext(
			ctx,
			insertOutbox,
			event.ID,
			event.AggregateType,
			event.AggregateID,
			event.EventType,
			event.Payload,
			string(event.Status),
			event.CreatedAt,
		)
		if err != nil {
			return fmt.Errorf("failed to insert outbox event: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit payment transaction: %w", err)
	}
	return nil
}

func (r *PaymentPostgresRepository) FindByID(ctx context.Context, id string) (*domain.PaymentCollection, error) {
	query := `
		SELECT
			id,
			order_id,
			collected_by,
			amount,
			method,
			idempotency_key,
			status,
			created_at
		FROM payment_collection
		WHERE id = $1;
	`
	var (
		pID, orderID, collectedBy, key string
		amount                         float64
		method, status                 string
		createdAt                      time.Time
	)

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&pID,
		&orderID,
		&collectedBy,
		&amount,
		&method,
		&key,
		&status,
		&createdAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrPaymentNotFound
		}
		return nil, fmt.Errorf("failed to query payment by id: %w", err)
	}

	return &domain.PaymentCollection{
		ID:             pID,
		OrderID:        orderID,
		CollectedBy:    collectedBy,
		Amount:         amount,
		Method:         domain.PaymentMethod(method),
		IdempotencyKey: key,
		Status:         domain.PaymentCollectionStatus(status),
		CreatedAt:      createdAt,
	}, nil
}

func (r *PaymentPostgresRepository) FindByIdempotencyKey(ctx context.Context, key string) (*domain.PaymentCollection, error) {
	query := `
		SELECT
			id,
			order_id,
			collected_by,
			amount,
			method,
			idempotency_key,
			status,
			created_at
		FROM payment_collection
		WHERE idempotency_key = $1;
	`
	var (
		id, orderID, collectedBy, k string
		amount                      float64
		method, status              string
		createdAt                   time.Time
	)

	err := r.db.QueryRowContext(ctx, query, key).Scan(
		&id,
		&orderID,
		&collectedBy,
		&amount,
		&method,
		&k,
		&status,
		&createdAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil // Not found is not an error for idempotency check
		}
		return nil, fmt.Errorf("failed to query payment by idempotency key: %w", err)
	}

	return &domain.PaymentCollection{
		ID:             id,
		OrderID:        orderID,
		CollectedBy:    collectedBy,
		Amount:         amount,
		Method:         domain.PaymentMethod(method),
		IdempotencyKey: k,
		Status:         domain.PaymentCollectionStatus(status),
		CreatedAt:      createdAt,
	}, nil
}

func (r *PaymentPostgresRepository) FindByOrderID(ctx context.Context, orderID string) ([]*domain.PaymentCollection, error) {
	query := `
		SELECT
			id,
			order_id,
			collected_by,
			amount,
			method,
			idempotency_key,
			status,
			created_at
		FROM payment_collection
		WHERE order_id = $1
		ORDER BY created_at ASC;
	`
	rows, err := r.db.QueryContext(ctx, query, orderID)
	if err != nil {
		return nil, fmt.Errorf("failed to query payments by order_id: %w", err)
	}
	defer rows.Close()

	var payments []*domain.PaymentCollection
	for rows.Next() {
		var (
			id, oID, collectedBy, key string
			amount                    float64
			method, status            string
			createdAt                 time.Time
		)

		if err := rows.Scan(
			&id,
			&oID,
			&collectedBy,
			&amount,
			&method,
			&key,
			&status,
			&createdAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan payment collection row: %w", err)
		}

		payments = append(payments, &domain.PaymentCollection{
			ID:             id,
			OrderID:        oID,
			CollectedBy:    collectedBy,
			Amount:         amount,
			Method:         domain.PaymentMethod(method),
			IdempotencyKey: key,
			Status:         domain.PaymentCollectionStatus(status),
			CreatedAt:      createdAt,
		})
	}

	return payments, nil
}

func (r *PaymentPostgresRepository) SumCollectedAmountByOrderID(ctx context.Context, orderID string) (float64, error) {
	query := `
		SELECT COALESCE(SUM(amount), 0)
		FROM payment_collection
		WHERE order_id = $1 AND status != 'failed';
	`
	var total float64
	err := r.db.QueryRowContext(ctx, query, orderID).Scan(&total)
	if err != nil {
		return 0, fmt.Errorf("failed to sum collected amount: %w", err)
	}
	return total, nil
}
