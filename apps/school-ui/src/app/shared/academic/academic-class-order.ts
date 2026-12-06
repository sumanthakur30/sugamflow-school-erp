/** Mirror of academic-structure AcademicLadder key / sequence for picker ordering. */

const NUMBERED = /^(?:grade|class|std|standard)\s+(\d{1,2})$/i;

const LADDER_SEQUENCE: Record<string, number> = {
  nursery: 10,
  lkg: 20,
  ukg: 30,
  'class:1': 40,
  'class:2': 50,
  'class:3': 60,
  'class:4': 70,
  'class:5': 80,
  'class:6': 90,
  'class:7': 100,
  'class:8': 110,
  'class:9': 120,
  'class:10': 130,
  'class:11': 140,
  'class:12': 150,
};

export function academicClassKey(raw: string | null | undefined): string {
  if (!raw) return '';
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!normalized) return '';
  if (normalized === 'nursery' || normalized === 'pre nursery') return 'nursery';
  if (normalized === 'lkg' || normalized === 'lower kindergarten') return 'lkg';
  if (normalized === 'ukg' || normalized === 'upper kindergarten') return 'ukg';
  const numbered = NUMBERED.exec(normalized);
  if (numbered) {
    const n = Number(numbered[1]);
    return n >= 1 && n <= 12 ? `class:${n}` : `custom:${n}`;
  }
  if (/^\d{1,2}$/.test(normalized)) {
    const n = Number(normalized);
    return n >= 1 && n <= 12 ? `class:${n}` : `custom:${n}`;
  }
  return `custom:${normalized}`;
}

export function academicClassSequence(name: string | null | undefined, stored = 0): number {
  const key = academicClassKey(name);
  return LADDER_SEQUENCE[key] ?? stored;
}

export function isActiveAcademicStatus(status: string | null | undefined): boolean {
  const value = String(status || 'ACTIVE').trim().toUpperCase();
  return !value || value === 'ACTIVE';
}

export interface AcademicClassLike {
  id?: string;
  name?: string;
  sequenceNo?: number;
  status?: string;
  suggested?: boolean;
}

/** Active persisted classes in ladder order — for Exam / Fees pickers. */
export function activeClassesInOrder<T extends AcademicClassLike>(rows: T[] | null | undefined): T[] {
  return (rows || [])
    .filter((row) => {
      const name = String(row?.name || '').trim();
      if (!name) return false;
      if (row?.suggested) return false;
      if (!row?.id) return false;
      return isActiveAcademicStatus(row.status);
    })
    .slice()
    .sort(
      (a, b) =>
        academicClassSequence(a.name, Number(a.sequenceNo) || 0) -
          academicClassSequence(b.name, Number(b.sequenceNo) || 0) ||
        String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }),
    );
}

export function suggestedCatalogGaps(catalog: AcademicClassLike[] | null | undefined): AcademicClassLike[] {
  return (catalog || []).filter((row) => !!row?.suggested);
}
