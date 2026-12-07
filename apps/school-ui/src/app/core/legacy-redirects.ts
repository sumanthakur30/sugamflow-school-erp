import { inject } from '@angular/core';
import { CanActivateFn, Route, Router, UrlMatchResult, UrlSegment, UrlTree } from '@angular/router';
import { UnknownRouteComponent } from './unknown-route.component';
import { repairEncodedQuery } from './legacy-url.util';
import { workspaceRedirect } from './workspace-redirect';
import { FINANCE_WORKSPACE_ALIASES, LEGACY_PATH_REDIRECTS } from './legacy-redirects.catalog';

export { FINANCE_WORKSPACE_ALIASES, LEGACY_PATH_REDIRECTS } from './legacy-redirects.catalog';

/**
 * Old menu links put the query string inside the path, so the browser asked for
 * `/admin/reports%3Ftemplate%3Did_card`. Angular decodes that into a segment containing `?`.
 */
export function encodedQueryMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  return segments.some((segment) => segment.path.includes('?')) ? { consumed: segments } : null;
}

export const encodedQueryRedirectGuard: CanActivateFn = (route): UrlTree => {
  const router = inject(Router);
  const target = repairEncodedQuery(
    route.url.map((segment) => segment.path),
    route.queryParams as Record<string, string>,
  );
  return router.parseUrl(target);
};

/** Send old finance URLs into the unified workspace tab (keep id/new/admissionNo). */
export function financeWorkspaceRedirect(tab: string): CanActivateFn {
  return workspaceRedirect('/admin/finance-workspace', { tab });
}

/**
 * Backward-compatible aliases. Only aliases whose target page exists today are listed;
 * Angular keeps the query string on `redirectTo`.
 * Path redirects stay aligned with {@link LEGACY_PATH_REDIRECTS}.
 */
export const LEGACY_REDIRECTS: Route[] = [
  ...LEGACY_PATH_REDIRECTS.map((entry) => ({
    path: entry.path,
    redirectTo: entry.redirectTo,
    pathMatch: 'full' as const,
  })),
  {
    matcher: encodedQueryMatcher,
    canActivate: [encodedQueryRedirectGuard],
    component: UnknownRouteComponent,
  },
];

/** @deprecated Prefer {@link LEGACY_PATH_REDIRECTS}; kept for call-site clarity. */
export function legacyPathRedirects(): Array<{ path: string; redirectTo: string }> {
  return [...LEGACY_PATH_REDIRECTS];
}

/** Convenience for app.routes — same rows as {@link FINANCE_WORKSPACE_ALIASES}. */
export function financeWorkspaceAliasTabs(): ReadonlyArray<{ path: string; tab: string }> {
  return FINANCE_WORKSPACE_ALIASES;
}
