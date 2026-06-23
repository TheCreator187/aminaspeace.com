ALTER TABLE businesses ADD COLUMN IF NOT EXISTS crm_status VARCHAR(32) DEFAULT 'new';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS crm_notes TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(128);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS next_follow_up TIMESTAMPTZ;
ALTER TABLE search_jobs ADD COLUMN IF NOT EXISTS sources_summary TEXT;
UPDATE businesses SET crm_status = 'new' WHERE crm_status IS NULL;
CREATE INDEX IF NOT EXISTS idx_businesses_crm_status ON businesses(crm_status);
CREATE INDEX IF NOT EXISTS idx_businesses_source ON businesses(source);
