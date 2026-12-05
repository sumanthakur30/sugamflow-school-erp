-- IC-5: generalize issued-document subject (STUDENT | STAFF) on the shared spine.
ALTER TABLE student_document
  ADD COLUMN IF NOT EXISTS subject_type VARCHAR(16) NOT NULL DEFAULT 'STUDENT',
  ADD COLUMN IF NOT EXISTS subject_id UUID;

UPDATE student_document
SET subject_type = 'STUDENT',
    subject_id = student_id
WHERE subject_id IS NULL AND student_id IS NOT NULL;

ALTER TABLE student_document
  ALTER COLUMN student_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS ix_student_document_org_subject
  ON student_document (organization_id, subject_type, subject_id, issued_at DESC);
