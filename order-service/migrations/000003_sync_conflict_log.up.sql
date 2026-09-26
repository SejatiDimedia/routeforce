-- Sync Conflict Log Table for Offline-First Batch Sync
CREATE TABLE IF NOT EXISTS sync_conflict_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    device_id VARCHAR(100) NOT NULL,
    conflict_type VARCHAR(50) NOT NULL,
    resolution VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_conflict_device ON sync_conflict_log(device_id, created_at);
