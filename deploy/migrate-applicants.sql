-- Run on leads_crm: docker compose exec -T db psql -U leads -d leads_crm -f - < deploy/migrate-applicants.sql
ALTER TABLE personal_loan_inquiries
  ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(128);

CREATE TABLE IF NOT EXISTS business_loan_inquiries (
  id SERIAL PRIMARY KEY,
  business_name VARCHAR(512) NOT NULL,
  contact_name VARCHAR(256) NOT NULL,
  email VARCHAR(320) NOT NULL,
  phone VARCHAR(64),
  city VARCHAR(128),
  state VARCHAR(64),
  industry VARCHAR(128),
  loan_purpose VARCHAR(256),
  amount_requested INTEGER,
  annual_revenue VARCHAR(64),
  time_in_business VARCHAR(64),
  product_interest VARCHAR(64),
  consent_privacy BOOLEAN NOT NULL DEFAULT FALSE,
  consent_marketing BOOLEAN NOT NULL DEFAULT FALSE,
  tcpa_consent BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'new',
  assigned_to VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_business_loan_inquiries_email ON business_loan_inquiries(email);
CREATE INDEX IF NOT EXISTS idx_business_loan_inquiries_status ON business_loan_inquiries(status);
