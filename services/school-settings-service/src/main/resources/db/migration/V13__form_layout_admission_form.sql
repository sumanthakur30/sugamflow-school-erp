-- Phase 5: Admission Application (admission_form) layout registry.
-- Collapse Form Builder sections into 3 tabs; host paper + class picker as chrome.

INSERT INTO form_layout_registry (
    form_key, module_key, route_path, title, feature_flag,
    default_layout_mode, source, definition_form_key, payload
) VALUES (
    'admission_form',
    'admission',
    '/admin/admission',
    'Admission Application',
    'FEATURE_ADMISSION',
    'TABS',
    'DYNAMIC_FORM',
    'admission_form',
    '{"hostChrome":["paper","class_picker"]}'::jsonb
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

DELETE FROM form_tab_registry WHERE form_key = 'admission_form';

INSERT INTO form_tab_registry (
    form_key, tab_key, label_default, hint_default, default_sequence,
    section_ids, mandatory, default_visible, payload
) VALUES
(
    'admission_form',
    'applicant',
    'Applicant',
    'Name, contact and class applied',
    1,
    '["applicant"]'::jsonb,
    TRUE,
    TRUE,
    '{"hostChrome":["class_picker"]}'::jsonb
),
(
    'admission_form',
    'family_ids',
    'Family & IDs',
    'Parent / guardian and government IDs',
    2,
    '["guardian","government_ids"]'::jsonb,
    TRUE,
    TRUE,
    '{}'::jsonb
),
(
    'admission_form',
    'documents',
    'Documents',
    'Uploads and admission paper',
    3,
    '["documents"]'::jsonb,
    TRUE,
    TRUE,
    '{"hostChrome":["paper"]}'::jsonb
);
