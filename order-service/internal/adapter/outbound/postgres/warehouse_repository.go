package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"routeforce/order-service/internal/domain"
)

type WarehousePostgresRepository struct {
	db *sql.DB
}

func NewWarehousePostgresRepository(db *sql.DB) *WarehousePostgresRepository {
	return &WarehousePostgresRepository{db: db}
}

func (r *WarehousePostgresRepository) FindIDByTerritoryID(ctx context.Context, territoryID string) (string, error) {
	query := `SELECT id FROM warehouse WHERE territory_id = $1 LIMIT 1`
	var id string
	err := r.db.QueryRowContext(ctx, query, territoryID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", domain.ErrWarehouseNotFound
	}
	if err != nil {
		return "", fmt.Errorf("failed to find warehouse by territory id: %w", err)
	}
	return id, nil
}
