-- Phase 2: Dynamic Form Layout Configuration — registry + school overrides.
-- Settings UI / full inheritance deferred to later phases.

CREATE TABLE form_layout_registry (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    form_key             VARCHAR(128) NOT NULL,
    module_key           VARCHAR(64)  NOT NULL,
    route_path           VARCHAR(256),
    title                VARCHAR(128) NOT NULL,
    feature_flag         VARCHAR(64),
    default_layout_mode  VARCHAR(16)  NOT NULL DEFAULT 'TABS',
    source               VARCHAR(32)  NOT NULL DEFAULT 'DYNAMIC_FORM',
    definition_form_key  VARCHAR(128),
    payload              JSONB        NOT NULL DEFAULT '{}'::jsonb,
    active               BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (form_key)
);

CREATE TABLE form_tab_registry (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    form_key           VARCHAR(128) NOT NULL,
    tab_key            VARCHAR(128) NOT NULL,
    label_default      VARCHAR(128) NOT NULL,
    hint_default       VARCHAR(256),
    default_sequence   INT          NOT NULL DEFAULT 0,
    section_ids        JSONB        NOT NULL DEFAULT '[]'::jsonb,
    mandatory          BOOLEAN      NOT NULL DEFAULT FALSE,
    default_visible    BOOLEAN      NOT NULL DEFAULT TRUE,
    payload            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    UNIQUE (form_key, tab_key)
);

CREATE INDEX idx_form_tab_registry_form
    ON form_tab_registry (form_key, default_sequence);

CREATE TABLE form_layout_config (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id    VARCHAR(64)  NOT NULL,
    branch_id          VARCHAR(64),
    role_code          VARCHAR(64),
    user_id            VARCHAR(128),
    form_key           VARCHAR(128) NOT NULL,
    scope_kind         VARCHAR(16)  NOT NULL,
    layout_mode        VARCHAR(16),
    tabs               JSONB        NOT NULL DEFAULT '[]'::jsonb,
    locked             BOOLEAN      NOT NULL DEFAULT FALSE,
    payload            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE NULLS NOT DISTINCT (
        organization_id, branch_id, role_code, user_id, form_key, scope_kind
    )
);

CREATE INDEX idx_form_layout_config_lookup
    ON form_layout_config (organization_id, form_key, scope_kind);

-- Seed: Student Admission (Add Student) — students.admit
INSERT INTO form_layout_registry (
    form_key, module_key, route_path, title, feature_flag,
    default_layout_mode, source, definition_form_key, payload
) VALUES (
    'students.admit',
    'student',
    '/admin/students',
    'Student Admission',
    'FEATURE_STUDENT_MASTER',
    'TABS',
    'HOST_FORM',
    'student_admit',
    '{"hostChrome":["documents","fees","transport"]}'::jsonb
);

INSERT INTO form_tab_registry (
    form_key, tab_key, label_default, hint_default, default_sequence,
    section_ids, mandatory, default_visible, payload
) VALUES
(
    'students.admit',
    'student',
    'Student',
    'Personal and class details',
    1,
    '["personal","custom","academic"]'::jsonb,
    TRUE,
    TRUE,
    '{}'::jsonb
),
(
    'students.admit',
    'family_address',
    'Family & address',
    'Parents, guardian and address',
    2,
    '["family","address"]'::jsonb,
    TRUE,
    TRUE,
    '{}'::jsonb
),
(
    'students.admit',
    'documents_fees',
    'Documents & fees',
    'Extras, documents, fees and transport',
    3,
    '["additional","fees"]'::jsonb,
    TRUE,
    TRUE,
    '{"hostChrome":["documents","fees","transport"]}'::jsonb
);
