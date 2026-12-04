/** Rebuilds `/a/b?x=1` from path segments that swallowed the query string, keeping any real query params. */
export function repairEncodedQuery(segments: string[], existing: Record<string, string>): string {
  const raw = segments.join('/');
  const index = raw.indexOf('?');
  if (index < 0) return '/' + raw;
  const merged = new URLSearchParams(raw.slice(index + 1));
  for (const [key, value] of Object.entries(existing)) {
    if (!merged.has(key)) merged.set(key, value);
  }
  const query = merged.toString();
  return '/' + raw.slice(0, index) + (query ? `?${query}` : '');
}
