CREATE TABLE custom_field_definition (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id  VARCHAR(64)  NOT NULL,
    entity_type      VARCHAR(32)  NOT NULL DEFAULT 'STUDENT',
    field_key        VARCHAR(64)  NOT NULL,
    field_type       VARCHAR(32)  NOT NULL,
    definition       JSONB        NOT NULL,
    status           VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
    sort_order       INT          NOT NULL DEFAULT 0,
    created_by       VARCHAR(128),
    updated_by       VARCHAR(128),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_custom_field UNIQUE (organization_id, entity_type, field_key),
    CONSTRAINT ck_custom_field_status CHECK (status IN ('ACTIVE', 'ARCHIVED'))
);
CREATE INDEX idx_custom_field_org_entity ON custom_field_definition (organization_id, entity_type, status);
