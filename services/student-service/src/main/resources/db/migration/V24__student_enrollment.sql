-- SPM-8: Academic history preserve — immutable enrollment snapshots (D8).
-- Written before promote/rollover mutates class/session. Never delete rows.
CREATE TABLE IF NOT EXISTS student_enrollment (
    id                   UUID PRIMARY KEY,
    organization_id      VARCHAR(64)  NOT NULL,
    branch_id            VARCHAR(64),
    student_id           UUID         NOT NULL,
    academic_session_id  VARCHAR(64),
    class_value          VARCHAR(128),
    section_value        VARCHAR(64),
    class_section        VARCHAR(192),
    student_status       VARCHAR(32),
    trigger_event        VARCHAR(32)  NOT NULL,
    from_session         VARCHAR(64),
    to_session           VARCHAR(64),
    from_class           VARCHAR(128),
    to_class             VARCHAR(128),
    lifecycle_event_id   UUID,
    migration_run_id     UUID,
    actor_user_id        VARCHAR(128),
    reason               VARCHAR(512),
    payload              JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_enrollment_org_student_created
    ON student_enrollment (organization_id, student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_student_enrollment_org_session
    ON student_enrollment (organization_id, academic_session_id);

CREATE INDEX IF NOT EXISTS idx_student_enrollment_lifecycle_event
    ON student_enrollment (organization_id, lifecycle_event_id)
    WHERE lifecycle_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_student_enrollment_migration_run
    ON student_enrollment (organization_id, migration_run_id)
    WHERE migration_run_id IS NOT NULL;
