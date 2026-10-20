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

func (r *WarehousePostgresRepository) FindAll(ctx context.Context) ([]*domain.Warehouse, error) {
	query := `
		SELECT w.id, w.name, w.territory_id, COALESCE(t.name, '') as territory_name, w.created_at
		FROM warehouse w
		LEFT JOIN territory t ON w.territory_id = t.id
		ORDER BY w.name ASC;
	`
	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to list warehouses: %w", err)
	}
	defer rows.Close()

	var warehouses []*domain.Warehouse
	for rows.Next() {
		var w domain.Warehouse
		if err := rows.Scan(&w.ID, &w.Name, &w.TerritoryID, &w.TerritoryName, &w.CreatedAt); err != nil {
			return nil, err
		}
		warehouses = append(warehouses, &w)
	}
	return warehouses, nil
}

func (r *WarehousePostgresRepository) FindByID(ctx context.Context, id string) (*domain.Warehouse, error) {
	query := `
		SELECT w.id, w.name, w.territory_id, COALESCE(t.name, '') as territory_name, w.created_at
		FROM warehouse w
		LEFT JOIN territory t ON w.territory_id = t.id
		WHERE w.id = $1;
	`
	var w domain.Warehouse
	err := r.db.QueryRowContext(ctx, query, id).Scan(&w.ID, &w.Name, &w.TerritoryID, &w.TerritoryName, &w.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrWarehouseNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("failed to find warehouse: %w", err)
	}
	return &w, nil
}

func (r *WarehousePostgresRepository) ListWarehouseStocks(ctx context.Context, warehouseID string) ([]*domain.WarehouseStockItem, error) {
	query := `
		SELECT 
			ws.id, 
			ws.warehouse_id, 
			ws.product_id, 
			p.sku, 
			p.name as product_name, 
			p.category, 
			p.base_price,
			ws.current_stock,
			COALESCE((
				SELECT SUM(sr.qty_reserved) 
				FROM stock_reservation sr 
				WHERE sr.warehouse_stock_id = ws.id 
				  AND sr.status = 'reserved' 
				  AND sr.expires_at > NOW()
			), 0) as reserved_stock,
			ws.updated_at
		FROM warehouse_stock ws
		JOIN product p ON ws.product_id = p.id
		WHERE ws.warehouse_id = $1
		ORDER BY p.name ASC;
	`
	rows, err := r.db.QueryContext(ctx, query, warehouseID)
	if err != nil {
		return nil, fmt.Errorf("failed to list warehouse stocks: %w", err)
	}
	defer rows.Close()

	var items []*domain.WarehouseStockItem
	for rows.Next() {
		var item domain.WarehouseStockItem
		if err := rows.Scan(
			&item.ID,
			&item.WarehouseID,
			&item.ProductID,
			&item.SKU,
			&item.ProductName,
			&item.Category,
			&item.BasePrice,
			&item.CurrentStock,
			&item.ReservedStock,
			&item.UpdatedAt,
		); err != nil {
			return nil, err
		}
		item.AvailableStock = item.CurrentStock - item.ReservedStock
		if item.AvailableStock < 0 {
			item.AvailableStock = 0
		}
		items = append(items, &item)
	}
	return items, nil
}

