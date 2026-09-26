package postgres

import (
	"context"
	"database/sql"
	"fmt"

	"routeforce/order-service/internal/domain"
)

type ConflictRepository struct {
	db *sql.DB
}

func NewConflictRepository(db *sql.DB) *ConflictRepository {
	return &ConflictRepository{db: db}
}

func (r *ConflictRepository) Save(ctx context.Context, c *domain.SyncConflictLog) error {
	query := `
		INSERT INTO sync_conflict_log (
			id,
			entity_type,
			entity_id,
			device_id,
			conflict_type,
			resolution,
			created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7)
	`
	_, err := r.db.ExecContext(
		ctx,
		query,
		c.ID,
		c.EntityType,
		c.EntityID,
		c.DeviceID,
		string(c.ConflictType),
		string(c.Resolution),
		c.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to insert sync_conflict_log: %w", err)
	}
	return nil
}

func (r *ConflictRepository) FindByDeviceID(ctx context.Context, deviceID string) ([]*domain.SyncConflictLog, error) {
	query := `
		SELECT id, entity_type, entity_id, device_id, conflict_type, resolution, created_at
		FROM sync_conflict_log
		WHERE device_id = $1
		ORDER BY created_at DESC
	`
	rows, err := r.db.QueryContext(ctx, query, deviceID)
	if err != nil {
		return nil, fmt.Errorf("failed to query sync_conflict_log: %w", err)
	}
	defer rows.Close()

	var logs []*domain.SyncConflictLog
	for rows.Next() {
		var l domain.SyncConflictLog
		var conflictType, resolution string
		if err := rows.Scan(
			&l.ID,
			&l.EntityType,
			&l.EntityID,
			&l.DeviceID,
			&conflictType,
			&resolution,
			&l.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan sync_conflict_log: %w", err)
		}
		l.ConflictType = domain.ConflictType(conflictType)
		l.Resolution = domain.ConflictResolution(resolution)
		logs = append(logs, &l)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating sync_conflict_log: %w", err)
	}

	return logs, nil
}
