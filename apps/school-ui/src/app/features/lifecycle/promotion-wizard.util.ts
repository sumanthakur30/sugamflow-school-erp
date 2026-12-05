/** Pure helpers for the SPM-6 promotion / migration wizard (D2/D9 5-step MVP). */

export type PromotionScope =
  | 'one_section'
  | 'one_class'
  | 'multi_class'
  | 'whole_school'
  | 'custom'
  | 'single';

export type PromotionAction = 'promote' | 'rollover';

export interface ScopeCard {
  id: PromotionScope;
  title: string;
  description: string;
}

export interface MappingRow {
  from: string;
  to: string;
  /** True when `to` differs from the saved promotion-map default. */
  override: boolean;
  studentCount: number;
}

export interface WizardStudent {
  id: string;
  fullName: string;
  admissionNo: string;
  classSection: string;
  status?: string;
}

export const SCOPE_CARDS: ScopeCard[] = [
  { id: 'one_section', title: 'One section', description: 'All students in one section' },
  { id: 'one_class', title: 'One class', description: 'All sections of one class' },
  { id: 'multi_class', title: 'Multiple classes', description: 'Selected classes' },
  { id: 'whole_school', title: 'Whole school', description: 'Every active student' },
  { id: 'custom', title: 'Custom list', description: 'Paste an explicit list of IDs' },
  { id: 'single', title: 'Single student', description: 'Promote one student at a time' },
];

export const WIZARD_STEPS = [
  { id: 'sessions', label: 'Sessions' },
  { id: 'select', label: 'Select' },
  { id: 'mapping', label: 'Class mapping' },
  { id: 'review', label: 'Review' },
  { id: 'confirm', label: 'Confirm' },
] as const;

export function payloadOf(def: unknown): Record<string, unknown> {
  if (!def || typeof def !== 'object') return {};
  const row = def as Record<string, unknown>;
  const nested = row['payload'];
  if (nested && typeof nested === 'object') return nested as Record<string, unknown>;
  return row;
}

export function currentSessionKey(sessions: unknown[]): string {
  const current = (sessions ?? []).find((s) => !!payloadOf(s)['current']);
  if (!current) return '';
  const p = payloadOf(current);
  return String(p['definitionKey'] ?? (current as { definitionKey?: string }).definitionKey ?? '');
}

export function nextSessionKey(sessions: unknown[]): string {
  const current = (sessions ?? []).find((s) => !!payloadOf(s)['current']);
  if (!current) return '';
  return String(payloadOf(current)['nextSessionKey'] ?? '');
}

export function sessionDisplayName(def: unknown): string {
  const p = payloadOf(def);
  return String(p['name'] || p['definitionKey'] || (def as { definitionKey?: string })?.definitionKey || '');
}

export function studentClassOf(row: unknown, classFieldKey = 'classApplied'): string {
  if (!row || typeof row !== 'object') return '';
  const r = row as Record<string, unknown>;
  const answers = (r['answers'] as Record<string, unknown> | undefined) ?? {};
  return String(
    answers[classFieldKey] ?? answers['classApplied'] ?? r['classSection'] ?? '',
  ).trim();
}

export function toWizardStudent(row: unknown, classFieldKey = 'classApplied'): WizardStudent {
  const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
  const answers = (r['answers'] as Record<string, unknown> | undefined) ?? {};
  return {
    id: String(r['id'] ?? ''),
    fullName: String(answers['fullName'] ?? r['fullName'] ?? r['admissionNo'] ?? r['id'] ?? ''),
    admissionNo: String(r['admissionNo'] ?? answers['admissionNo'] ?? '—'),
    classSection: studentClassOf(row, classFieldKey) || '—',
    status: r['status'] ? String(r['status']) : undefined,
  };
}

/** Active (non-terminal) students only — matches lifecycle promote guards. */
export function isPromotableStatus(status: string | undefined | null): boolean {
  const s = String(status || 'ACTIVE').toUpperCase();
  return !['TRANSFERRED', 'DROPOUT', 'ALUMNI', 'DELETED', 'INACTIVE'].includes(s);
}

