/**
 * Decides whether `/admin/settings` shows the new landing page or the classic hub.
 * `?legacy=1` always wins (support and rollback), `?v2=1` forces the new page while the build
 * constant is still off, otherwise the build constant decides.
 */
export function useNewSettingsLanding(
  buildFlag: boolean,
  query: { get(name: string): string | null },
): boolean {
  if (query.get('legacy') === '1') {
    return false;
  }
  if (query.get('v2') === '1') {
    return true;
  }
  return buildFlag;
}

/**
 * Keeps a chosen layout (`?legacy=1` or `?v2=1`) when moving between category pages, so the page
 * does not switch layout half way through a session. Other URLs are returned unchanged.
 */
export function carryLayoutQuery(url: string, query: { get(name: string): string | null }): string {
  if (!url.startsWith('/admin/settings/')) {
    return url;
  }
  const carry = ['legacy', 'v2'].filter((k) => query.get(k) === '1');
  if (!carry.length) {
    return url;
  }
  const [path, hash] = url.split('#');
  const joined = path.includes('?') ? '&' : '?';
  return `${path}${joined}${carry.map((k) => `${k}=1`).join('&')}${hash ? `#${hash}` : ''}`;
}
