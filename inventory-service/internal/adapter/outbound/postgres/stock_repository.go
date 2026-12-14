package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"routeforce/inventory-service/internal/domain"
)

type StockPostgresRepository struct {
	db *sql.DB
}

func NewStockPostgresRepository(db *sql.DB) *StockPostgresRepository {
	return &StockPostgresRepository{db: db}
}

func (r *StockPostgresRepository) FindWarehouseByID(ctx context.Context, id string) (*domain.Warehouse, error) {
	query := `SELECT id, name, territory_id, created_at FROM warehouse WHERE id = $1`
	var w domain.Warehouse
	err := r.db.QueryRowContext(ctx, query, id).Scan(&w.ID, &w.Name, &w.TerritoryID, &w.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrWarehouseNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("failed to find warehouse by id: %w", err)
	}
	return &w, nil
}

func (r *StockPostgresRepository) FindWarehouseByTerritoryID(ctx context.Context, territoryID string) (*domain.Warehouse, error) {
	query := `SELECT id, name, territory_id, created_at FROM warehouse WHERE territory_id = $1 LIMIT 1`
	var w domain.Warehouse
	err := r.db.QueryRowContext(ctx, query, territoryID).Scan(&w.ID, &w.Name, &w.TerritoryID, &w.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrWarehouseNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("failed to find warehouse by territory id: %w", err)
	}
	return &w, nil
}

func (r *StockPostgresRepository) GetStock(ctx context.Context, warehouseID, productID string) (*domain.WarehouseStock, error) {
	query := `
		SELECT id, warehouse_id, product_id, current_stock, created_at, updated_at
		FROM warehouse_stock
		WHERE warehouse_id = $1 AND product_id = $2
	`
	var s domain.WarehouseStock
	err := r.db.QueryRowContext(ctx, query, warehouseID, productID).Scan(
		&s.ID, &s.WarehouseID, &s.ProductID, &s.CurrentStock, &s.CreatedAt, &s.UpdatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrStockNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("failed to get stock: %w", err)
	}
	return &s, nil
}

func (r *StockPostgresRepository) GetStockByID(ctx context.Context, warehouseStockID string) (*domain.WarehouseStock, error) {
	query := `
		SELECT id, warehouse_id, product_id, current_stock, created_at, updated_at
		FROM warehouse_stock
		WHERE id = $1
	`
	var s domain.WarehouseStock
	err := r.db.QueryRowContext(ctx, query, warehouseStockID).Scan(
		&s.ID, &s.WarehouseID, &s.ProductID, &s.CurrentStock, &s.CreatedAt, &s.UpdatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrStockNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("failed to get stock by id: %w", err)
	}
	return &s, nil
}

func (r *StockPostgresRepository) GetActiveReservedQty(ctx context.Context, warehouseStockID string) (float64, error) {
	query := `
		SELECT COALESCE(SUM(qty_reserved), 0)
		FROM stock_reservation
		WHERE warehouse_stock_id = $1 AND status = 'reserved' AND expires_at > NOW()
	`
	var reserved float64
	err := r.db.QueryRowContext(ctx, query, warehouseStockID).Scan(&reserved)
	if err != nil {
		return 0, fmt.Errorf("failed to get active reserved qty: %w", err)
	}
	return reserved, nil
}

func (r *StockPostgresRepository) CreateReservation(ctx context.Context, res *domain.StockReservation) error {
	query := `
		INSERT INTO stock_reservation (id, warehouse_stock_id, order_id, qty_reserved, status, expires_at, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`
	_, err := r.db.ExecContext(ctx, query,
		res.ID, res.WarehouseStockID, res.OrderID, res.QtyReserved, string(res.Status), res.ExpiresAt, res.CreatedAt, res.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to create stock reservation: %w", err)
	}
	return nil
}

func (r *StockPostgresRepository) FindReservationsByOrderID(ctx context.Context, orderID string) ([]*domain.StockReservation, error) {
	query := `
		SELECT id, warehouse_stock_id, order_id, qty_reserved, status, expires_at, created_at, updated_at
		FROM stock_reservation
		WHERE order_id = $1
	`
	rows, err := r.db.QueryContext(ctx, query, orderID)
	if err != nil {
		return nil, fmt.Errorf("failed to find reservations by order id: %w", err)
	}
	defer rows.Close()

	var list []*domain.StockReservation
	for rows.Next() {
		var res domain.StockReservation
		var statusStr string
		err := rows.Scan(
			&res.ID, &res.WarehouseStockID, &res.OrderID, &res.QtyReserved, &statusStr, &res.ExpiresAt, &res.CreatedAt, &res.UpdatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan stock reservation: %w", err)
		}
		res.Status = domain.ReservationStatus(statusStr)
		list = append(list, &res)
	}

	return list, nil
}

