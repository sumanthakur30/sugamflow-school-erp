import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ROLE_SETS from '../../core/route-roles';
import { SETTINGS_AREAS, SettingsPageDef, allPages } from './settings-registry';

/**
 * The registry mirrors the route guards in `app.routes.ts` so the landing page never offers a link
 * the guard would refuse, and never hides one it would allow. This reads the routes file as text
 * and fails when the two drift apart.
 */
const ROUTES_SRC = readFileSync(join(process.cwd(), 'src/app/app.routes.ts'), 'utf8');

interface RouteGuardInfo {
  roles?: string[];
  permissions?: string[];
  feature?: string;
  any?: boolean;
}

function readExpression(text: string, from: number): string {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (ch === '[' || ch === '{' || ch === '(') depth++;
    if (ch === ']' || ch === '}' || ch === ')') {
      if (depth === 0) return text.slice(from, i).trim();
      depth--;
    }
    if (ch === ',' && depth === 0) return text.slice(from, i).trim();
  }
  return text.slice(from).trim();
}

function evaluateRoles(expression: string): string[] {
  const names = Object.keys(ROLE_SETS);
  return new Function(...names, `return ${expression};`)(...names.map((n) => (ROLE_SETS as any)[n]));
}

function guardOf(path: string): RouteGuardInfo | null {
  const at = ROUTES_SRC.indexOf(`path: '${path}'`);
  if (at < 0) return null;
  const end = ROUTES_SRC.indexOf('\n      {', at);
  const block = ROUTES_SRC.slice(at, end < 0 ? undefined : end);
  if (block.includes('...financeAlias(')) {
    return { feature: 'FEATURE_FEE' };
  }
  const dataAt = block.indexOf('data: {');
  const info: RouteGuardInfo = {};
  if (dataAt < 0) return info;
  const data = block.slice(dataAt + 'data: {'.length);
  const field = (name: string): string | null => {
    const m = new RegExp(`(?:^|[\\s,{])${name}:\\s*`).exec(data);
    return m ? readExpression(data, m.index + m[0].length) : null;
  };
  const roles = field('roles');
  const permissions = field('permissions');
  const feature = field('feature');
  if (roles) info.roles = evaluateRoles(roles);
  if (permissions) info.permissions = evaluateRoles(permissions);
  if (feature) info.feature = feature.replace(/['"]/g, '');
  if (field('access') === "'any'") info.any = true;
  return info;
}

const sorted = (list: readonly string[] | undefined) => [...(list ?? [])].sort();

function standalonePages(): SettingsPageDef[] {
  return allPages().filter((p) => !p.categoryKey);
}

describe('settings registry vs app.routes.ts', () => {
  it('has a route entry for every standalone registry page', () => {
    for (const page of standalonePages()) {
      expect(`${page.id}:${guardOf(routePathCase(page.route)) !== null}`).toBe(`${page.id}:true`);
    }
  });

  it('mirrors the plan flag of each route', () => {
    for (const page of standalonePages()) {
      const route = guardOf(routePathCase(page.route))!;
      expect(`${page.id}:${page.access?.feature ?? ''}`).toBe(`${page.id}:${route.feature ?? ''}`);
    }
  });

  it('mirrors the roles of each route (or is a documented subset of them)', () => {
    for (const page of standalonePages()) {
      const route = guardOf(routePathCase(page.route))!;
      const pageRoles = sorted(page.access?.roles);
      const routeRoles = sorted(route.roles);
      if (page.narrowerThanRoute) {
        for (const r of pageRoles) {
          expect(`${page.id}:${r}:${routeRoles.includes(r)}`).toBe(`${page.id}:${r}:true`);
        }
      } else {
        expect(`${page.id}:${pageRoles.join(',')}`).toBe(`${page.id}:${routeRoles.join(',')}`);
      }
    }
  });

  it('mirrors the permission codes and the any-of rule of each route', () => {
    for (const page of standalonePages()) {
      const route = guardOf(routePathCase(page.route))!;
      expect(`${page.id}:${sorted(page.access?.permissions).join(',')}`).toBe(
        `${page.id}:${sorted(route.permissions).join(',')}`,
      );
      expect(`${page.id}:${!!page.access?.any}`).toBe(`${page.id}:${!!route.any}`);
    }
  });

  it('serves every category page through the one guarded category route', () => {
    const route = guardOf('admin/settings/:category')!;
    expect(sorted(route.roles)).toEqual(sorted(ROLE_SETS.SETTINGS_VIEW_ROLES));
    const area = guardOf('admin/settings/areas/:area')!;
    expect(sorted(area.roles)).toEqual(sorted(ROLE_SETS.SETTINGS_VIEW_ROLES));
  });

  it('keeps the areas route before the category route so "areas" is not read as a category', () => {
    expect(ROUTES_SRC.indexOf("path: 'admin/settings/areas/:area'") < ROUTES_SRC.indexOf("path: 'admin/settings/:category'")).toBe(true);
    expect(SETTINGS_AREAS.length).toBe(13);
  });
});

/** Route path as written in `app.routes.ts`: no leading slash, no query, original case. */
function routePathCase(route: string): string {
  return route.split('#')[0].split('?')[0].replace(/^\//, '');
}
