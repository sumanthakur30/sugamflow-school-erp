# Class & Section Management — smoke checklist (CSM-5)

Manual smoke after CSM-1→CSM-5. Reuses `academic_class` / `class_section` and `/admin/academic`. **No** public-website Class Applied dropdowns (CSM-6 deferred).

**Redesign follow-on (CSR-1→CSR-6):** use [`CLASSES_SECTIONS_REDESIGN_SMOKE.md`](./CLASSES_SECTIONS_REDESIGN_SMOKE.md) for expandable desk, optional-section enrollment, stats, delete guards, and ops desk gates. Keep this CSM checklist for baseline deactivate / RBAC / discoverability.

## Automated (merge gate)

| # | Check | Pass criteria |
|---|--------|---------------|
| A1 | `academic-structure-service` unit tests | `AcademicStructureServiceTest` covers class/section soft status + RBAC deny for `MANAGE_ADMISSIONS` alone (+ CSR-4 delete guards) |
| A2 | school-ui unit tests | `academic-class-choices.spec.ts` ACTIVE-only + reconcile + D2a; `academic-desk.util.spec.ts` empty states/stats/guards; `ops-section-gate.spec.ts`; `academic-structure-status.util.spec.ts`; `academic-access.util.spec.ts`; settings Academic deep-link |
| A3 | school-ui build | `npm run build` in `apps/school-ui` |

```bash
# From services/
mvn -pl academic-structure-service -am test -Dtest=AcademicStructureServiceTest \
  -Dsurefire.failIfNoSpecifiedTests=false

# From apps/school-ui
npm run test:unit
npm run build
```

## Manual UI smoke

| # | Check | Pass criteria |
|---|--------|---------------|
| 1 | Desk title | `/admin/academic` reads as Class & Section Management; Classes & Sections is the primary tab |
| 2 | Ladder ensure | “Add missing … levels” creates missing ACTIVE classes for the current session/campus |
| 3 | Class deactivate | Deactivate a class → status INACTIVE on desk; New Application Class Applied no longer lists it |
| 4 | Section deactivate | Deactivate a section under an ACTIVE class → section hidden from Admission section picker |
| 5 | Dependent pickers | Choosing a class in New Application only shows that class’s **ACTIVE** sections |
| 6 | Campus / session switch | After switching campus or session in the shell, Class Applied reloads for the new tenant headers; stale inactive selections clear |
| 7 | Settings discoverability | Settings → Academic shows “Class & Section Management” → `/admin/academic` |
| 8 | Admission empty CTA | With no ACTIVE classes, New Application empty/error CTA routes to `/admin/academic` |
| 9 | RBAC | Staff with only `MANAGE_ADMISSIONS` cannot write classes/sections; `MANAGE_ACADEMIC_STRUCTURE` (or admin roles) can |
| 10 | Hard delete still gated | Delete class/section still requires confirm; deactivate remains the soft path |
| 11 | CSR-4 delete guards | Class delete refused when sections or enrolled students remain; section delete refused when enrolled labels / timetable / attendance / exam rows reference it; desk errors prefer Deactivate |

## Out of scope this checklist

- Public / HCP website application Class Applied academic dropdowns (CSM-6 / O6b)
- Shop / CRM / subscription catalog changes
- New master tables or Flyway for class/section
- Redesign UX details — see [`CLASSES_SECTIONS_REDESIGN_SMOKE.md`](./CLASSES_SECTIONS_REDESIGN_SMOKE.md)

## Sign-off

| Role | Name | Date | OK |
|------|------|------|----|
| Backend | | | |
| QA / FE | | | |