func (r *StockPostgresRepository) UpdateReservationStatus(ctx context.Context, id string, status domain.ReservationStatus) error {
	query := `UPDATE stock_reservation SET status = $1, updated_at = NOW() WHERE id = $2 AND status = 'reserved'`
	_, err := r.db.ExecContext(ctx, query, string(status), id)
	if err != nil {
		return fmt.Errorf("failed to update reservation status: %w", err)
	}
	return nil
}

func (r *StockPostgresRepository) ReleaseReservationsByOrderID(ctx context.Context, orderID string) error {
	const query = `UPDATE stock_reservation SET status = 'released', updated_at = NOW() WHERE order_id = $1 AND status = 'reserved'`
	if _, err := r.db.ExecContext(ctx, query, orderID); err != nil {
		return fmt.Errorf("failed to release stock reservations: %w", err)
	}
	return nil
}

func (r *StockPostgresRepository) ConfirmReservationAndDeductStock(ctx context.Context, res *domain.StockReservation, mutation *domain.StockMutation) error {
	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	// 1. Update reservation status to confirmed
	updateResQuery := `UPDATE stock_reservation SET status = 'confirmed', updated_at = NOW() WHERE id = $1 AND status = 'reserved' AND expires_at > NOW()`
	updateRes, err := tx.ExecContext(ctx, updateResQuery, res.ID)
	if err != nil {
		return fmt.Errorf("failed to update reservation to confirmed: %w", err)
	}
	affected, err := updateRes.RowsAffected()
	if err != nil {
		return fmt.Errorf("check reservation confirmation: %w", err)
	}
	if affected == 0 {
		var status domain.ReservationStatus
		if err := tx.QueryRowContext(ctx, `SELECT status FROM stock_reservation WHERE id = $1`, res.ID).Scan(&status); err != nil {
			return fmt.Errorf("read reservation after confirmation attempt: %w", err)
		}
		if status == domain.ReservationStatusConfirmed {
			return nil
		}
		return domain.ErrReservationNotActive
	}

	// 2. Deduct physical stock
	deductStockQuery := `
		UPDATE warehouse_stock
		SET current_stock = current_stock - $1, updated_at = NOW()
		WHERE id = $2 AND current_stock >= $1
	`
	resResult, err := tx.ExecContext(ctx, deductStockQuery, res.QtyReserved, res.WarehouseStockID)
	if err != nil {
		return fmt.Errorf("failed to deduct warehouse stock: %w", err)
	}
	rowsAffected, _ := resResult.RowsAffected()
	if rowsAffected == 0 {
		return domain.ErrInsufficientStock
	}

	// 3. Insert stock mutation (audit trail)
	insertMutationQuery := `
		INSERT INTO stock_mutation (id, warehouse_stock_id, type, qty, reference_order_id, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`
	if _, err := tx.ExecContext(ctx, insertMutationQuery,
		mutation.ID, mutation.WarehouseStockID, string(mutation.Type), mutation.Qty, mutation.ReferenceOrderID, mutation.CreatedAt,
	); err != nil {
		return fmt.Errorf("failed to insert stock mutation audit trail: %w", err)
	}

	return tx.Commit()
}

func (r *StockPostgresRepository) ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*domain.WarehouseStock, error) {
	query := `
		SELECT id, warehouse_id, product_id, current_stock, created_at, updated_at
		FROM warehouse_stock
		WHERE warehouse_id = $1
		ORDER BY created_at ASC
	`
	rows, err := r.db.QueryContext(ctx, query, warehouseID)
	if err != nil {
		return nil, fmt.Errorf("failed to list warehouse stocks: %w", err)
	}
	defer rows.Close()

	var list []*domain.WarehouseStock
	for rows.Next() {
		var s domain.WarehouseStock
		if err := rows.Scan(&s.ID, &s.WarehouseID, &s.ProductID, &s.CurrentStock, &s.CreatedAt, &s.UpdatedAt); err != nil {
			return nil, err
		}
		list = append(list, &s)
	}
	return list, nil
}

func (r *StockPostgresRepository) ListMutations(ctx context.Context, warehouseStockID string) ([]*domain.StockMutation, error) {
	query := `
		SELECT id, warehouse_stock_id, type, qty, reference_order_id, created_at
		FROM stock_mutation
		WHERE warehouse_stock_id = $1
		ORDER BY created_at DESC
	`
	rows, err := r.db.QueryContext(ctx, query, warehouseStockID)
	if err != nil {
		return nil, fmt.Errorf("failed to list mutations: %w", err)
	}
	defer rows.Close()

	var list []*domain.StockMutation
	for rows.Next() {
		var m domain.StockMutation
		var typeStr string
		if err := rows.Scan(&m.ID, &m.WarehouseStockID, &typeStr, &m.Qty, &m.ReferenceOrderID, &m.CreatedAt); err != nil {
			return nil, err
		}
		m.Type = domain.MutationType(typeStr)
		list = append(list, &m)
	}
	return list, nil
}
