-- CM-3: Configurable certificate numbering series (PREFIX-SESSION-SEQ).
-- Allocation state for session-scoped counters lives in the companion counter table.

CREATE TABLE IF NOT EXISTS certificate_number_series (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  series_key VARCHAR(64) NOT NULL,
  prefix VARCHAR(32) NOT NULL,
  include_session BOOLEAN NOT NULL DEFAULT TRUE,
  pad_width INT NOT NULL DEFAULT 4,
  next_seq BIGINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, series_key)
);

CREATE INDEX IF NOT EXISTS ix_certificate_number_series_org
  ON certificate_number_series (organization_id);

CREATE TABLE IF NOT EXISTS certificate_number_series_counter (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  series_key VARCHAR(64) NOT NULL,
  academic_session_id VARCHAR(64) NOT NULL,
  next_seq BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, series_key, academic_session_id)
);

CREATE INDEX IF NOT EXISTS ix_certificate_number_series_counter_org_key
  ON certificate_number_series_counter (organization_id, series_key);
