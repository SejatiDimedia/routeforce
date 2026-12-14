package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"

	"routeforce/order-service/internal/domain"
)

type AuditTrailRepository struct {
	db *sql.DB
}

func NewAuditTrailRepository(db *sql.DB) *AuditTrailRepository {
	return &AuditTrailRepository{db: db}
}

// Save menyimpan satu entri log audit secara permanen (immutable).
func (r *AuditTrailRepository) Save(ctx context.Context, entry *domain.AuditTrailEntry) error {
	return insertAuditTrail(ctx, r.db, entry)
}

func insertAuditTrail(ctx context.Context, db interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}, entry *domain.AuditTrailEntry) error {
	query := `
		INSERT INTO order_audit_trail (
			order_id,
			actor_id,
			actor_name,
			actor_role,
			action,
			previous_state,
			new_state,
			reason,
			metadata,
			created_at
		) VALUES ($1, NULLIF($2, '')::uuid, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id;
	`

	metadataJSON := []byte("{}")
	if entry.Metadata != nil {
		b, err := json.Marshal(entry.Metadata)
		if err != nil {
			return fmt.Errorf("failed to marshal order audit metadata: %w", err)
		}
		metadataJSON = b
	}

	actorIDStr := ""
	if entry.ActorID != nil && *entry.ActorID != "" {
		actorIDStr = *entry.ActorID
	}

	err := db.QueryRowContext(
		ctx,
		query,
		entry.OrderID,
		actorIDStr,
		entry.ActorName,
		entry.ActorRole,
		entry.Action,
		entry.PreviousState,
		entry.NewState,
		entry.Reason,
		metadataJSON,
		entry.CreatedAt,
	).Scan(&entry.ID)

	if err != nil {
		return fmt.Errorf("failed to insert order audit trail: %w", err)
	}

	return nil
}

// FindByOrderID mengambil seluruh riwayat kronologis audit log sebuah pesanan.
func (r *AuditTrailRepository) FindByOrderID(ctx context.Context, orderID string) ([]domain.AuditTrailEntry, error) {
	query := `
		SELECT
			id,
			order_id,
			actor_id,
			actor_name,
			actor_role,
			action,
			previous_state,
			new_state,
			reason,
			metadata,
			created_at
		FROM order_audit_trail
		WHERE order_id = $1
		ORDER BY created_at ASC;
	`

	rows, err := r.db.QueryContext(ctx, query, orderID)
	if err != nil {
		return nil, fmt.Errorf("failed to query audit trail for order %s: %w", orderID, err)
	}
	defer rows.Close()

	entries := make([]domain.AuditTrailEntry, 0)
	for rows.Next() {
		var (
			entry       domain.AuditTrailEntry
			actorID     sql.NullString
			reason      sql.NullString
			metadataRaw []byte
		)

		if err := rows.Scan(
			&entry.ID,
			&entry.OrderID,
			&actorID,
			&entry.ActorName,
			&entry.ActorRole,
			&entry.Action,
			&entry.PreviousState,
			&entry.NewState,
			&reason,
			&metadataRaw,
			&entry.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan audit trail entry: %w", err)
		}

		if actorID.Valid {
			entry.ActorID = &actorID.String
		}
		if reason.Valid {
			entry.Reason = reason.String
		}
		if len(metadataRaw) > 0 {
			var meta map[string]any
			if err := json.Unmarshal(metadataRaw, &meta); err == nil {
				entry.Metadata = meta
			}
		}

		entries = append(entries, entry)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error during audit trail iteration: %w", err)
	}

	return entries, nil
}
