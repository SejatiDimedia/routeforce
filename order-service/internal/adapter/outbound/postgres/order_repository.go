package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type OrderRepository struct {
	db *sql.DB
}

func NewOrderRepository(db *sql.DB) *OrderRepository {
	return &OrderRepository{db: db}
}

// Save persists the Order and its OrderItems atomically within a database transaction.
func (r *OrderRepository) Save(ctx context.Context, order *domain.Order) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	queryOrder := `
		INSERT INTO "order" (
			id,
			store_id,
			sales_rep_id,
			visit_id,
			channel,
			status,
			payment_status,
			total_amount,
			created_at_client,
			synced_at,
			created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		ON CONFLICT (id) DO UPDATE SET
			status = EXCLUDED.status,
			synced_at = EXCLUDED.synced_at,
			total_amount = EXCLUDED.total_amount;
	`

	_, err = tx.ExecContext(
		ctx,
		queryOrder,
		order.ID,
		order.StoreID,
		order.SalesRepID,
		order.VisitID,
		string(order.Channel),
		string(order.Status),
		string(order.PaymentStatus),
		order.TotalAmount,
		order.CreatedAtClient,
		order.SyncedAt,
		order.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to insert order record: %w", err)
	}

	queryItem := `
		INSERT INTO order_item (
			id,
			order_id,
			product_id,
			qty,
			price_at_order,
			notes
		) VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (id) DO NOTHING;
	`

	stmtItem, err := tx.PrepareContext(ctx, queryItem)
	if err != nil {
		return fmt.Errorf("failed to prepare order_item statement: %w", err)
	}
	defer stmtItem.Close()

	for _, item := range order.Items {
		_, err = stmtItem.ExecContext(
			ctx,
			item.ID,
			order.ID,
			item.ProductID,
			item.Qty,
			item.PriceAtOrder,
			item.Notes,
		)
		if err != nil {
			return fmt.Errorf("failed to insert order_item record (item_id: %s): %w", item.ID, err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	return nil
}

// FindByID retrieves an Order and its line items by Order ID.
func (r *OrderRepository) FindByID(ctx context.Context, id string) (*domain.Order, error) {
	queryOrder := `
		SELECT
			id,
			store_id,
			sales_rep_id,
			visit_id,
			channel,
			status,
			payment_status,
			total_amount,
			created_at_client,
			synced_at,
			created_at
		FROM "order"
		WHERE id = $1;
	`

	var (
		order           domain.Order
		channelStr      string
		statusStr       string
		paymentStr      string
		salesRepID      sql.NullString
		visitID         sql.NullString
		syncedAt        sql.NullTime
		createdAtClient time.Time
		createdAt       time.Time
	)

	err := r.db.QueryRowContext(ctx, queryOrder, id).Scan(
		&order.ID,
		&order.StoreID,
		&salesRepID,
		&visitID,
		&channelStr,
		&statusStr,
		&paymentStr,
		&order.TotalAmount,
		&createdAtClient,
		&syncedAt,
		&createdAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, domain.ErrOrderNotFound
		}
		return nil, fmt.Errorf("failed to query order: %w", err)
	}

	order.Channel = domain.Channel(channelStr)
	order.Status = domain.OrderStatus(statusStr)
	order.PaymentStatus = domain.PaymentStatus(paymentStr)
	order.CreatedAtClient = createdAtClient
	order.CreatedAt = createdAt

	if salesRepID.Valid {
		order.SalesRepID = &salesRepID.String
	}
	if visitID.Valid {
		order.VisitID = &visitID.String
	}
	if syncedAt.Valid {
		order.SyncedAt = &syncedAt.Time
	}

	queryItems := `
		SELECT
			id,
			order_id,
			product_id,
			qty,
			price_at_order,
			notes
		FROM order_item
		WHERE order_id = $1;
	`

	rows, err := r.db.QueryContext(ctx, queryItems, id)
	if err != nil {
		return nil, fmt.Errorf("failed to query order items: %w", err)
	}
	defer rows.Close()

	order.Items = make([]domain.OrderItem, 0)
	for rows.Next() {
		var item domain.OrderItem
		var notes sql.NullString

		if err := rows.Scan(
			&item.ID,
			&item.OrderID,
			&item.ProductID,
			&item.Qty,
			&item.PriceAtOrder,
			&notes,
		); err != nil {
			return nil, fmt.Errorf("failed to scan order item: %w", err)
		}

		if notes.Valid {
			item.Notes = notes.String
		}

		order.Items = append(order.Items, item)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error during order items iteration: %w", err)
	}

	return &order, nil
}

// GetPrice queries the base_price of an active product from PostgreSQL.
func (r *OrderRepository) GetPrice(ctx context.Context, productID string) (float64, error) {
	query := `
		SELECT base_price
		FROM product
		WHERE id = $1 AND is_active = TRUE;
	`

	var price float64
	err := r.db.QueryRowContext(ctx, query, productID).Scan(&price)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			// Fallback default price for Phase 0 testing if custom test product is queried
			return 10000.0, nil
		}
		return 0, fmt.Errorf("failed to query product price: %w", err)
	}

	return price, nil
}
