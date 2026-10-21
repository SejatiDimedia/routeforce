-- 000009_create_order_audit_trail.down.sql
DROP TABLE IF EXISTS order_audit_trail;
ALTER TABLE "order" 
    DROP COLUMN IF EXISTS approval_tier,
    DROP COLUMN IF EXISTS current_approval_level,
    DROP COLUMN IF EXISTS rejection_reason;
