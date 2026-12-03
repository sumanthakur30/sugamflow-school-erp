-- Phase 8: directory search + uniqueness lookups without org-wide scans.
--
-- Rollback (run manually; nothing else depends on these objects once the service is rolled back):
--   DROP INDEX IF EXISTS idx_student_search_text_trgm;
--   DROP INDEX IF EXISTS idx_student_unique_aadhaar_digits;
--   DROP INDEX IF EXISTS idx_student_unique_pen_lower;
--   DROP INDEX IF EXISTS idx_student_unique_roll_class;
--   ALTER TABLE student_record DROP COLUMN IF EXISTS search_text;
--   (pg_trgm is left installed; DROP EXTENSION pg_trgm only if nothing else uses it.)

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Same text the directory search used to build inline (id, admission no, whole answers document),
-- stored lower-cased so one trigram index serves LIKE '%q%'. chr(1) keeps terms from matching across fields.
ALTER TABLE student_record
    ADD COLUMN IF NOT EXISTS search_text TEXT GENERATED ALWAYS AS (
        lower(id::text || chr(1) || coalesce(admission_no, '') || chr(1) || answers::text)
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_student_search_text_trgm
    ON student_record USING gin (search_text gin_trgm_ops);

-- Uniqueness checks (Aadhaar / PEN / roll-in-class) run against the active rows of one organization.
CREATE INDEX IF NOT EXISTS idx_student_unique_aadhaar_digits
    ON student_record (
        organization_id,
        (regexp_replace(
            coalesce(nullif(btrim(answers->>'aadhaar'), ''), nullif(btrim(answers->>'aadhaarNumber'), ''), ''),
            '\D', '', 'g'))
    )
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_student_unique_pen_lower
    ON student_record (organization_id, (lower(btrim(coalesce(answers->>'penNumber', '')))))
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_student_unique_roll_class
    ON student_record (
        organization_id,
        (lower(coalesce(nullif(btrim(answers->>'classApplied'), ''), nullif(btrim(answers->>'classSection'), ''), ''))),
        (lower(coalesce(nullif(btrim(answers->>'rollNo'), ''), nullif(btrim(answers->>'rollNumber'), ''), '')))
    )
    WHERE deleted_at IS NULL;