export function parseCustomIds(raw: string): string[] {
  const parts = String(raw || '')
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

/**
 * Resolve which student IDs are in scope before the Select step refinements.
 * `classLabelsForClass` maps a parent class name → section studentLabels.
 */
export function resolveScopeStudentIds(opts: {
  scope: PromotionScope;
  students: WizardStudent[];
  sectionLabel?: string;
  className?: string;
  classLabelsForClass?: Record<string, string[]>;
  multiClassLabels?: string[];
  customIds?: string[];
  singleStudentId?: string;
}): string[] {
  const active = opts.students.filter((s) => isPromotableStatus(s.status));
  switch (opts.scope) {
    case 'one_section': {
      const label = (opts.sectionLabel || '').trim();
      if (!label) return [];
      return active.filter((s) => s.classSection === label).map((s) => s.id);
    }
    case 'one_class': {
      const name = (opts.className || '').trim();
      if (!name) return [];
      const labels = new Set(
        (opts.classLabelsForClass?.[name] ?? []).map((l) => l.trim()).filter(Boolean),
      );
      // Fallback: label equals class name or starts with "ClassName-" / "ClassName "
      if (!labels.size) {
        return active
          .filter(
            (s) =>
              s.classSection === name ||
              s.classSection.startsWith(name + '-') ||
              s.classSection.startsWith(name + ' '),
          )
          .map((s) => s.id);
      }
      return active.filter((s) => labels.has(s.classSection)).map((s) => s.id);
    }
    case 'multi_class': {
      const set = new Set((opts.multiClassLabels ?? []).map((l) => l.trim()).filter(Boolean));
      if (!set.size) return [];
      return active.filter((s) => set.has(s.classSection)).map((s) => s.id);
    }
    case 'whole_school':
      return active.map((s) => s.id);
    case 'custom':
      return (opts.customIds ?? []).filter((id) => active.some((s) => s.id === id));
    case 'single':
      return opts.singleStudentId && active.some((s) => s.id === opts.singleStudentId)
        ? [opts.singleStudentId]
        : [];
    default:
      return [];
  }
}

export function buildMappingRows(
  students: WizardStudent[],
  selectedIds: string[],
  mappings: Record<string, string>,
  overrides: Record<string, string> = {},
): MappingRow[] {
  const counts = new Map<string, number>();
  for (const id of selectedIds) {
    const s = students.find((x) => x.id === id);
    const from = s?.classSection && s.classSection !== '—' ? s.classSection : '';
    if (!from) continue;
    counts.set(from, (counts.get(from) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([from, studentCount]) => {
      const mapped = String(mappings[from] ?? '');
      const to = String(overrides[from] ?? mapped);
      return {
        from,
        to,
        override: !!to && !!mapped && to !== mapped,
        studentCount,
      };
    });
}

export function mappingComplete(rows: MappingRow[]): boolean {
  return rows.length > 0 && rows.every((r) => !!r.to.trim());
}

/** Group selected students by resolved target class for batched API calls. */
export function groupByTargetClass(
  students: WizardStudent[],
  selectedIds: string[],
  mappings: Record<string, string>,
  overrides: Record<string, string> = {},
): { fromClass: string; toClass: string; studentIds: string[] }[] {
  const buckets = new Map<string, { fromClass: string; toClass: string; studentIds: string[] }>();
  for (const id of selectedIds) {
    const s = students.find((x) => x.id === id);
    if (!s) continue;
    const fromClass = s.classSection === '—' ? '' : s.classSection;
    const toClass = String(overrides[fromClass] ?? mappings[fromClass] ?? '').trim();
    if (!toClass) continue;
    const key = `${fromClass}→${toClass}`;
    const bucket = buckets.get(key) ?? { fromClass, toClass, studentIds: [] };
    bucket.studentIds.push(id);
    buckets.set(key, bucket);
  }
  return [...buckets.values()];
}

export function decideAction(fromSession: string, toSession: string): PromotionAction {
  const from = (fromSession || '').trim();
  const to = (toSession || '').trim();
  if (to && to !== from) return 'rollover';
  return 'promote';
}

/**
 * Prefer by-class endpoints when the selection is exactly one source class
 * with no mapping overrides (matches existing lifecycle panels).
 */
export function canUseByClassEndpoint(
  scope: PromotionScope,
  mappingRows: MappingRow[],
  selectedClassLabel: string | undefined,
): boolean {
  if (scope !== 'one_section' && scope !== 'one_class') return false;
  if (!selectedClassLabel?.trim()) return false;
  if (mappingRows.length !== 1) return false;
  return !mappingRows[0].override;
}

/** Body for POST /api/student/lifecycle/promote (SPM-6/9 wizard confirm). */
export function buildPromoteBody(opts: {
  studentIds: string[];
  targetClass?: string;
  promotionMapKey?: string;
  reason?: string;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    studentIds: [...(opts.studentIds ?? [])],
  };
  if (opts.targetClass?.trim()) {
    body['targetClass'] = opts.targetClass.trim();
  }
  if (opts.promotionMapKey?.trim()) {
    body['promotionMapKey'] = opts.promotionMapKey.trim();
  }
  if (opts.reason?.trim()) {
    body['reason'] = opts.reason.trim();
  }
  return body;
}
