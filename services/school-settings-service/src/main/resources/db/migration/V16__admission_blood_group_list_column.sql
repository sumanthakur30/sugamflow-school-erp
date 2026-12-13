-- Add Blood Group as an optional Applications list column (Columns & Views).
-- default_visible=false so existing desks keep their current columns until toggled on.

INSERT INTO list_column_registry (
    page_key, column_key, label_default, data_type, sortable, filterable, sensitive,
    source, form_field_key, default_visible, default_sequence, mandatory, payload
) VALUES (
    'admission.applications',
    'bloodGroup',
    'Blood Group',
    'TEXT',
    FALSE,
    TRUE,
    FALSE,
    'FORM',
    'bloodGroup',
    FALSE,
    75,
    FALSE,
    '{}'::jsonb
)
ON CONFLICT (page_key, column_key) DO NOTHING;
