-- FP-3: Health & discipline (wellness) records for students (additive; no Shop impact).

CREATE TABLE IF NOT EXISTS student_wellness_record (
    id                   UUID PRIMARY KEY,
    organization_id      VARCHAR(64)  NOT NULL,
    branch_id            VARCHAR(64),
    academic_session_id  VARCHAR(64),
    student_id           UUID         NOT NULL,
    category             VARCHAR(32)  NOT NULL,
    record_type          VARCHAR(48)  NOT NULL,
    severity             VARCHAR(16),
    status               VARCHAR(32)  NOT NULL DEFAULT 'OPEN',
    title                VARCHAR(256) NOT NULL,
    notes                TEXT,
    occurred_at          TIMESTAMPTZ  NOT NULL,
    created_by           VARCHAR(128),
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_student_wellness_category CHECK (
        category IN ('HEALTH', 'DISCIPLINE')
    ),
    CONSTRAINT chk_student_wellness_severity CHECK (
        severity IS NULL OR severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
    ),
    CONSTRAINT chk_student_wellness_status CHECK (
        status IN ('OPEN', 'MONITORING', 'RESOLVED', 'CLOSED')
    )
);

CREATE INDEX IF NOT EXISTS idx_student_wellness_org_occurred
    ON student_wellness_record (organization_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_student_wellness_org_category_status
    ON student_wellness_record (organization_id, category, status);

CREATE INDEX IF NOT EXISTS idx_student_wellness_org_student
    ON student_wellness_record (organization_id, student_id, occurred_at DESC);
