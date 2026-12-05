-- CM-1: org-scoped certificate type metadata over report_template layouts (no layout fork).
CREATE TABLE IF NOT EXISTS certificate_type (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  type_key VARCHAR(128) NOT NULL,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  template_key VARCHAR(128) NOT NULL,
  thumbnail_base64 TEXT,
  numbering_series_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_certificate_type_org_key
  ON certificate_type (organization_id, type_key);

CREATE INDEX IF NOT EXISTS ix_certificate_type_org_status
  ON certificate_type (organization_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS ix_certificate_type_org_title
  ON certificate_type (organization_id, title);
