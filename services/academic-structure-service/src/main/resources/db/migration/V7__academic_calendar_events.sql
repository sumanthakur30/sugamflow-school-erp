-- Slice 6: unify School Calendar events into DB-backed academic_calendar.
ALTER TABLE academic_calendar
  ADD COLUMN IF NOT EXISTS events JSONB NOT NULL DEFAULT '[]'::jsonb;
