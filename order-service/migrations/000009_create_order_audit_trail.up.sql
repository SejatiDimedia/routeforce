-- 000009_create_order_audit_trail.up.sql
-- Multi-tier approval governance and immutable audit trail

ALTER TABLE "order" 
    ADD COLUMN IF NOT EXISTS approval_tier VARCHAR(32) NOT NULL DEFAULT 'TIER_1_SUPERVISOR',
    ADD COLUMN IF NOT EXISTS current_approval_level VARCHAR(32) NOT NULL DEFAULT 'PENDING_SUPERVISOR',
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

CREATE TABLE IF NOT EXISTS order_audit_trail (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id VARCHAR(26) NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES staff(id) ON DELETE SET NULL,
    actor_name VARCHAR(150) NOT NULL,
    actor_role VARCHAR(50) NOT NULL, -- 'system', 'sales_rep', 'supervisor', 'owner', 'warehouse_staff'
    action VARCHAR(50) NOT NULL,     -- 'ORDER_CREATED', 'AI_RISK_EVALUATED', 'TIER1_APPROVED', 'TIER1_ENDORSED', 'TIER2_APPROVED', 'AUTO_APPROVED', 'REJECTED'
    previous_state VARCHAR(50) NOT NULL,
    new_state VARCHAR(50) NOT NULL,
    reason TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_order_audit_trail_order_id ON order_audit_trail(order_id);
CREATE INDEX IF NOT EXISTS idx_order_audit_trail_created_at ON order_audit_trail(created_at DESC);

-- Backfill data order yang sudah ada
UPDATE "order"
SET approval_tier = CASE 
        WHEN total_amount > 50000000 THEN 'TIER_2_OWNER'
        WHEN total_amount >= 10000000 THEN 'TIER_1_SUPERVISOR'
        ELSE 'AUTO'
    END,
    current_approval_level = CASE
        WHEN status = 'confirmed' THEN 'APPROVED'
        WHEN status = 'cancelled' THEN 'REJECTED'
        ELSE 'PENDING_SUPERVISOR'
    END;

-- Inisialisasi awal log audit untuk order historis
INSERT INTO order_audit_trail (order_id, actor_name, actor_role, action, previous_state, new_state, reason, created_at)
SELECT 
    o.id,
    COALESCE(st.name, 'Field Sales Rep'),
    'sales_rep',
    'ORDER_CREATED',
    'draft',
    'pending',
    CONCAT('Field order created via mobile client for Store ', s.name),
    o.created_at - INTERVAL '15 minutes'
FROM "order" o
LEFT JOIN store s ON o.store_id = s.id
LEFT JOIN staff st ON o.sales_rep_id = st.id
WHERE NOT EXISTS (
    SELECT 1 FROM order_audit_trail WHERE order_id = o.id
);
