-- Phase 2: Dynamic List & Table Configuration — page/column registry + school overrides.
-- Saved views (list_saved_view) deferred to Phase 7.

CREATE TABLE list_page_registry (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    page_key           VARCHAR(128) NOT NULL,
    module_key         VARCHAR(64)  NOT NULL,
    route_path         VARCHAR(256) NOT NULL,
    title              VARCHAR(128) NOT NULL,
    feature_flag       VARCHAR(64),
    default_sort_by    VARCHAR(64),
    default_sort_dir   VARCHAR(8)   NOT NULL DEFAULT 'DESC',
    default_page_size  INT          NOT NULL DEFAULT 50,
    supports_export    BOOLEAN      NOT NULL DEFAULT FALSE,
    payload            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    active             BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (page_key)
);

CREATE TABLE list_column_registry (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    page_key           VARCHAR(128) NOT NULL,
    column_key         VARCHAR(128) NOT NULL,
    label_default      VARCHAR(128) NOT NULL,
    data_type          VARCHAR(32)  NOT NULL DEFAULT 'TEXT',
    sortable           BOOLEAN      NOT NULL DEFAULT FALSE,
    filterable         BOOLEAN      NOT NULL DEFAULT FALSE,
    sensitive          BOOLEAN      NOT NULL DEFAULT FALSE,
    source             VARCHAR(32)  NOT NULL,
    form_field_key     VARCHAR(128),
    default_visible    BOOLEAN      NOT NULL DEFAULT TRUE,
    default_sequence   INT          NOT NULL DEFAULT 0,
    mandatory          BOOLEAN      NOT NULL DEFAULT FALSE,
    payload            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    UNIQUE (page_key, column_key)
);

CREATE INDEX idx_list_column_registry_page
    ON list_column_registry (page_key, default_sequence);

CREATE TABLE list_view_config (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id    VARCHAR(64)  NOT NULL,
    branch_id          VARCHAR(64),
    role_code          VARCHAR(64),
    user_id            VARCHAR(128),
    page_key           VARCHAR(128) NOT NULL,
    scope_kind         VARCHAR(16)  NOT NULL,
    columns            JSONB        NOT NULL DEFAULT '[]'::jsonb,
    filters            JSONB,
    actions            JSONB,
    sort_by            VARCHAR(64),
    sort_dir           VARCHAR(8),
    page_size          INT,
    locked             BOOLEAN      NOT NULL DEFAULT FALSE,
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE NULLS NOT DISTINCT (
        organization_id, branch_id, role_code, user_id, page_key, scope_kind
    )
);

CREATE INDEX idx_list_view_config_lookup
    ON list_view_config (organization_id, page_key, scope_kind);

-- Seed: Admissions → Applications (page_key admission.applications)
INSERT INTO list_page_registry (
    page_key, module_key, route_path, title, feature_flag,
    default_sort_by, default_sort_dir, default_page_size, supports_export, payload
) VALUES (
    'admission.applications',
    'admission',
    '/admin/admission',
    'Applications',
    'FEATURE_ADMISSION',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true,"default":""}],"actions":[{"key":"open"},{"key":"edit"},{"key":"print"},{"key":"download"}]}'::jsonb
);

INSERT INTO list_column_registry (
    page_key, column_key, label_default, data_type, sortable, filterable, sensitive,
    source, form_field_key, default_visible, default_sequence, mandatory, payload
) VALUES
    ('admission.applications', 'admissionNo',   'Admission No.', 'TEXT',   FALSE, TRUE,  FALSE, 'FORM',   'admissionNo',    TRUE,  10, FALSE, '{}'::jsonb),
    ('admission.applications', 'rollNo',       'Roll No.',      'TEXT',   FALSE, TRUE,  FALSE, 'FORM',   'rollNo',        TRUE,  20, FALSE, '{}'::jsonb),
    ('admission.applications', 'fullName',     'Student Name',  'TEXT',   TRUE,  TRUE,  FALSE, 'FORM',   'fullName',      TRUE,  30, FALSE, '{}'::jsonb),
    ('admission.applications', 'fatherName',   'Father Name',   'TEXT',   FALSE, TRUE,  FALSE, 'FORM',   'fatherName',    TRUE,  40, FALSE, '{}'::jsonb),
    ('admission.applications', 'classApplied', 'Class',         'TEXT',   TRUE,  TRUE,  FALSE, 'FORM',   'classApplied',  TRUE,  50, FALSE, '{}'::jsonb),
    ('admission.applications', 'sectionLetter','Section',       'TEXT',   FALSE, TRUE,  FALSE, 'FORM',   'sectionLetter', TRUE,  60, FALSE, '{}'::jsonb),
    ('admission.applications', 'mobile',       'Mobile',        'TEXT',   FALSE, TRUE,  TRUE,  'FORM',   'mobile',        TRUE,  70, FALSE, '{}'::jsonb),
    ('admission.applications', 'status',       'Status',        'STATUS', TRUE,  TRUE,  FALSE, 'ENTITY', NULL,            TRUE,  80, TRUE,  '{"kind":"status"}'::jsonb),
    ('admission.applications', 'step',         'Step',          'TEXT',   FALSE, FALSE, FALSE, 'ENTITY', NULL,            TRUE,  90, TRUE,  '{"kind":"step"}'::jsonb),
    ('admission.applications', 'updatedAt',    'Updated',       'DATE',   TRUE,  FALSE, FALSE, 'ENTITY', NULL,            TRUE, 100, TRUE,  '{"kind":"updatedAt"}'::jsonb);
