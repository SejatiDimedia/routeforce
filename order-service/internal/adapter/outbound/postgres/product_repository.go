package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"routeforce/order-service/internal/domain"
)

// ProductPostgresRepository implements domain.ProductRepository and domain.ProductPriceProvider using PostgreSQL.
type ProductPostgresRepository struct {
	db *sql.DB
}

// NewProductPostgresRepository creates a new ProductPostgresRepository instance.
func NewProductPostgresRepository(db *sql.DB) *ProductPostgresRepository {
	return &ProductPostgresRepository{db: db}
}

// FindByID retrieves a product by its UUID.
func (r *ProductPostgresRepository) FindByID(ctx context.Context, id string) (*domain.Product, error) {
	query := `
		SELECT id, sku, name, base_price, category, is_active
		FROM product
		WHERE id = $1;
	`

	var p domain.Product
	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&p.ID,
		&p.SKU,
		&p.Name,
		&p.BasePrice,
		&p.Category,
		&p.IsActive,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrProductNotFound
		}
		return nil, fmt.Errorf("failed to query product by ID: %w", err)
	}

	return &p, nil
}

// FindBySKU retrieves a product by its unique SKU code.
func (r *ProductPostgresRepository) FindBySKU(ctx context.Context, sku string) (*domain.Product, error) {
	query := `
		SELECT id, sku, name, base_price, category, is_active
		FROM product
		WHERE sku = $1;
	`

	var p domain.Product
	err := r.db.QueryRowContext(ctx, query, sku).Scan(
		&p.ID,
		&p.SKU,
		&p.Name,
		&p.BasePrice,
		&p.Category,
		&p.IsActive,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrProductNotFound
		}
		return nil, fmt.Errorf("failed to query product by SKU: %w", err)
	}

	return &p, nil
}

// FindAllActive returns all active products in the master catalog.
func (r *ProductPostgresRepository) FindAllActive(ctx context.Context) ([]*domain.Product, error) {
	query := `
		SELECT id, sku, name, base_price, category, is_active
		FROM product
		WHERE is_active = TRUE
		ORDER BY name ASC;
	`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to query active products: %w", err)
	}
	defer rows.Close()

	var products []*domain.Product
	for rows.Next() {
		var p domain.Product
		if err := rows.Scan(
			&p.ID,
			&p.SKU,
			&p.Name,
			&p.BasePrice,
			&p.Category,
			&p.IsActive,
		); err != nil {
			return nil, fmt.Errorf("failed to scan product row: %w", err)
		}
		products = append(products, &p)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error during products iteration: %w", err)
	}

	return products, nil
}

// FindAll returns all products in the master catalog, including inactive ones.
func (r *ProductPostgresRepository) FindAll(ctx context.Context) ([]*domain.Product, error) {
	query := `
		SELECT id, sku, name, base_price, category, is_active
		FROM product
		ORDER BY name ASC;
	`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("failed to query all products: %w", err)
	}
	defer rows.Close()

	var products []*domain.Product
	for rows.Next() {
		var p domain.Product
		if err := rows.Scan(
			&p.ID,
			&p.SKU,
			&p.Name,
			&p.BasePrice,
			&p.Category,
			&p.IsActive,
		); err != nil {
			return nil, fmt.Errorf("failed to scan product row: %w", err)
		}
		products = append(products, &p)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error during products iteration: %w", err)
	}

	return products, nil
}

// Save inserts or updates a product record.
func (r *ProductPostgresRepository) Save(ctx context.Context, product *domain.Product) error {
	query := `
		INSERT INTO product (id, sku, name, base_price, category, is_active)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (id) DO UPDATE SET
			sku = EXCLUDED.sku,
			name = EXCLUDED.name,
			base_price = EXCLUDED.base_price,
			category = EXCLUDED.category,
			is_active = EXCLUDED.is_active;
	`

	_, err := r.db.ExecContext(
		ctx,
		query,
		product.ID,
		product.SKU,
		product.Name,
		product.BasePrice,
		product.Category,
		product.IsActive,
	)
	if err != nil {
		return fmt.Errorf("failed to save product %s: %w", product.SKU, err)
	}

	return nil
}

// GetPrice implements domain.ProductPriceProvider interface.
func (r *ProductPostgresRepository) GetPrice(ctx context.Context, productID string) (float64, error) {
	p, err := r.FindByID(ctx, productID)
	if err != nil {
		return 0, err
	}
	if !p.IsActive {
		return 0, domain.ErrInactiveProduct
	}
	return p.BasePrice, nil
}

// Delete deletes a product if it has never been used in orders or stock movements.
// If it has order items, mutations, or non-zero stock, it safely archives the product (is_active = false).
func (r *ProductPostgresRepository) Delete(ctx context.Context, id string) (string, error) {
	// 1. Check if product exists
	_, err := r.FindByID(ctx, id)
	if err != nil {
		return "", err
	}

	// 2. Check if product has order items
	var orderItemCount int
	err = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM order_item WHERE product_id = $1`, id).Scan(&orderItemCount)
	if err != nil {
		return "", fmt.Errorf("failed to check order items: %w", err)
	}

	// 3. Check if product has stock mutations
	var mutationCount int
	err = r.db.QueryRowContext(ctx, `
		SELECT COUNT(*) 
		FROM stock_mutation sm
		JOIN warehouse_stock ws ON sm.warehouse_stock_id = ws.id
		WHERE ws.product_id = $1
	`, id).Scan(&mutationCount)
	if err != nil {
		return "", fmt.Errorf("failed to check stock mutations: %w", err)
	}

	// 4. Check if product has any non-zero current stock
	var totalStock int
	err = r.db.QueryRowContext(ctx, `
		SELECT COALESCE(SUM(current_stock)::int, 0)
		FROM warehouse_stock
		WHERE product_id = $1
	`, id).Scan(&totalStock)
	if err != nil {
		return "", fmt.Errorf("failed to check current stock: %w", err)
	}

	// If product has orders, mutations, or existing stock on hand, archive it (soft-delete)
	if orderItemCount > 0 || mutationCount > 0 || totalStock > 0 {
		_, err = r.db.ExecContext(ctx, `UPDATE product SET is_active = FALSE WHERE id = $1`, id)
		if err != nil {
			return "", fmt.Errorf("failed to archive product: %w", err)
		}
		return "archived", nil
	}

	// Otherwise, it's safe to hard delete. First remove initial zero-stock entries, then delete product.
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()

	_, err = tx.ExecContext(ctx, `DELETE FROM warehouse_stock WHERE product_id = $1`, id)
	if err != nil {
		return "", fmt.Errorf("failed to clean warehouse stocks: %w", err)
	}

	res, err := tx.ExecContext(ctx, `DELETE FROM product WHERE id = $1`, id)
	if err != nil {
		return "", fmt.Errorf("failed to delete product: %w", err)
	}
	rowsAffected, _ := res.RowsAffected()
	if rowsAffected == 0 {
		return "", domain.ErrProductNotFound
	}

	if err := tx.Commit(); err != nil {
		return "", err
	}

	return "deleted", nil
}
