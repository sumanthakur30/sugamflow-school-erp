-- Phase 3: freeform payload on school list overrides (density, future prefs).
ALTER TABLE list_view_config
    ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb;
