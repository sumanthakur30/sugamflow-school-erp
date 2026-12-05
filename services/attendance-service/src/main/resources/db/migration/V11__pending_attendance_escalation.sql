-- Slice 6: pending attendance escalation outbox (staff notify after cutoff).
CREATE TABLE IF NOT EXISTS attendance_pending_escalation (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64),
  academic_session_id VARCHAR(64),
  section_id UUID NOT NULL,
  section_label VARCHAR(191),
  attendance_date DATE NOT NULL,
  status VARCHAR(32) NOT NULL,
  escalated_at TIMESTAMPTZ,
  channel VARCHAR(20) NOT NULL DEFAULT 'IN_APP',
  recipient VARCHAR(191),
  subject VARCHAR(255),
  body TEXT,
  attempts INT NOT NULL DEFAULT 0,
  last_error VARCHAR(512),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_att_pending_escalation_day
  ON attendance_pending_escalation (organization_id, section_id, attendance_date);

CREATE INDEX IF NOT EXISTS ix_att_pending_escalation_retry
  ON attendance_pending_escalation (status, attempts, created_at);
