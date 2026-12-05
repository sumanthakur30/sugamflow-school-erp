/** Pure helpers for SPM-7 Migrations register display. */

export function formatMigrationDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function migrationActorLabel(row?: { actorLabel?: string | null } | null): string {
  const label = row?.actorLabel?.trim();
  return label || '—';
}

export function migrationPathSummary(row: {
  fromClasses?: string;
  fromSections?: string;
  toClasses?: string;
  toSections?: string;
}): string {
  const from = [row.fromClasses, row.fromSections].filter((p) => !!p?.trim()).join(' / ') || '—';
  const to = [row.toClasses, row.toSections].filter((p) => !!p?.trim()).join(' / ') || '—';
  return `${from} → ${to}`;
}
