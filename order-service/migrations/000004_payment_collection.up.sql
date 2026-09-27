-- Payment Collection Table for Phase 8
DO $$ BEGIN
    CREATE TYPE payment_method AS ENUM ('cash', 'transfer', 'qris');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE payment_collection_status AS ENUM ('pending', 'verified', 'failed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS payment_collection (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id VARCHAR(26) NOT NULL REFERENCES "order"(id) ON DELETE RESTRICT,
    collected_by UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
    amount NUMERIC(15, 2) NOT NULL,
    method payment_method NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    status payment_collection_status NOT NULL DEFAULT 'verified',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_collection_order_id ON payment_collection(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_collection_idempotency_key ON payment_collection(idempotency_key);
