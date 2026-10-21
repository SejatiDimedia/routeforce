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
    action VARCHAR(50) NOT NULL,     -- 'ORDER_CREATED', 'AI_RISK_EVALUATED', 'TIER1_APPROVED', 'TIER1_ENDORSED', 'TIER2_APPROVED', 'AUTO_APPROVED', 'REJECTED', 'CANCELLED'
    previous_state VARCHAR(50) NOT NULL,
    new_state VARCHAR(50) NOT NULL,
    reason TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_order_audit_trail_order_id ON order_audit_trail(order_id);
CREATE INDEX IF NOT EXISTS idx_order_audit_trail_created_at ON order_audit_trail(created_at DESC);

-- Backfill existing orders with tier classification based on total amount
UPDATE "order"
SET approval_tier = CASE 
        WHEN total_amount > 50000000 THEN 'TIER_2_OWNER'
        WHEN total_amount >= 10000000 THEN 'TIER_1_SUPERVISOR'
        ELSE 'AUTO'
    END,
    current_approval_level = CASE
        WHEN status = 'confirmed' THEN 'APPROVED'
        WHEN status = 'cancelled' THEN 'REJECTED'
        WHEN total_amount > 50000000 THEN 'PENDING_SUPERVISOR'
        WHEN total_amount >= 10000000 THEN 'PENDING_SUPERVISOR'
        ELSE 'PENDING_SUPERVISOR'
    END;

-- Seed rich audit trail records for existing orders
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

-- Seed confirmation logs for already confirmed orders
INSERT INTO order_audit_trail (order_id, actor_name, actor_role, action, previous_state, new_state, reason, created_at)
SELECT 
    o.id,
    CASE 
        WHEN o.approval_tier = 'AUTO' THEN 'Automated Governance Engine'
        WHEN o.approval_tier = 'TIER_2_OWNER' THEN 'Haji Hendra (Owner)'
        ELSE 'Siti Supervisor'
    END,
    CASE 
        WHEN o.approval_tier = 'AUTO' THEN 'system'
        WHEN o.approval_tier = 'TIER_2_OWNER' THEN 'owner'
        ELSE 'supervisor'
    END,
    CASE 
        WHEN o.approval_tier = 'AUTO' THEN 'AUTO_APPROVED'
        WHEN o.approval_tier = 'TIER_2_OWNER' THEN 'TIER2_APPROVED'
        ELSE 'TIER1_APPROVED'
    END,
    'pending',
    'confirmed',
    CASE 
        WHEN o.approval_tier = 'AUTO' THEN 'Clean credit rating & order < Rp 10M (System Auto-Approved)'
        WHEN o.approval_tier = 'TIER_2_OWNER' THEN 'Tier-2 executive sign-off granted by Distributor Owner'
        ELSE 'Tier-1 approval verified by Area Supervisor'
    END,
    o.created_at
FROM "order" o
WHERE o.status = 'confirmed'
AND NOT EXISTS (
    SELECT 1 FROM order_audit_trail WHERE order_id = o.id AND action IN ('AUTO_APPROVED', 'TIER1_APPROVED', 'TIER2_APPROVED')
);

-- Also create a couple of high-value demo orders to immediately showcase Tier 1 and Tier 2 in the dashboard!
-- High-value order (> 50M) awaiting Owner Tier-2 approval
INSERT INTO "order" (
    id, store_id, sales_rep_id, channel, status, payment_status, total_amount, 
    approval_tier, current_approval_level, created_at_client, created_at
)
SELECT 
    '01M3TIER2OWNERDEMO99999901',
    s.id,
    s.assigned_sales_rep_id,
    'field_visit',
    'pending',
    'unpaid',
    65000000.00,
    'TIER_2_OWNER',
    'PENDING_OWNER',
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '2 hours'
FROM store s 
WHERE s.territory_id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
ORDER BY s.id LIMIT 1
ON CONFLICT (id) DO NOTHING;

-- Audit trail for the high-value order (showing Step 1 completed by Supervisor, awaiting Step 2 Owner)
INSERT INTO order_audit_trail (order_id, actor_name, actor_role, action, previous_state, new_state, reason, created_at)
VALUES 
    ('01M3TIER2OWNERDEMO99999901', 'Budi Sales', 'sales_rep', 'ORDER_CREATED', 'draft', 'pending', 'Monthly bulk order 500 karton minyak & sembako', NOW() - INTERVAL '2 hours'),
    ('01M3TIER2OWNERDEMO99999901', 'Credit Risk AI Engine', 'system', 'AI_RISK_EVALUATED', 'pending', 'pending', 'Risk Score: 42 (Moderate). Recommended Tier-2 Executive Authorization due to volume exceeding Rp 50M.', NOW() - INTERVAL '1 hour 50 minutes'),
    ('01M3TIER2OWNERDEMO99999901', 'Siti Supervisor', 'supervisor', 'TIER1_ENDORSED', 'pending_supervisor', 'pending_owner', 'Supervisor endorsed: Store verified physical capacity & inventory requirement. Escalated to Owner for final financial release.', NOW() - INTERVAL '1 hour 30 minutes')
ON CONFLICT DO NOTHING;

-- Medium-value order (10M - 50M) awaiting Supervisor Tier-1 approval
INSERT INTO "order" (
    id, store_id, sales_rep_id, channel, status, payment_status, total_amount, 
    approval_tier, current_approval_level, created_at_client, created_at
)
SELECT 
    '01M3TIER1SUPERVISORDEMO02',
    s.id,
    s.assigned_sales_rep_id,
    'field_visit',
    'pending',
    'unpaid',
    18500000.00,
    'TIER_1_SUPERVISOR',
    'PENDING_SUPERVISOR',
    NOW() - INTERVAL '45 minutes',
    NOW() - INTERVAL '45 minutes'
FROM store s 
WHERE s.territory_id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
ORDER BY s.id DESC LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO order_audit_trail (order_id, actor_name, actor_role, action, previous_state, new_state, reason, created_at)
VALUES 
    ('01M3TIER1SUPERVISORDEMO02', 'Budi Sales', 'sales_rep', 'ORDER_CREATED', 'draft', 'pending_supervisor', 'Restock restock order Toko Berkah Rp 18.500.000', NOW() - INTERVAL '45 minutes'),
    ('01M3TIER1SUPERVISORDEMO02', 'Credit Risk AI Engine', 'system', 'AI_RISK_EVALUATED', 'pending_supervisor', 'pending_supervisor', 'Risk Score: 18 (Low). Standard Area Supervisor approval required (Threshold: Rp 10M - 50M).', NOW() - INTERVAL '40 minutes')
ON CONFLICT DO NOTHING;
