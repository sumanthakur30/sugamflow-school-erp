-- Slice 3: session-scoped auto-numbering rules + Samagra lookup support.
-- Preserves V18 search_text / aadhaar / penNumber / rollNo indexes.

CREATE TABLE IF NOT EXISTS sequence_rule (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    sequence_key          VARCHAR(64)  NOT NULL,
    prefix                VARCHAR(32)  NOT NULL DEFAULT '',
    separator             VARCHAR(8)   NOT NULL DEFAULT '-',
    year_digits           INT          NOT NULL DEFAULT 4,
    include_branch        BOOLEAN      NOT NULL DEFAULT TRUE,
    zero_pad_width        INT          NOT NULL DEFAULT 4,
    reset_each_session    BOOLEAN      NOT NULL DEFAULT TRUE,
    enabled               BOOLEAN      NOT NULL DEFAULT TRUE,
    sample_preview        VARCHAR(128),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE NULLS NOT DISTINCT (organization_id, branch_id, academic_session_id, sequence_key)
);

CREATE INDEX IF NOT EXISTS idx_sequence_rule_org_key
    ON sequence_rule (organization_id, sequence_key);

CREATE TABLE IF NOT EXISTS sequence_counter (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    sequence_key          VARCHAR(64)  NOT NULL,
    stem                  VARCHAR(128) NOT NULL,
    next_value            BIGINT       NOT NULL DEFAULT 1,
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE NULLS NOT DISTINCT (organization_id, branch_id, academic_session_id, sequence_key, stem)
);

CREATE INDEX IF NOT EXISTS idx_student_record_samagra
    ON student_record ((answers->>'samagraId'))
    WHERE deleted_at IS NULL AND answers->>'samagraId' IS NOT NULL;

ALTER TABLE student_record
    ADD COLUMN IF NOT EXISTS program_id UUID;

ALTER TABLE student_record
    ADD COLUMN IF NOT EXISTS current_term_id UUID;

ALTER TABLE student_record
    ADD COLUMN IF NOT EXISTS batch_year INT;
