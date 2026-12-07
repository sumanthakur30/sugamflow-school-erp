# Classes & Sections redesign — smoke checklist (CSR-6)

Manual + automated smoke after **CSR-1→CSR-5** (builds on CSM-1→CSM-5).  
Companion to [`CLASS_SECTION_MANAGEMENT_SMOKE.md`](./CLASS_SECTION_MANAGEMENT_SMOKE.md) — keep both; do not fold CSM checks into this file.

**Defaults under test:** D2a (class-only when 0 ACTIVE sections), D3a (ops desks gated until a section exists), D4a (hard-delete refuses dependents), D5a (label-matched student counts).

## Automated (merge gate)

| # | Check | Pass criteria |
|---|--------|---------------|
| A1 | school-ui unit — enrollment | `academic-class-choices.spec.ts` covers D2a optional section, inactive-only sections, class-only help, classApplied hydrate |
| A2 | school-ui unit — desk empty states | `academic-desk.util.spec.ts` covers Direct enrollment empty state + smart-create first-section validation + CSR-3/CSR-4 helpers |
| A3 | school-ui unit — ops gates | `ops-section-gate.spec.ts` covers campus/class predicates + Add First Section CTA route/copy (CSR-5) |
| A4 | `academic-structure-service` unit | `AcademicStructureServiceTest` covers CSR-4 class/section hard-delete refusals (students / timetable / attendance / exam) |
| A5 | school-ui build | `npm run build` in `apps/school-ui` |

```bash
# From apps/school-ui
npm run test:unit
npm run build

# From services/
mvn -pl academic-structure-service,attendance-service -am test \
  -Dtest=AcademicStructureServiceTest,AttendanceRosterServiceTest \
  -Dsurefire.failIfNoSpecifiedTests=false
```

## Manual UI smoke (redesign)

| # | Slice | Check | Pass criteria |
|---|-------|-------|---------------|
| 1 | CSR-1 | Expandable desk | `/admin/academic` Classes & Sections shows **class cards**; expand/collapse reveals nested sections |
| 2 | CSR-1 | Direct enrollment empty state | Class with **0 sections** shows **Direct class enrollment** copy + **+ Add First Section** (when `canManage`) |
| 3 | CSR-1 | Smart create | Add Class dialog: optional **Add first section now**; with toggle on, blank section name is blocked; with toggle off, class saves and shows Direct enrollment |
| 4 | CSR-2 | Admission class-only | New Application: class with 0 ACTIVE sections → section **Optional / Not required**; help mentions direct enrollment; submit succeeds with class label only |
| 5 | CSR-2 | Admission section required | Same form: class with ≥1 ACTIVE section → section required; inactive-only children do **not** force a section |
| 6 | CSR-2 | Add Student alignment | Add Student uses the same D2a rule (section optional iff 0 ACTIVE sections) |
| 7 | CSR-3 | Stats on desk | Class card shows `N sections · M students` / `No sections · M students`; section rows show count and `n / capacity` when capacity set |
| 8 | CSR-4 | Delete guards | Hard delete class refused when sections or enrolled students remain; section delete refused for enrolled / timetable / attendance / exam; messaging prefers **Deactivate** |
| 9 | CSR-5 | Attendance gate | Attendance roster / pending / % / register with no operable sections shows empty CTA → **Add First Section** → `/admin/academic` |
| 10 | CSR-5 | Exam / Timetable gates | Exam bulk and Timetable schedule gate section-less classes the same way (no nullable `section_id` workaround) |
| 11 | Cross | Soft status preserved | Activate/Deactivate still works; CSM ACTIVE-only pickers still hide INACTIVE rows |

## Out of scope

- Public / HCP website Class Applied dropdowns (CSM-6 deferred)
- Nullable `section_id` / class-scoped attendance-exam-timetable APIs (D3b/c rejected for MVP)
- New master tables or student UUID FKs
- Shop / CRM / subscription catalog changes

## Sign-off

| Role | Name | Date | OK |
|------|------|------|----|
| Backend | | | |
| QA / FE | | | |
