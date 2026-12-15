package domain

import (
	"context"
	"time"
)

type InvoiceStatus string

const (
	InvoiceStatusGenerating InvoiceStatus = "generating"
	InvoiceStatusReady      InvoiceStatus = "ready"
	InvoiceStatusFailed     InvoiceStatus = "failed"
)

// OrderInvoice merepresentasikan data arsip faktur dan surat jalan resmi untuk pesanan yang disetujui.
type OrderInvoice struct {
	ID            string        `json:"id"`
	OrderID       string        `json:"order_id"`
	InvoiceNumber string        `json:"invoice_number"`
	FilePath      string        `json:"file_path"`
	FileSizeBytes int64         `json:"file_size_bytes"`
	Status        InvoiceStatus `json:"status"`
	GeneratedAt   *time.Time    `json:"generated_at,omitempty"`
	CreatedAt     time.Time     `json:"created_at"`
}

// InvoiceRepository adalah outbound port untuk persistensi invoice di database.
type InvoiceRepository interface {
	// WithGenerationLock serializes invoice generation for the same order across workers.
	WithGenerationLock(ctx context.Context, orderID string, generate func() error) error
	Create(ctx context.Context, invoice *OrderInvoice) error
	FindByOrderID(ctx context.Context, orderID string) (*OrderInvoice, error)
	FindByInvoiceNumber(ctx context.Context, invoiceNumber string) (*OrderInvoice, error)
	UpdateReady(ctx context.Context, orderID string, filePath string, fileSizeBytes int64, generatedAt time.Time) error
	UpdateGenerating(ctx context.Context, orderID string) error
	UpdateFailed(ctx context.Context, orderID string) error
}
