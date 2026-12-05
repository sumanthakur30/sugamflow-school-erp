-- SPM-7: Batch migration history register (additive header for lifecycle_event groups).
CREATE TABLE IF NOT EXISTS migration_run (
    id                   UUID PRIMARY KEY,
    organization_id      VARCHAR(64)  NOT NULL,
    branch_id            VARCHAR(64),
    run_type             VARCHAR(32)  NOT NULL,
    from_session         VARCHAR(64),
    to_session           VARCHAR(64),
    from_classes         VARCHAR(512),
    from_sections        VARCHAR(512),
    to_classes           VARCHAR(512),
    to_sections          VARCHAR(512),
    total_students       INT          NOT NULL DEFAULT 0,
    actor_user_id        VARCHAR(128),
    actor_role           VARCHAR(64),
    actor_label          VARCHAR(256),
    reason               VARCHAR(512),
    status               VARCHAR(32)  NOT NULL DEFAULT 'COMPLETED',
    payload              JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_migration_run_org_created
    ON migration_run (organization_id, created_at DESC);

ALTER TABLE lifecycle_event
    ADD COLUMN IF NOT EXISTS migration_run_id UUID;

CREATE INDEX IF NOT EXISTS idx_lifecycle_event_migration_run
    ON lifecycle_event (organization_id, migration_run_id)
    WHERE migration_run_id IS NOT NULL;
