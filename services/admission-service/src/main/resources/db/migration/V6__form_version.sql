-- AM-4 (D2): stamp published form version on each application at submit.
ALTER TABLE admission_application
    ADD COLUMN IF NOT EXISTS form_version INT;

COMMENT ON COLUMN admission_application.form_version IS
    'Published form_definition_version.version stamped at submit/update; null for legacy rows';
