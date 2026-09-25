CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 8. Warehouse
CREATE TABLE IF NOT EXISTS warehouse (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    territory_id UUID NOT NULL REFERENCES territory(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Warehouse Stock
CREATE TABLE IF NOT EXISTS warehouse_stock (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    warehouse_id UUID NOT NULL REFERENCES warehouse(id) ON DELETE RESTRICT,
    product_id UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
    current_stock NUMERIC(15, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_warehouse_product UNIQUE(warehouse_id, product_id)
);

-- 10. Stock Reservation
DO $$ BEGIN
    CREATE TYPE stock_reservation_status AS ENUM ('reserved', 'confirmed', 'released', 'expired');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS stock_reservation (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    warehouse_stock_id UUID NOT NULL REFERENCES warehouse_stock(id) ON DELETE RESTRICT,
    order_id VARCHAR(64) NOT NULL,
    qty_reserved NUMERIC(15, 2) NOT NULL,
    status stock_reservation_status NOT NULL DEFAULT 'reserved',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_res_order_id ON stock_reservation(order_id);
CREATE INDEX IF NOT EXISTS idx_stock_res_status_expires ON stock_reservation(warehouse_stock_id, status, expires_at);

-- 11. Stock Mutation
DO $$ BEGIN
    CREATE TYPE stock_mutation_type AS ENUM ('in', 'out', 'adjustment');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS stock_mutation (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    warehouse_stock_id UUID NOT NULL REFERENCES warehouse_stock(id) ON DELETE RESTRICT,
    type stock_mutation_type NOT NULL,
    qty NUMERIC(15, 2) NOT NULL,
    reference_order_id VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_mut_stock_id ON stock_mutation(warehouse_stock_id);

-- Initial Seeding
-- 1. Warehouses
INSERT INTO warehouse (id, name, territory_id)
VALUES 
    ('e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a51', 'Gudang Utama Bandung Timur', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
    ('e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a52', 'Gudang Cabang Bandung Barat', 'a1eebc99-9c0b-4ef8-bb6d-6bb9bd380a12')
ON CONFLICT (id) DO NOTHING;

-- 2. Warehouse Stock
-- Minyak Goreng Sania 2L ('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44')
-- Beras Ramos Premium 5kg ('d1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45')
-- Gula Pasir Gulaku 1kg ('d2eebc99-9c0b-4ef8-bb6d-6bb9bd380a46')
INSERT INTO warehouse_stock (id, warehouse_id, product_id, current_stock)
VALUES
    ('f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a61', 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a51', 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44', 100),
    ('f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a62', 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a51', 'd1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45', 80),
    ('f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a63', 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a51', 'd2eebc99-9c0b-4ef8-bb6d-6bb9bd380a46', 200),
    ('f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a64', 'e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a52', 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44', 50),
    ('f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a65', 'e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a52', 'd1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45', 40),
    ('f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a52', 'd2eebc99-9c0b-4ef8-bb6d-6bb9bd380a46', 100)
ON CONFLICT (warehouse_id, product_id) DO NOTHING;

-- 3. Initial Stock Mutations (Type 'in' for audit trail of opening balance)
INSERT INTO stock_mutation (id, warehouse_stock_id, type, qty, reference_order_id)
VALUES
    (uuid_generate_v4(), 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a61', 'in', 100, NULL),
    (uuid_generate_v4(), 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a62', 'in', 80, NULL),
    (uuid_generate_v4(), 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a63', 'in', 200, NULL),
    (uuid_generate_v4(), 'f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a64', 'in', 50, NULL),
    (uuid_generate_v4(), 'f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a65', 'in', 40, NULL),
    (uuid_generate_v4(), 'f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'in', 100, NULL)
ON CONFLICT DO NOTHING;
