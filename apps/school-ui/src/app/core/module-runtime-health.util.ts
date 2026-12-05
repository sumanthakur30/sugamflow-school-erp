/**
 * Admin desk paths gated by bootstrap health (D7 hide-on-fail).
 * Keys are nav / deep-link paths; values are bootstrap probe URLs.
 */
export const RUNTIME_NAV_BOOTSTRAP: Readonly<Record<string, string>> = {
  '/admin/library': '/api/library/bootstrap',
  '/admin/hostel': '/api/hostel/bootstrap',
};

export function bootstrapPathForNav(navPath: string): string | undefined {
  const base = (navPath || '').split('?')[0];
  return RUNTIME_NAV_BOOTSTRAP[base];
}

/** Pure helper for nav/settings filters (unit-testable without Angular DI). */
export function isNavPathUnhealthyIn(
  navPath: string,
  unhealthyBootstrapPaths: ReadonlySet<string>,
): boolean {
  const bootstrapPath = bootstrapPathForNav(navPath);
  return !!bootstrapPath && unhealthyBootstrapPaths.has(bootstrapPath);
}
