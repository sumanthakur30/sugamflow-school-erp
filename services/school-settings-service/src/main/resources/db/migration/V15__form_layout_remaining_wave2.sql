-- Phase 8: remaining inventory ranks 8–10 — registry only (HOST_FORM; host UIs deferred).

INSERT INTO form_layout_registry (
    form_key, module_key, route_path, title, feature_flag,
    default_layout_mode, source, definition_form_key, payload
) VALUES
(
    'fee_structure',
    'finance',
    '/admin/settings/fees',
    'Fee Structure',
    'FEATURE_FEE',
    'TABS',
    'HOST_FORM',
    NULL,
    '{"hostChrome":[],"wave":2,"note":"Registry-only — matrix editor not on sf-dynamic-form yet"}'::jsonb
),
(
    'employee_master',
    'staff',
    '/admin/staff-directory',
    'Staff / Employee',
    'FEATURE_STAFF_MASTER',
    'TABS',
    'HOST_FORM',
    'employee_master',
    '{"hostChrome":[],"wave":2,"note":"Registry-only — staff directory edit not on sf-dynamic-form yet"}'::jsonb
),
(
    'compliance_document',
    'compliance',
    '/admin/compliance',
    'Compliance Document',
    'FEATURE_CBSE_COMPLIANCE',
    'TABS',
    'HOST_FORM',
    NULL,
    '{"hostChrome":[],"wave":2,"note":"Registry-only — document metadata dialog not on sf-dynamic-form yet"}'::jsonb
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
WHERE form_key IN ('fee_structure', 'employee_master', 'compliance_document');

INSERT INTO form_tab_registry (
    form_key, tab_key, label_default, hint_default, default_sequence,
    section_ids, mandatory, default_visible, payload
) VALUES
-- Fee Structure
('fee_structure', 'basics', 'Basics', 'Structure header and eligibility', 1, '["basics"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('fee_structure', 'heads', 'Fee heads', 'Heads, amounts and discounts', 2, '["heads"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('fee_structure', 'notes', 'Notes', 'Structure notes', 3, '["notes"]'::jsonb, FALSE, TRUE, '{}'::jsonb),
-- Staff / Employee
('employee_master', 'identity', 'Identity', 'Name and contact', 1, '["identity"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('employee_master', 'role', 'Role', 'Role and permissions', 2, '["role"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('employee_master', 'employment', 'Employment', 'Employment details', 3, '["employment"]'::jsonb, FALSE, TRUE, '{}'::jsonb),
-- Compliance Document metadata
('compliance_document', 'file', 'File & title', 'Upload and title', 1, '["file"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('compliance_document', 'classification', 'Classification', 'Category and folder', 2, '["classification"]'::jsonb, TRUE, TRUE, '{}'::jsonb),
('compliance_document', 'dates', 'Dates & reference', 'Dates and reference numbers', 3, '["dates"]'::jsonb, FALSE, TRUE, '{}'::jsonb);
