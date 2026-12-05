-- AM-6: link converted lead → admission application (additive).
ALTER TABLE admission_lead ADD COLUMN IF NOT EXISTS application_id UUID;

CREATE INDEX IF NOT EXISTS idx_admission_lead_org_application
  ON admission_lead (organization_id, application_id)
  WHERE application_id IS NOT NULL;
