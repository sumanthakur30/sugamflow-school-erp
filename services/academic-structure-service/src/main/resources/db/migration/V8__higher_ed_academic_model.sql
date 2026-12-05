-- Slice 7: Higher-Ed academic model. K-12 academic_class / class_section untouched.

CREATE TABLE IF NOT EXISTS academic_department (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    code                  VARCHAR(64)  NOT NULL,
    name                  VARCHAR(191) NOT NULL,
    head_username         VARCHAR(128),
    status                VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_department_org_code
    ON academic_department (organization_id, code);
CREATE INDEX IF NOT EXISTS idx_academic_department_org
    ON academic_department (organization_id, name);

CREATE TABLE IF NOT EXISTS academic_program (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    department_id         UUID         NOT NULL,
    code                  VARCHAR(64)  NOT NULL,
    name                  VARCHAR(191) NOT NULL,
    degree_level          VARCHAR(32)  NOT NULL DEFAULT 'UG',
    duration_terms        INT          NOT NULL DEFAULT 8,
    total_credits         NUMERIC(8,2),
    status                VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_program_org_code
    ON academic_program (organization_id, code);
CREATE INDEX IF NOT EXISTS idx_academic_program_dept
    ON academic_program (organization_id, department_id);

CREATE TABLE IF NOT EXISTS academic_term (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    program_id            UUID,
    term_type             VARCHAR(32)  NOT NULL DEFAULT 'SEMESTER',
    term_no               INT          NOT NULL DEFAULT 1,
    name                  VARCHAR(128) NOT NULL,
    code                  VARCHAR(64),
    start_date            DATE,
    end_date              DATE,
    status                VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_academic_term_org
    ON academic_term (organization_id, academic_session_id, term_no);
CREATE INDEX IF NOT EXISTS idx_academic_term_program
    ON academic_term (organization_id, program_id);

CREATE TABLE IF NOT EXISTS program_cohort (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    program_id            UUID         NOT NULL,
    batch_label           VARCHAR(64)  NOT NULL,
    entry_year            INT,
    exit_year             INT,
    status                VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_program_cohort_org_program_batch
    ON program_cohort (organization_id, program_id, batch_label);
CREATE INDEX IF NOT EXISTS idx_program_cohort_program
    ON program_cohort (organization_id, program_id);

CREATE TABLE IF NOT EXISTS course_catalog (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    department_id         UUID,
    program_id            UUID,
    code                  VARCHAR(64)  NOT NULL,
    name                  VARCHAR(191) NOT NULL,
    course_type           VARCHAR(32)  NOT NULL DEFAULT 'CORE',
    lecture_hours         INT          NOT NULL DEFAULT 0,
    tutorial_hours        INT          NOT NULL DEFAULT 0,
    practical_hours       INT          NOT NULL DEFAULT 0,
    credits               NUMERIC(6,2) NOT NULL DEFAULT 0,
    subject_id            UUID,
    status                VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_course_catalog_org_code
    ON course_catalog (organization_id, code);
CREATE INDEX IF NOT EXISTS idx_course_catalog_program
    ON course_catalog (organization_id, program_id);

CREATE TABLE IF NOT EXISTS student_course_registration (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    student_id            UUID         NOT NULL,
    course_id             UUID         NOT NULL,
    term_id               UUID,
    cohort_id             UUID,
    registration_status   VARCHAR(32)  NOT NULL DEFAULT 'REGISTERED',
    registered_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_course_reg
    ON student_course_registration (organization_id, student_id, course_id, term_id)
    NULLS NOT DISTINCT;
CREATE INDEX IF NOT EXISTS idx_student_course_reg_student
    ON student_course_registration (organization_id, student_id);
CREATE INDEX IF NOT EXISTS idx_student_course_reg_course
    ON student_course_registration (organization_id, course_id);

CREATE TABLE IF NOT EXISTS faculty_workload (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    term_id               UUID,
    faculty_username      VARCHAR(128) NOT NULL,
    course_id             UUID,
    lecture_hours         INT          NOT NULL DEFAULT 0,
    tutorial_hours        INT          NOT NULL DEFAULT 0,
    practical_hours       INT          NOT NULL DEFAULT 0,
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_faculty_workload_faculty
    ON faculty_workload (organization_id, faculty_username, academic_session_id);

CREATE TABLE IF NOT EXISTS placement_drive (
    id                    UUID PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL,
    branch_id             VARCHAR(64),
    academic_session_id   VARCHAR(64),
    company_name          VARCHAR(191) NOT NULL,
    role_title            VARCHAR(191),
    drive_date            DATE,
    status                VARCHAR(32)  NOT NULL DEFAULT 'PLANNED',
    attributes            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_placement_drive_org
    ON placement_drive (organization_id, academic_session_id, drive_date);

ALTER TABLE subject
    ADD COLUMN IF NOT EXISTS department_id UUID;

ALTER TABLE subject
    ADD COLUMN IF NOT EXISTS credits NUMERIC(6,2);
