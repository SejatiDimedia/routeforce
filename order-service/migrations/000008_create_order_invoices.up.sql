CREATE TABLE IF NOT EXISTS order_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id VARCHAR(26) NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
    invoice_number VARCHAR(64) NOT NULL UNIQUE,
    file_path VARCHAR(255) NOT NULL,
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'generating', -- 'generating', 'ready', 'failed'
    generated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_order_invoice_order_id UNIQUE(order_id)
);

CREATE INDEX IF NOT EXISTS idx_order_invoices_order_id ON order_invoices(order_id);
CREATE INDEX IF NOT EXISTS idx_order_invoices_invoice_number ON order_invoices(invoice_number);
