import { inject } from '@angular/core';
import { CanActivateFn, Route, Router, UrlMatchResult, UrlSegment, UrlTree } from '@angular/router';
import { UnknownRouteComponent } from './unknown-route.component';
import { repairEncodedQuery } from './legacy-url.util';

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
  return (route) =>
    inject(Router).createUrlTree(['/admin/finance-workspace'], {
      queryParams: { ...route.queryParams, tab },
    });
}

/**
 * Backward-compatible aliases. Only aliases whose target page exists today are listed;
 * Angular keeps the query string on `redirectTo`.
 */
export const LEGACY_REDIRECTS: Route[] = [
  { path: 'admin/fee-counter', redirectTo: 'admin/finance-workspace', pathMatch: 'full' },
  { path: 'admin/exam-bulk', redirectTo: 'admin/exam', pathMatch: 'full' },
  { path: 'admin/transport-desk', redirectTo: 'admin/transport', pathMatch: 'full' },
  {
    matcher: encodedQueryMatcher,
    canActivate: [encodedQueryRedirectGuard],
    component: UnknownRouteComponent,
  },
];
