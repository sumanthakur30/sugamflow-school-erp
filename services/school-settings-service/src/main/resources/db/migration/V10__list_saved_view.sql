-- Phase 7: named saved views per user (and optional share later).

CREATE TABLE list_saved_view (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    organization_id    VARCHAR(64)  NOT NULL,
    page_key           VARCHAR(128) NOT NULL,
    owner_user_id      VARCHAR(128) NOT NULL,
    name               VARCHAR(128) NOT NULL,
    shared             BOOLEAN      NOT NULL DEFAULT FALSE,
    payload            JSONB        NOT NULL DEFAULT '{}'::jsonb,
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_list_saved_view_owner
    ON list_saved_view (organization_id, page_key, owner_user_id);

CREATE UNIQUE INDEX uq_list_saved_view_owner_name
    ON list_saved_view (organization_id, page_key, owner_user_id, name);
