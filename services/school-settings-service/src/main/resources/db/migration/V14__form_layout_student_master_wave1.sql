-- Phase 6: Student Master layout consumer + wave-1 registry-only long forms.

-- ---------------------------------------------------------------------------
-- student_master (DYNAMIC_FORM — wired to Students edit)
-- ---------------------------------------------------------------------------
INSERT INTO form_layout_registry (
    form_key, module_key, route_path, title, feature_flag,
    default_layout_mode, source, definition_form_key, payload
) VALUES (
    'student_master',
    'student',
    '/admin/students',
    'Student Master',
    'FEATURE_STUDENT_MASTER',
    'TABS',
    'DYNAMIC_FORM',
    'student_master',
    '{"hostChrome":["house","class_picker"]}'::jsonb
)
ON CONFLICT (form_key) DO UPDATE SET
    module_key = EXCLUDED.module_key,
    route_path = EXCLUDED.route_path,
    title = EXCLUDED.title,
    feature_flag = EXCLUDED.feature_flag,
    default_layout_mode = EXCLUDED.default_layout_mode,
    source = EXCLUDED.source,
    definition_form_key = EXCLUDED.definition_form_key,
    payload = EXCLUDED.payload,
    active = TRUE,
    updated_at = NOW();

DELETE FROM form_tab_registry WHERE form_key = 'student_master';

INSERT INTO form_tab_registry (
    form_key, tab_key, label_default, hint_default, default_sequence,
    section_ids, mandatory, default_visible, payload
) VALUES
(
    'student_master',
    'student',
    'Student',
    'Name, class and contact',
    1,
    '["main"]'::jsonb,
    TRUE,
    TRUE,
    '{"hostChrome":["class_picker"]}'::jsonb
),
(
    'student_master',
    'profile',
    'Profile',
    'Demographics and prior school',
    2,
    '["profile"]'::jsonb,
    TRUE,
    TRUE,
    '{}'::jsonb
),
(
    'student_master',
    'parents',
    'Parents',
    'Father and mother details',
    3,
    '["parents"]'::jsonb,
    TRUE,
    TRUE,
    '{}'::jsonb
),
(
    'student_master',
    'address',
    'Address',
    'Residential address',
    4,
    '["address"]'::jsonb,
    TRUE,
    TRUE,
    '{}'::jsonb
),
(
    'student_master',
    'government_ids',
    'Government IDs',
    'Aadhaar and government identifiers',
    5,
    '["government_ids"]'::jsonb,
    TRUE,
    TRUE,
    '{}'::jsonb
),
(
    'student_master',
    'more',
    'More',
    'Extra profile fields',
    6,
    '["_more"]'::jsonb,
    FALSE,
    TRUE,
    '{}'::jsonb
);

-- ---------------------------------------------------------------------------
-- Wave-1 ranks 4–7 — registry only (HOST_FORM; consumers deferred)
-- ---------------------------------------------------------------------------
INSERT INTO form_layout_registry (
    form_key, module_key, route_path, title, feature_flag,
    default_layout_mode, source, definition_form_key, payload
) VALUES
(
    'gate_pass',
    'reception',
    '/admin/gate-pass',
    'Gate Pass',
    'FEATURE_STUDENT_MASTER',
    'TABS',
    'HOST_FORM',
    NULL,
    '{"hostChrome":[],"wave":1,"note":"Registry-only — host UI not on sf-dynamic-form yet"}'::jsonb
),
(
    'school_profile',
    'institution',
    '/admin/settings/school-profile',
    'School Profile',
    'FEATURE_ADMIN_CONFIG',
    'TABS',
    'HOST_FORM',
    NULL,
    '{"hostChrome":[],"wave":1,"note":"Registry-only — host UI not on sf-dynamic-form yet"}'::jsonb
),
(
    'compliance_profile',
    'compliance',
    '/admin/compliance',
    'Compliance School Profile',
    'FEATURE_CBSE_COMPLIANCE',
    'TABS',
    'HOST_FORM',
    NULL,
    '{"hostChrome":[],"wave":1,"note":"Registry-only — host UI not on sf-dynamic-form yet"}'::jsonb
),
(
    'admission_lead',
    'admission',
    '/admin/leads',
    'Admission Lead',
    'FEATURE_ADMISSION',
    'TABS',
    'HOST_FORM',
    NULL,
    '{"hostChrome":[],"wave":1,"note":"Registry-only — host UI not on sf-dynamic-form yet"}'::jsonb
)
ON CONFLICT (form_key) DO UPDATE SET
    module_key = EXCLUDED.module_key,
    route_path = EXCLUDED.route_path,
    title = EXCLUDED.title,
    feature_flag = EXCLUDED.feature_flag,
    default_layout_mode = EXCLUDED.default_layout_mode,
    source = EXCLUDED.source,
    definition_form_key = EXCLUDED.definition_form_key,
    payload = EXCLUDED.payload,
    active = TRUE,
    updated_at = NOW();

DELETE FROM form_tab_registry
WHERE form_key IN ('gate_pass', 'school_profile', 'compliance_profile', 'admission_lead');

INSERT INTO form_tab_registry (
    form_key, tab_key, label_default, hint_default, default_sequence,
    section_ids, mandatory, default_visible, payload
) VALUES
-- Gate Pass
('gate_pass', 'identity', 'Identity', 'Student or guest identity', 1, '["identity"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('gate_pass', 'visit', 'Visit details', 'Pass / visit details', 2, '["visit"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('gate_pass', 'authorization', 'Authorization', 'Approvals and notes', 3, '["authorization"]'::jsonb, FALSE, TRUE, '{}'::jsonb),
-- School Profile
('school_profile', 'basic', 'Basic details', 'School identity', 1, '["basic"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('school_profile', 'session', 'Session', 'Academic session months', 2, '["session"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('school_profile', 'contact', 'Contact', 'Address and phones', 3, '["contact"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
-- Compliance profile
('compliance_profile', 'board', 'Board & packs', 'Board code and packs', 1, '["board"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('compliance_profile', 'identity', 'School identity', 'School name and codes', 2, '["identity"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('compliance_profile', 'address', 'Address', 'School address', 3, '["address"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('compliance_profile', 'contact', 'Principal & contact', 'Principal and phones', 4, '["contact"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('compliance_profile', 'recognition', 'Recognition', 'Recognition details', 5, '["recognition"]'::jsonb, FALSE, TRUE, '{}'::jsonb),
-- Admission Lead
('admission_lead', 'student', 'Student', 'Lead student details', 1, '["student"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('admission_lead', 'parents', 'Parents', 'Parent contacts', 2, '["parents"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('admission_lead', 'status', 'Application status', 'Lead status and notes', 3, '["status"]'::jsonb, FALSE, TRUE, '{}'::jsonb);
