-- Additive: form_definition stays the live form every service reads today.
-- Versions are drafts/history; publishing an unscoped version copies it into form_definition.
CREATE TABLE form_definition_version (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id      VARCHAR(64)  NOT NULL,
    form_key             VARCHAR(128) NOT NULL,
    version              INT          NOT NULL,
    status               VARCHAR(16)  NOT NULL DEFAULT 'DRAFT',
    layout_mode          VARCHAR(16)  NOT NULL DEFAULT 'SINGLE',
    branch_id            VARCHAR(64),
    academic_session_id  VARCHAR(64),
    payload              JSONB        NOT NULL,
    change_note          VARCHAR(500),
    created_by           VARCHAR(128),
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    published_by         VARCHAR(128),
    published_at         TIMESTAMPTZ,
    CONSTRAINT uq_form_version UNIQUE (organization_id, form_key, version),
    CONSTRAINT ck_form_version_status CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    CONSTRAINT ck_form_version_layout CHECK (layout_mode IN ('SINGLE', 'TABS', 'WIZARD_STEPS'))
);
CREATE INDEX idx_form_version_lookup
    ON form_definition_version (organization_id, form_key, status);
