# Demo fee seed hygiene (FF-6 / D8)

**Non-destructive only.** Do not wipe shared demo-school fee/payment/demand data.

## What the audit found

- Duplicate structure keys (`admission_pack` / `ADMISSION_PACK`)
- Duplicate heads (casing / Lab vs Science Lab)
- Large `EXP-DEMO-*` expenses from `ExpenseService.seedDemoIfEmpty` distorting I&E vs fee income

## Safe workflow

1. Run the SELECT queries in `fee-demo-seed-hygiene.sql` against the school fee DB.
2. Review duplicates; prefer merging operators onto the canonical lowercase `finance_definition` keys already used by demand/collect.
3. For `EXP-DEMO-*`, quarantine only when product asks (status VOID / note) — leave the commented UPDATE unused by default.
4. Prefer fixing seed paths so new demo tenants do not re-seed when rows already exist (`seedDemoIfEmpty` already no-ops when any expense exists).

## Out of scope

- Production wipes
- Auto-delete of structures/heads
- Regenerating demands or collecting fees on shared demo
