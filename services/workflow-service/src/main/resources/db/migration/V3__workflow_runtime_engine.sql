-- Slice 5: runtime approval engine (additive, non-destructive).
CREATE TABLE IF NOT EXISTS workflow_instance (
    id UUID PRIMARY KEY,
    organization_id VARCHAR(64) NOT NULL,
    branch_id VARCHAR(64),
    academic_session_id VARCHAR(64),
    workflow_key VARCHAR(128) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(128) NOT NULL,
    title VARCHAR(512),
    status VARCHAR(32) NOT NULL,
    current_step_sequence INT,
    current_step_name VARCHAR(128),
    assignee_role VARCHAR(64),
    context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    callback_url VARCHAR(512),
    started_by VARCHAR(128),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_workflow_instance_open_entity
    ON workflow_instance (organization_id, entity_type, entity_id, workflow_key)
    WHERE status = 'RUNNING';

CREATE INDEX IF NOT EXISTS idx_workflow_instance_org_status
    ON workflow_instance (organization_id, status);

CREATE INDEX IF NOT EXISTS idx_workflow_instance_entity
    ON workflow_instance (organization_id, entity_type, entity_id);

CREATE TABLE IF NOT EXISTS workflow_task (
    id UUID PRIMARY KEY,
    instance_id UUID NOT NULL REFERENCES workflow_instance (id),
    organization_id VARCHAR(64) NOT NULL,
    step_sequence INT NOT NULL,
    step_name VARCHAR(128),
    assignee_role VARCHAR(64) NOT NULL,
    assignee_user_id VARCHAR(128),
    status VARCHAR(32) NOT NULL,
    decision VARCHAR(32),
    remarks TEXT,
    sla_due_at TIMESTAMPTZ,
    escalated_at TIMESTAMPTZ,
    escalated_to_role VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_at TIMESTAMPTZ,
    decided_by VARCHAR(128)
);

CREATE INDEX IF NOT EXISTS idx_workflow_task_inbox
    ON workflow_task (organization_id, assignee_role, status);

CREATE INDEX IF NOT EXISTS idx_workflow_task_instance
    ON workflow_task (instance_id, status);

CREATE INDEX IF NOT EXISTS idx_workflow_task_sla
    ON workflow_task (status, sla_due_at)
    WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS workflow_transition_log (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    instance_id UUID NOT NULL,
    organization_id VARCHAR(64) NOT NULL,
    task_id UUID,
    from_step_sequence INT,
    to_step_sequence INT,
    action VARCHAR(64) NOT NULL,
    actor_user_id VARCHAR(128),
    actor_role VARCHAR(64),
    remarks TEXT,
    rule_matched VARCHAR(256),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workflow_transition_instance
    ON workflow_transition_log (instance_id, created_at);

CREATE INDEX IF NOT EXISTS idx_workflow_transition_org
    ON workflow_transition_log (organization_id, created_at DESC);
