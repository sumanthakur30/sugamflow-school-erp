-- Slice 6: batch demand bills (PDF + WhatsApp) and fee follow-up queue.
CREATE TABLE IF NOT EXISTS fee_demand_bill_batch (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64),
  academic_session_id VARCHAR(64),
  period_key VARCHAR(128) NOT NULL,
  structure_key VARCHAR(128),
  class_section VARCHAR(128),
  status VARCHAR(32) NOT NULL,
  total_bills INT NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  generated_pdf BOOLEAN NOT NULL DEFAULT FALSE,
  dispatched_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key VARCHAR(128),
  created_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_fee_demand_batch_idempotency
  ON fee_demand_bill_batch (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_fee_demand_batch_org_created
  ON fee_demand_bill_batch (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fee_demand_bill (
  id UUID PRIMARY KEY,
  batch_id UUID NOT NULL REFERENCES fee_demand_bill_batch(id),
  organization_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64),
  academic_session_id VARCHAR(64),
  student_ref VARCHAR(128) NOT NULL,
  admission_no VARCHAR(64),
  student_name VARCHAR(191),
  class_section VARCHAR(128),
  period_key VARCHAR(128) NOT NULL,
  structure_key VARCHAR(128),
  finance_txn_id UUID,
  collection_id UUID,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  status VARCHAR(32) NOT NULL,
  pdf_status VARCHAR(32) NOT NULL DEFAULT 'NONE',
  whatsapp_status VARCHAR(32) NOT NULL DEFAULT 'NONE',
  guardian_mobile VARCHAR(32),
  pdf_document JSONB,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_fee_demand_bill_batch
  ON fee_demand_bill (batch_id);

CREATE INDEX IF NOT EXISTS ix_fee_demand_bill_student
  ON fee_demand_bill (organization_id, student_ref, period_key);

CREATE TABLE IF NOT EXISTS fee_followup_task (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64),
  academic_session_id VARCHAR(64),
  student_ref VARCHAR(128) NOT NULL,
  admission_no VARCHAR(64),
  student_name VARCHAR(191),
  class_section VARCHAR(128),
  period_key VARCHAR(128),
  amount NUMERIC(12,2),
  channel VARCHAR(20) NOT NULL DEFAULT 'WHATSAPP',
  status VARCHAR(32) NOT NULL,
  due_at TIMESTAMPTZ,
  snooze_until TIMESTAMPTZ,
  assigned_to VARCHAR(128),
  last_contacted_at TIMESTAMPTZ,
  notes TEXT,
  source_collection_id UUID,
  source_demand_bill_id UUID,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_fee_followup_queue
  ON fee_followup_task (organization_id, status, due_at);

CREATE INDEX IF NOT EXISTS ix_fee_followup_student
  ON fee_followup_task (organization_id, student_ref, created_at DESC);
