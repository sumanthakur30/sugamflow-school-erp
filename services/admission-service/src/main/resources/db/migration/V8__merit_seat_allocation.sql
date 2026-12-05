-- FP-3: Merit list + seat pools for admission classes (additive; no Shop impact).

CREATE TABLE IF NOT EXISTS admission_seat_pool (
    id                   UUID PRIMARY KEY,
    organization_id      VARCHAR(64)  NOT NULL,
    branch_id            VARCHAR(64),
    academic_session_id  VARCHAR(64),
    class_label          VARCHAR(120) NOT NULL,
    capacity             INT          NOT NULL,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_admission_seat_pool_capacity CHECK (capacity >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_admission_seat_pool_scope_class
    ON admission_seat_pool (
        organization_id,
        coalesce(branch_id, ''),
        coalesce(academic_session_id, ''),
        lower(class_label)
    );

CREATE INDEX IF NOT EXISTS idx_admission_seat_pool_org
    ON admission_seat_pool (organization_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS admission_merit_allocation (
    id                   UUID PRIMARY KEY,
    organization_id      VARCHAR(64)  NOT NULL,
    application_id       UUID         NOT NULL REFERENCES admission_application (id) ON DELETE CASCADE,
    pool_id              UUID         REFERENCES admission_seat_pool (id) ON DELETE SET NULL,
    score                NUMERIC(12, 4),
    score_source         VARCHAR(64),
    rank_no              INT,
    seat_status          VARCHAR(32)  NOT NULL DEFAULT 'PENDING',
    note                 VARCHAR(500),
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_admission_merit_seat_status CHECK (
        seat_status IN ('PENDING', 'OFFERED', 'WAITLISTED', 'ALLOCATED', 'DECLINED')
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_admission_merit_application
    ON admission_merit_allocation (application_id);

CREATE INDEX IF NOT EXISTS idx_admission_merit_org_pool
    ON admission_merit_allocation (organization_id, pool_id, rank_no);

CREATE INDEX IF NOT EXISTS idx_admission_merit_org_status
    ON admission_merit_allocation (organization_id, seat_status);
