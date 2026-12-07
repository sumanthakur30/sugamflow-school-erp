import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';

/**
 * Pure query merge for Module Workspace / legacy aliases (PRE-SHELL / D5a).
 * Fixed keys win so callers can force `tab` / `slot` even when the old URL carried another value.
 */
export function mergeWorkspaceQueryParams(
  inboundQuery: Record<string, string | string[] | undefined | null> | null | undefined,
  fixedQuery: Record<string, string> = {},
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(inboundQuery ?? {})) {
    if (value == null) continue;
    out[key] = Array.isArray(value) ? String(value[0] ?? '') : String(value);
  }
  return { ...out, ...fixedQuery };
}

/**
 * Send a legacy path into a Module Workspace (or any) URL while preserving the
 * inbound query string and merging fixed params (e.g. tab/slot).
 *
 * Example (Finance):
 *   canActivate: [featureGuard, workspaceRedirect('/admin/finance-workspace', { tab: 'dues' })]
 *
 * Example (future Students slot deep-link):
 *   workspaceRedirect('/admin/student-directory', { slot: 'list' })
 */
export function workspaceRedirect(
  commands: string | string[],
  fixedQuery: Record<string, string> = {},
): CanActivateFn {
  const path = Array.isArray(commands) ? commands : [commands];
  return (route): UrlTree =>
    inject(Router).createUrlTree(path, {
      queryParams: mergeWorkspaceQueryParams(
        route.queryParams as Record<string, string | string[] | undefined | null>,
        fixedQuery,
      ),
    });
}
