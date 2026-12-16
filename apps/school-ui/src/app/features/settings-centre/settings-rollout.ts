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
