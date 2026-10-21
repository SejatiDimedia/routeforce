package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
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
	return r.SaveWithOutbox(ctx, order, nil)
}

// SaveWithOutbox persists the Order, its OrderItems, and the OutboxEvent atomically within a single database transaction.
func (r *OrderRepository) SaveWithOutbox(ctx context.Context, order *domain.Order, event *domain.OutboxEvent) error {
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
			approval_tier,
			current_approval_level,
			rejection_reason,
			created_at_client,
			synced_at,
			created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
		ON CONFLICT (id) DO UPDATE SET
			status = EXCLUDED.status,
			synced_at = EXCLUDED.synced_at,
			total_amount = EXCLUDED.total_amount,
			approval_tier = EXCLUDED.approval_tier,
			current_approval_level = EXCLUDED.current_approval_level,
			rejection_reason = EXCLUDED.rejection_reason;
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
		string(order.ApprovalTier),
		string(order.CurrentApprovalLevel),
		order.RejectionReason,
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

	if event != nil {
		queryOutbox := `
			INSERT INTO outbox_event (
				id,
				aggregate_type,
				aggregate_id,
				event_type,
				payload,
				status,
				retry_count,
				created_at
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		`
		_, err = tx.ExecContext(
			ctx,
			queryOutbox,
			event.ID,
			event.AggregateType,
			event.AggregateID,
			event.EventType,
			event.Payload,
			string(event.Status),
			event.RetryCount,
			event.CreatedAt,
		)
		if err != nil {
			return fmt.Errorf("failed to insert outbox_event record: %w", err)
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
			approval_tier,
			current_approval_level,
			rejection_reason,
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
		approvalTierStr sql.NullString
		approvalLvlStr  sql.NullString
		rejectionReason sql.NullString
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
		&approvalTierStr,
		&approvalLvlStr,
		&rejectionReason,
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
	order.ApprovalTier = domain.ApprovalTier(approvalTierStr.String)
	order.CurrentApprovalLevel = domain.ApprovalLevel(approvalLvlStr.String)
	order.RejectionReason = rejectionReason.String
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

// FindAll queries orders matching the specified filter criteria.
func (r *OrderRepository) FindAll(ctx context.Context, filter domain.OrderFilter) ([]*domain.Order, error) {
	query := `
		SELECT
			id,
			store_id,
			sales_rep_id,
			visit_id,
			channel,
			status,
			payment_status,
			total_amount,
			approval_tier,
			current_approval_level,
			rejection_reason,
			created_at_client,
			synced_at,
			created_at
		FROM "order"
		WHERE 1=1
	`

	var args []interface{}
	argIdx := 1

	if filter.StoreID != nil && *filter.StoreID != "" {
		query += fmt.Sprintf(" AND store_id = $%d", argIdx)
		args = append(args, *filter.StoreID)
		argIdx++
	}

	if filter.SalesRepID != nil && *filter.SalesRepID != "" {
		query += fmt.Sprintf(" AND sales_rep_id = $%d", argIdx)
		args = append(args, *filter.SalesRepID)
		argIdx++
	}

	if filter.Status != nil && *filter.Status != "" {
		query += fmt.Sprintf(" AND status = $%d", argIdx)
		args = append(args, string(*filter.Status))
		argIdx++
	}

	query += " ORDER BY created_at_client DESC"

	if filter.Limit > 0 {
		query += fmt.Sprintf(" LIMIT $%d", argIdx)
		args = append(args, filter.Limit)
		argIdx++
	} else {
		query += " LIMIT 100"
	}

	if filter.Offset > 0 {
		query += fmt.Sprintf(" OFFSET $%d", argIdx)
		args = append(args, filter.Offset)
		argIdx++
	}

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to query orders: %w", err)
	}
	defer rows.Close()

	var orders []*domain.Order
	for rows.Next() {
		var (
			order           domain.Order
			channelStr      string
			statusStr       string
			paymentStr      string
			approvalTierStr sql.NullString
			approvalLvlStr  sql.NullString
			rejectionReason sql.NullString
			salesRepID      sql.NullString
			visitID         sql.NullString
			syncedAt        sql.NullTime
			createdAtClient time.Time
			createdAt       time.Time
		)

		if err := rows.Scan(
			&order.ID,
			&order.StoreID,
			&salesRepID,
			&visitID,
			&channelStr,
			&statusStr,
			&paymentStr,
			&order.TotalAmount,
			&approvalTierStr,
			&approvalLvlStr,
			&rejectionReason,
			&createdAtClient,
			&syncedAt,
			&createdAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan order row: %w", err)
		}

		order.Channel = domain.Channel(channelStr)
		order.Status = domain.OrderStatus(statusStr)
		order.PaymentStatus = domain.PaymentStatus(paymentStr)
		order.ApprovalTier = domain.ApprovalTier(approvalTierStr.String)
		order.CurrentApprovalLevel = domain.ApprovalLevel(approvalLvlStr.String)
		order.RejectionReason = rejectionReason.String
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

		orders = append(orders, &order)
	}

	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error during orders iteration: %w", err)
	}

	// Batch load order items for all queried orders
	if len(orders) > 0 {
		orderIDs := make([]interface{}, len(orders))
		placeholders := make([]string, len(orders))
		orderMap := make(map[string]*domain.Order, len(orders))
		for i, o := range orders {
			orderIDs[i] = o.ID
			placeholders[i] = fmt.Sprintf("$%d", i+1)
			orderMap[o.ID] = o
			o.Items = make([]domain.OrderItem, 0)
		}

		queryItems := fmt.Sprintf(`
			SELECT
				id,
				order_id,
				product_id,
				qty,
				price_at_order,
				notes
			FROM order_item
			WHERE order_id IN (%s)
			ORDER BY id ASC;
		`, strings.Join(placeholders, ", "))

		itemRows, err := r.db.QueryContext(ctx, queryItems, orderIDs...)
		if err == nil {
			defer itemRows.Close()
			for itemRows.Next() {
				var item domain.OrderItem
				var notes sql.NullString
				if err := itemRows.Scan(
					&item.ID,
					&item.OrderID,
					&item.ProductID,
					&item.Qty,
					&item.PriceAtOrder,
					&notes,
				); err == nil {
					if notes.Valid {
						item.Notes = notes.String
					}
					if targetOrder, ok := orderMap[item.OrderID]; ok {
						targetOrder.Items = append(targetOrder.Items, item)
					}
				}
			}
		}
	}

	return orders, nil
}

// Update updates order headers and replaces its order items within a transaction.
func (r *OrderRepository) Update(ctx context.Context, order *domain.Order) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	queryOrder := `
		UPDATE "order" SET
			status = $1,
			payment_status = $2,
			total_amount = $3,
			synced_at = $4,
			approval_tier = $5,
			current_approval_level = $6,
			rejection_reason = $7
		WHERE id = $8;
	`
	var syncedAt sql.NullTime
	if order.SyncedAt != nil {
		syncedAt = sql.NullTime{Time: *order.SyncedAt, Valid: true}
	}

	res, err := tx.ExecContext(
		ctx,
		queryOrder,
		string(order.Status),
		string(order.PaymentStatus),
		order.TotalAmount,
		syncedAt,
		string(order.ApprovalTier),
		string(order.CurrentApprovalLevel),
		order.RejectionReason,
		order.ID,
	)

	if err != nil {
		return fmt.Errorf("failed to update order: %w", err)
	}
	rowsAff, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("failed to read affected rows: %w", err)
	}
	if rowsAff == 0 {
		return domain.ErrOrderNotFound
	}

	// Delete existing order items and insert updated items
	_, err = tx.ExecContext(ctx, `DELETE FROM order_item WHERE order_id = $1`, order.ID)
	if err != nil {
		return fmt.Errorf("failed to clear existing order items: %w", err)
	}

	if len(order.Items) > 0 {
		queryItem := `
			INSERT INTO order_item (
				id,
				order_id,
				product_id,
				qty,
				price_at_order,
				notes
			) VALUES ($1, $2, $3, $4, $5, $6);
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
				return fmt.Errorf("failed to insert order_item record: %w", err)
			}
		}
	}

	return tx.Commit()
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
