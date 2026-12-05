-- Slice 3: session-scoped module_settings with non-destructive disable_mode.
-- Existing rows keep academic_session_id NULL and continue as org/branch defaults.

ALTER TABLE module_settings
    ADD COLUMN IF NOT EXISTS disable_mode VARCHAR(32) NOT NULL DEFAULT 'HIDE_NAV_READ_HISTORY';

ALTER TABLE module_settings
    ADD COLUMN IF NOT EXISTS schema_version INT NOT NULL DEFAULT 1;

-- Replace (org, branch, module_key) uniqueness with session-aware uniqueness.
ALTER TABLE module_settings DROP CONSTRAINT IF EXISTS module_settings_organization_id_branch_id_module_key_key;
ALTER TABLE module_settings DROP CONSTRAINT IF EXISTS module_settings_organization_id_branch_id_module_key_key1;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'module_settings'::regclass
          AND contype = 'u'
          AND pg_get_constraintdef(oid) LIKE '%organization_id%branch_id%module_key%'
          AND pg_get_constraintdef(oid) NOT LIKE '%academic_session_id%'
    ) THEN
        EXECUTE (
            SELECT 'ALTER TABLE module_settings DROP CONSTRAINT ' || quote_ident(conname)
            FROM pg_constraint
            WHERE conrelid = 'module_settings'::regclass
              AND contype = 'u'
              AND pg_get_constraintdef(oid) LIKE '%organization_id%branch_id%module_key%'
              AND pg_get_constraintdef(oid) NOT LIKE '%academic_session_id%'
            LIMIT 1
        );
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_module_settings_org_branch_session_key
    ON module_settings (organization_id, branch_id, academic_session_id, module_key)
    NULLS NOT DISTINCT;

CREATE INDEX IF NOT EXISTS idx_module_settings_lookup
    ON module_settings (organization_id, module_key, branch_id, academic_session_id);

CREATE TABLE IF NOT EXISTS institution_profile (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id    VARCHAR(64)  NOT NULL,
    branch_id          VARCHAR(64),
    institution_mode   VARCHAR(32)  NOT NULL DEFAULT 'SCHOOL_K12',
    grading_mode       VARCHAR(32)  NOT NULL DEFAULT 'PERCENTAGE_BANDS',
    term_model         VARCHAR(32)  NOT NULL DEFAULT 'TWO_TERM',
    payload            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE NULLS NOT DISTINCT (organization_id, branch_id)
);