func (r *WarehousePostgresRepository) AdjustStock(
	ctx context.Context,
	warehouseID, productID string,
	deltaQty float64,
	mutationType, notes string,
) (*domain.WarehouseStockItem, error) {
	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, fmt.Errorf("failed to start tx: %w", err)
	}
	defer tx.Rollback()

	// 1. Ensure warehouse_stock row exists
	upsertQuery := `
		INSERT INTO warehouse_stock (id, warehouse_id, product_id, current_stock, created_at, updated_at)
		VALUES (uuid_generate_v4(), $1, $2, 0, NOW(), NOW())
		ON CONFLICT (warehouse_id, product_id) DO NOTHING;
	`
	if _, err := tx.ExecContext(ctx, upsertQuery, warehouseID, productID); err != nil {
		return nil, fmt.Errorf("failed to upsert stock row: %w", err)
	}

	// 2. Lock and retrieve current stock
	var (
		stockID      string
		currentStock float64
	)
	lockQuery := `
		SELECT id, current_stock
		FROM warehouse_stock
		WHERE warehouse_id = $1 AND product_id = $2
		FOR UPDATE;
	`
	if err := tx.QueryRowContext(ctx, lockQuery, warehouseID, productID).Scan(&stockID, &currentStock); err != nil {
		return nil, fmt.Errorf("failed to lock stock row: %w", err)
	}

	newStock := currentStock + deltaQty
	if newStock < 0 {
		return nil, domain.ErrInvalidStockDelta
	}

	// 3. Update stock
	updateQuery := `
		UPDATE warehouse_stock
		SET current_stock = $1, updated_at = NOW()
		WHERE id = $2;
	`
	if _, err := tx.ExecContext(ctx, updateQuery, newStock, stockID); err != nil {
		return nil, fmt.Errorf("failed to update stock: %w", err)
	}

	// 4. Record stock mutation audit trail
	mutType := mutationType
	if mutType == "" {
		if deltaQty >= 0 {
			mutType = "in"
		} else {
			mutType = "adjustment"
		}
	}
	mutQuery := `
		INSERT INTO stock_mutation (id, warehouse_stock_id, type, qty, reference_order_id, created_at)
		VALUES (uuid_generate_v4(), $1, $2, $3, $4, NOW());
	`
	var absDelta = deltaQty
	if absDelta < 0 {
		absDelta = -absDelta
	}
	refOrder := notes
	if refOrder == "" {
		refOrder = "manual_admin_adjustment"
	}
	if _, err := tx.ExecContext(ctx, mutQuery, stockID, mutType, absDelta, refOrder); err != nil {
		return nil, fmt.Errorf("failed to record stock mutation: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("failed to commit stock adjustment: %w", err)
	}

	// 5. Fetch updated item with product details
	return r.findStockItemByID(ctx, stockID)
}

func (r *WarehousePostgresRepository) findStockItemByID(ctx context.Context, stockID string) (*domain.WarehouseStockItem, error) {
	query := `
		SELECT 
			ws.id, 
			ws.warehouse_id, 
			ws.product_id, 
			p.sku, 
			p.name as product_name, 
			p.category, 
			p.base_price,
			ws.current_stock,
			COALESCE((
				SELECT SUM(sr.qty_reserved) 
				FROM stock_reservation sr 
				WHERE sr.warehouse_stock_id = ws.id 
				  AND sr.status = 'reserved' 
				  AND sr.expires_at > NOW()
			), 0) as reserved_stock,
			ws.updated_at
		FROM warehouse_stock ws
		JOIN product p ON ws.product_id = p.id
		WHERE ws.id = $1;
	`
	var item domain.WarehouseStockItem
	err := r.db.QueryRowContext(ctx, query, stockID).Scan(
		&item.ID,
		&item.WarehouseID,
		&item.ProductID,
		&item.SKU,
		&item.ProductName,
		&item.Category,
		&item.BasePrice,
		&item.CurrentStock,
		&item.ReservedStock,
		&item.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	item.AvailableStock = item.CurrentStock - item.ReservedStock
	if item.AvailableStock < 0 {
		item.AvailableStock = 0
	}
	return &item, nil
}

func (r *WarehousePostgresRepository) EnsureProductStockEntries(ctx context.Context, productID string) error {
	query := `
		INSERT INTO warehouse_stock (id, warehouse_id, product_id, current_stock, created_at, updated_at)
		SELECT uuid_generate_v4(), w.id, $1, 0, NOW(), NOW()
		FROM warehouse w
		ON CONFLICT (warehouse_id, product_id) DO NOTHING;
	`
	_, err := r.db.ExecContext(ctx, query, productID)
	return err
}
