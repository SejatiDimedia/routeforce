package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

// VisitPostgresRepository implements domain.VisitRepository using PostgreSQL.
type VisitPostgresRepository struct {
	db *sql.DB
}

// NewVisitPostgresRepository creates a new instance of VisitPostgresRepository.
func NewVisitPostgresRepository(db *sql.DB) *VisitPostgresRepository {
	return &VisitPostgresRepository{db: db}
}

// Save inserts or updates a Visit record idempotently.
func (r *VisitPostgresRepository) Save(ctx context.Context, visit *domain.Visit) error {
	query := `
		INSERT INTO visit (
			id,
			store_id,
			sales_rep_id,
			checkin_at_client,
			checkin_lat,
			checkin_lng,
			checkout_at_client,
			synced_at,
			created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		ON CONFLICT (id) DO UPDATE SET
			checkout_at_client = EXCLUDED.checkout_at_client,
			synced_at = EXCLUDED.synced_at;
	`

	var checkoutAtClient sql.NullTime
	if visit.CheckoutAtClient != nil {
		checkoutAtClient = sql.NullTime{Time: *visit.CheckoutAtClient, Valid: true}
	}

	var syncedAt sql.NullTime
	if visit.SyncedAt != nil {
		syncedAt = sql.NullTime{Time: *visit.SyncedAt, Valid: true}
	}

	_, err := r.db.ExecContext(
		ctx,
		query,
		visit.ID,
		visit.StoreID,
		visit.SalesRepID,
		visit.CheckinAtClient,
		visit.CheckinLat,
		visit.CheckinLng,
		checkoutAtClient,
		syncedAt,
		visit.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to save visit %s: %w", visit.ID, err)
	}

	return nil
}

// FindByID retrieves a Visit by its ULID.
func (r *VisitPostgresRepository) FindByID(ctx context.Context, id string) (*domain.Visit, error) {
	query := `
		SELECT 
			id,
			store_id,
			sales_rep_id,
			checkin_at_client,
			checkin_lat,
			checkin_lng,
			checkout_at_client,
			synced_at,
			created_at
		FROM visit
		WHERE id = $1;
	`

	var (
		v                domain.Visit
		checkoutAtClient sql.NullTime
		syncedAt         sql.NullTime
	)

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&v.ID,
		&v.StoreID,
		&v.SalesRepID,
		&v.CheckinAtClient,
		&v.CheckinLat,
		&v.CheckinLng,
		&checkoutAtClient,
		&syncedAt,
		&v.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrVisitNotFound
		}
		return nil, fmt.Errorf("failed to query visit by ID %s: %w", id, err)
	}

	if checkoutAtClient.Valid {
		v.CheckoutAtClient = &checkoutAtClient.Time
	}
	if syncedAt.Valid {
		v.SyncedAt = &syncedAt.Time
	}

	return &v, nil
}

// FindBySalesRepAndDate retrieves all visits performed by a sales rep on a given date.
func (r *VisitPostgresRepository) FindBySalesRepAndDate(ctx context.Context, salesRepID string, date time.Time) ([]*domain.Visit, error) {
	startOfDay := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, date.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	query := `
		SELECT 
			id,
			store_id,
			sales_rep_id,
			checkin_at_client,
			checkin_lat,
			checkin_lng,
			checkout_at_client,
			synced_at,
			created_at
		FROM visit
		WHERE sales_rep_id = $1
		  AND checkin_at_client >= $2
		  AND checkin_at_client < $3
		ORDER BY checkin_at_client DESC;
	`

	rows, err := r.db.QueryContext(ctx, query, salesRepID, startOfDay, endOfDay)
	if err != nil {
		return nil, fmt.Errorf("failed to query visits by sales rep and date: %w", err)
	}
	defer rows.Close()

	var visits []*domain.Visit
	for rows.Next() {
		var (
			v                domain.Visit
			checkoutAtClient sql.NullTime
			syncedAt         sql.NullTime
		)

		if err := rows.Scan(
			&v.ID,
			&v.StoreID,
			&v.SalesRepID,
			&v.CheckinAtClient,
			&v.CheckinLat,
			&v.CheckinLng,
			&checkoutAtClient,
			&syncedAt,
			&v.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan visit row: %w", err)
		}

		if checkoutAtClient.Valid {
			v.CheckoutAtClient = &checkoutAtClient.Time
		}
		if syncedAt.Valid {
			v.SyncedAt = &syncedAt.Time
		}

		visits = append(visits, &v)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("row iteration error: %w", err)
	}

	return visits, nil
}

// FindActiveBySalesRep finds the most recent visit that has not been checked out yet.
func (r *VisitPostgresRepository) FindActiveBySalesRep(ctx context.Context, salesRepID string) (*domain.Visit, error) {
	query := `
		SELECT 
			id,
			store_id,
			sales_rep_id,
			checkin_at_client,
			checkin_lat,
			checkin_lng,
			checkout_at_client,
			synced_at,
			created_at
		FROM visit
		WHERE sales_rep_id = $1
		  AND checkout_at_client IS NULL
		ORDER BY checkin_at_client DESC
		LIMIT 1;
	`

	var (
		v                domain.Visit
		checkoutAtClient sql.NullTime
		syncedAt         sql.NullTime
	)

	err := r.db.QueryRowContext(ctx, query, salesRepID).Scan(
		&v.ID,
		&v.StoreID,
		&v.SalesRepID,
		&v.CheckinAtClient,
		&v.CheckinLat,
		&v.CheckinLng,
		&checkoutAtClient,
		&syncedAt,
		&v.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil // No active visit
		}
		return nil, fmt.Errorf("failed to query active visit: %w", err)
	}

	if checkoutAtClient.Valid {
		v.CheckoutAtClient = &checkoutAtClient.Time
	}
	if syncedAt.Valid {
		v.SyncedAt = &syncedAt.Time
	}

	return &v, nil
}
