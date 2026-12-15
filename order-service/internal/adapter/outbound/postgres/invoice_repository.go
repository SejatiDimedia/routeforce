package postgres

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"time"

	"routeforce/order-service/internal/domain"
)

type InvoicePostgresRepository struct {
	db *sql.DB
}

func NewInvoicePostgresRepository(db *sql.DB) *InvoicePostgresRepository {
	return &InvoicePostgresRepository{db: db}
}

func (r *InvoicePostgresRepository) WithGenerationLock(ctx context.Context, orderID string, generate func() error) error {
	conn, err := r.db.Conn(ctx)
	if err != nil {
		return fmt.Errorf("acquire invoice lock connection: %w", err)
	}
	defer conn.Close()

	// The lock follows the PostgreSQL session so a disconnected worker leaves no stale claim.
	const lockKey = "hashtextextended('routeforce:invoice-generation:' || $1::text, 0)"
	discardConn := func() {
		_ = conn.Raw(func(any) error { return driver.ErrBadConn })
	}
	if _, err := conn.ExecContext(ctx, "SELECT pg_advisory_lock("+lockKey+")", orderID); err != nil {
		discardConn()
		return fmt.Errorf("lock invoice generation: %w", err)
	}
	defer func() {
		unlockCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		var unlocked bool
		if err := conn.QueryRowContext(unlockCtx, "SELECT pg_advisory_unlock("+lockKey+")", orderID).Scan(&unlocked); err != nil || !unlocked {
			discardConn()
		}
	}()

	return generate()
}

func (r *InvoicePostgresRepository) Create(ctx context.Context, invoice *domain.OrderInvoice) error {
	query := `
		INSERT INTO order_invoices (
			id,
			order_id,
			invoice_number,
			file_path,
			file_size_bytes,
			status,
			generated_at,
			created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (order_id) DO UPDATE SET
			invoice_number = EXCLUDED.invoice_number,
			status = EXCLUDED.status;
	`
	_, err := r.db.ExecContext(
		ctx,
		query,
		invoice.ID,
		invoice.OrderID,
		invoice.InvoiceNumber,
		invoice.FilePath,
		invoice.FileSizeBytes,
		string(invoice.Status),
		invoice.GeneratedAt,
		invoice.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("failed to create order invoice: %w", err)
	}
	return nil
}

func (r *InvoicePostgresRepository) FindByOrderID(ctx context.Context, orderID string) (*domain.OrderInvoice, error) {
	query := `
		SELECT id, order_id, invoice_number, file_path, file_size_bytes, status, generated_at, created_at
		FROM order_invoices
		WHERE order_id = $1
	`
	row := r.db.QueryRowContext(ctx, query, orderID)

	var inv domain.OrderInvoice
	var status string
	var generatedAt sql.NullTime

	err := row.Scan(
		&inv.ID,
		&inv.OrderID,
		&inv.InvoiceNumber,
		&inv.FilePath,
		&inv.FileSizeBytes,
		&status,
		&generatedAt,
		&inv.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to query invoice by order_id: %w", err)
	}

	inv.Status = domain.InvoiceStatus(status)
	if generatedAt.Valid {
		inv.GeneratedAt = &generatedAt.Time
	}

	return &inv, nil
}

func (r *InvoicePostgresRepository) FindByInvoiceNumber(ctx context.Context, invoiceNumber string) (*domain.OrderInvoice, error) {
	query := `
		SELECT id, order_id, invoice_number, file_path, file_size_bytes, status, generated_at, created_at
		FROM order_invoices
		WHERE invoice_number = $1
	`
	row := r.db.QueryRowContext(ctx, query, invoiceNumber)

	var inv domain.OrderInvoice
	var status string
	var generatedAt sql.NullTime

	err := row.Scan(
		&inv.ID,
		&inv.OrderID,
		&inv.InvoiceNumber,
		&inv.FilePath,
		&inv.FileSizeBytes,
		&status,
		&generatedAt,
		&inv.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to query invoice by invoice_number: %w", err)
	}

	inv.Status = domain.InvoiceStatus(status)
	if generatedAt.Valid {
		inv.GeneratedAt = &generatedAt.Time
	}

	return &inv, nil
}

func (r *InvoicePostgresRepository) UpdateReady(ctx context.Context, orderID string, filePath string, fileSizeBytes int64, generatedAt time.Time) error {
	query := `
		UPDATE order_invoices
		SET status = $1, file_path = $2, file_size_bytes = $3, generated_at = $4
		WHERE order_id = $5
	`
	_, err := r.db.ExecContext(ctx, query, string(domain.InvoiceStatusReady), filePath, fileSizeBytes, generatedAt, orderID)
	if err != nil {
		return fmt.Errorf("failed to update invoice to ready: %w", err)
	}
	return nil
}

func (r *InvoicePostgresRepository) UpdateGenerating(ctx context.Context, orderID string) error {
	query := `
		UPDATE order_invoices
		SET status = $1
		WHERE order_id = $2
	`
	_, err := r.db.ExecContext(ctx, query, string(domain.InvoiceStatusGenerating), orderID)
	if err != nil {
		return fmt.Errorf("failed to update invoice to generating: %w", err)
	}
	return nil
}

func (r *InvoicePostgresRepository) UpdateFailed(ctx context.Context, orderID string) error {
	query := `
		UPDATE order_invoices
		SET status = $1
		WHERE order_id = $2
	`
	_, err := r.db.ExecContext(ctx, query, string(domain.InvoiceStatusFailed), orderID)
	if err != nil {
		return fmt.Errorf("failed to update invoice to failed: %w", err)
	}
	return nil
}
