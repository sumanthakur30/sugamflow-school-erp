-- Slice 7: CBCS grading, SGPA/CGPA, backlogs. K-12 gradebooks unchanged.

ALTER TABLE exam_definition
    ADD COLUMN IF NOT EXISTS term_id UUID;

ALTER TABLE exam_definition
    ADD COLUMN IF NOT EXISTS course_id UUID;

ALTER TABLE exam_definition
    ADD COLUMN IF NOT EXISTS assessment_component VARCHAR(32);

ALTER TABLE exam_definition
    ADD COLUMN IF NOT EXISTS weightage_pct NUMERIC(6,2);

ALTER TABLE exam_definition
    ADD COLUMN IF NOT EXISTS locked_by_marks BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE grading_scheme
    ADD COLUMN IF NOT EXISTS scale_type VARCHAR(32) NOT NULL DEFAULT 'PERCENTAGE_BANDS';

CREATE TABLE IF NOT EXISTS student_term_gpa (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    student_id            UUID         NOT NULL,
    term_id               UUID,
    term_key              VARCHAR(64),
    earned_credits        NUMERIC(8,2) NOT NULL DEFAULT 0,
    grade_points          NUMERIC(10,4) NOT NULL DEFAULT 0,
    sgpa                  NUMERIC(6,3),
    cgpa                  NUMERIC(6,3),
    cumulative_credits    NUMERIC(8,2) NOT NULL DEFAULT 0,
    scale_type            VARCHAR(32)  NOT NULL DEFAULT 'TEN_POINT',
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_term_gpa
    ON student_term_gpa (organization_id, student_id, term_id, term_key)
    NULLS NOT DISTINCT;
CREATE INDEX IF NOT EXISTS idx_student_term_gpa_student
    ON student_term_gpa (organization_id, student_id);

CREATE TABLE IF NOT EXISTS student_backlog (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    student_id            UUID         NOT NULL,
    course_id             UUID,
    course_code           VARCHAR(64),
    term_id               UUID,
    status                VARCHAR(32)  NOT NULL DEFAULT 'OPEN',
    attempts              INT          NOT NULL DEFAULT 1,
    cleared_at            TIMESTAMPTZ,
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_backlog_student
    ON student_backlog (organization_id, student_id, status);
CREATE INDEX IF NOT EXISTS idx_student_backlog_course
    ON student_backlog (organization_id, course_id);
