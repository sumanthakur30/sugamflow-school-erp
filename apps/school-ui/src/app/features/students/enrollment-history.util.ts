/** SPM-8 helpers for Student 360 prior enrollment placements. */

export type EnrollmentPlacement = {
  classSection?: string | null;
  classValue?: string | null;
  sectionValue?: string | null;
  academicSessionId?: string | null;
  fromClass?: string | null;
  toClass?: string | null;
  fromSession?: string | null;
  toSession?: string | null;
  triggerEvent?: string | null;
};

export function enrollmentPlacementLabel(en: EnrollmentPlacement | null | undefined): string {
  if (!en) {
    return 'Class unknown';
  }
  const classPart =
    String(en.classSection || '').trim() ||
    [en.classValue, en.sectionValue]
      .map((p) => String(p || '').trim())
      .filter(Boolean)
      .join('-') ||
    'Class unknown';
  const session = String(en.academicSessionId || '').trim();
  return session ? `${classPart} · ${session}` : classPart;
}

export function enrollmentTransitionLabel(en: EnrollmentPlacement | null | undefined): string {
  if (!en) {
    return '— → —';
  }
  const from = String(en.fromClass || '').trim() || '—';
  const to = String(en.toClass || '').trim() || '—';
  return `${from} → ${to}`;
}
