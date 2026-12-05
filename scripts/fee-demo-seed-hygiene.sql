-- FF-6 / D8 — Non-destructive demo-school fee seed hygiene (SELECT-only).
-- Run against the school fee DB. Does NOT delete, truncate, or wipe data.
-- Review rows, then quarantine manually (e.g. mark EXP-DEMO expenses VOID / notes)
-- if product asks — never auto-wipe shared demo.

-- Duplicate fee structure keys (case-insensitive) for demo-school
SELECT
  lower(definition_key) AS key_norm,
  count(*) AS rows,
  string_agg(definition_key, ', ' ORDER BY definition_key) AS keys
FROM finance_definition
WHERE organization_id = 'demo-school'
  AND definition_type = 'FEE_STRUCTURE'
GROUP BY lower(definition_key)
HAVING count(*) > 1;

-- Duplicate fee heads (case-insensitive key)
SELECT
  lower(coalesce(definition_key, '')) AS key_norm,
  count(*) AS rows,
  string_agg(definition_key, ', ' ORDER BY definition_key) AS keys
FROM finance_definition
WHERE organization_id = 'demo-school'
  AND definition_type = 'FEE_HEAD'
GROUP BY lower(coalesce(definition_key, ''))
HAVING count(*) > 1;

-- EXP-DEMO expense vouchers (seed pollution vs fee income)
SELECT id, voucher_no, category, amount, expense_date, status, academic_session_id
FROM expense_record
WHERE organization_id = 'demo-school'
  AND voucher_no LIKE 'EXP-DEMO-%'
ORDER BY voucher_no;

-- Optional quarantine (commented — do not run on shared demo without product ask):
-- UPDATE expense_record
-- SET status = 'VOID', description = concat(coalesce(description, ''), ' [quarantined EXP-DEMO]')
-- WHERE organization_id = 'demo-school' AND voucher_no LIKE 'EXP-DEMO-%' AND status = 'POSTED';
