-- Phase 8: FeeClearanceService.snapshot looks up one admission number case-insensitively.
-- The existing idx_fee_collection_org_admission is case-sensitive and partial, so it cannot serve that predicate.
--
-- Rollback: DROP INDEX IF EXISTS idx_fee_collection_org_admission_lower;

CREATE INDEX IF NOT EXISTS idx_fee_collection_org_admission_lower
    ON fee_collection (organization_id, (lower(btrim(coalesce(answers->>'admissionNo', '')))));
