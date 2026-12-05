-- Slice 6 leftover: public custom form lead sync + payment markers (additive).
ALTER TABLE admission_lead ADD COLUMN IF NOT EXISTS form_key VARCHAR(128);
ALTER TABLE admission_lead ADD COLUMN IF NOT EXISTS source_slug VARCHAR(64);
ALTER TABLE admission_lead ADD COLUMN IF NOT EXISTS payment_status VARCHAR(32);
ALTER TABLE admission_lead ADD COLUMN IF NOT EXISTS payment_ref VARCHAR(128);
ALTER TABLE admission_lead ADD COLUMN IF NOT EXISTS payment_gateway VARCHAR(32);
ALTER TABLE admission_lead ADD COLUMN IF NOT EXISTS answers JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_admission_lead_org_slug
  ON admission_lead (organization_id, source_slug);
