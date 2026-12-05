/** Format academic session keys like `2025-26` for desk columns. */
export function formatAcademicSessionLabel(raw: string | null | undefined): string {
  const key = String(raw || '').trim();
  if (!key) {
    return '—';
  }
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (m) {
    const start = Number(m[1]);
    const endShort = Number(m[2]);
    if (endShort === (start + 1) % 100) {
      return `${start} - ${start + 1}`;
    }
    const century = Math.floor(start / 100) * 100;
    return `${start} - ${century + endShort}`;
  }
  return key;
}
