CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Territory
CREATE TABLE IF NOT EXISTS territory (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Staff Role & Staff
DO $$ BEGIN
    CREATE TYPE staff_role AS ENUM ('sales_rep', 'warehouse_staff', 'supervisor', 'owner');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS staff (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    territory_id UUID REFERENCES territory(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role staff_role NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Store
CREATE TABLE IF NOT EXISTS store (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    territory_id UUID NOT NULL REFERENCES territory(id) ON DELETE RESTRICT,
    assigned_sales_rep_id UUID REFERENCES staff(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    address TEXT NOT NULL,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    credit_limit NUMERIC(15, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Visit
CREATE TABLE IF NOT EXISTS visit (
    id VARCHAR(26) PRIMARY KEY, -- ULID
    store_id UUID NOT NULL REFERENCES store(id) ON DELETE RESTRICT,
    sales_rep_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
    checkin_at_client TIMESTAMPTZ NOT NULL,
    checkin_lat DOUBLE PRECISION NOT NULL,
    checkin_lng DOUBLE PRECISION NOT NULL,
    checkout_at_client TIMESTAMPTZ,
    synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Product
CREATE TABLE IF NOT EXISTS product (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    base_price NUMERIC(15, 2) NOT NULL,
    category VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 6. Order Enums & Table
DO $$ BEGIN
    CREATE TYPE order_channel AS ENUM ('field_visit', 'self_order');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE order_status AS ENUM ('pending', 'confirmed', 'picking', 'shipped', 'delivered', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE payment_status AS ENUM ('unpaid', 'partial', 'paid');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "order" (
    id VARCHAR(26) PRIMARY KEY, -- ULID
    store_id UUID NOT NULL REFERENCES store(id) ON DELETE RESTRICT,
    sales_rep_id UUID REFERENCES staff(id) ON DELETE SET NULL,
    visit_id VARCHAR(26) REFERENCES visit(id) ON DELETE SET NULL,
    channel order_channel NOT NULL,
    status order_status NOT NULL DEFAULT 'pending',
    payment_status payment_status NOT NULL DEFAULT 'unpaid',
    total_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    created_at_client TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Order Item
CREATE TABLE IF NOT EXISTS order_item (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id VARCHAR(26) NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
    qty INT NOT NULL,
    price_at_order NUMERIC(15, 2) NOT NULL,
    notes TEXT
);

-- Seed initial records for testing
INSERT INTO territory (id, name)
VALUES ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Wilayah Bandung Timur')
ON CONFLICT (id) DO NOTHING;

INSERT INTO staff (id, territory_id, name, email, password_hash, role)
VALUES ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Budi Sales', 'budi@routeforce.local', 'hash123', 'sales_rep')
ON CONFLICT (id) DO NOTHING;

INSERT INTO store (id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit)
VALUES ('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'Toko Berkah Jaya', 'Jl. Sukajadi No. 12, Bandung', -6.8912, 107.5982, 50000000)
ON CONFLICT (id) DO NOTHING;

INSERT INTO product (id, sku, name, base_price, category, is_active)
VALUES ('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44', 'SKU-MGO-2L', 'Minyak Goreng Sania 2L', 38000, 'Sembako', TRUE)
ON CONFLICT (id) DO NOTHING;
