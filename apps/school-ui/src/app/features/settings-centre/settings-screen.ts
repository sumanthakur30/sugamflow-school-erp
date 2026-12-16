import { findPage } from './settings-registry';

/**
 * Helpers for standalone settings screens that adopt the standard page chrome (context bar and
 * save bar). Pure, so they are unit tested.
 */

/** One sentence under the context bar saying where a save lands, from the registry's scope model. */
export function screenScopeHint(pageId: string, campus: string, session: string): string {
  const page = findPage(pageId);
  switch (page?.scope) {
    case 'campus-session':
      return `Saved for ${campus}, ${session}.`;
    case 'campus':
      return `Saved for ${campus} only. Other campuses have their own copy.`;
    case 'school':
      return 'Applies to the whole school.';
    case 'layered':
      return 'Applies at the level you choose on this screen.';
    default:
      return '';
  }
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

/** Top-level keys whose value differs between what was loaded and what is on screen. */
export function changedFormKeys(stored: object | null | undefined, current: object | null | undefined): string[] {
  const a = (stored ?? {}) as Record<string, unknown>;
  const b = (current ?? {}) as Record<string, unknown>;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => canonical(a[k]) !== canonical(b[k]));
}

export type SaveResult = { ok: boolean; message: string };

/** One status line for a save bar that saved several independent parts: what saved, then what did not. */
export function summariseSaveResults(results: SaveResult[]): { message: string; error: string } {
  const ok = results.filter((r) => r.ok).map((r) => r.message);
  const failed = results.filter((r) => !r.ok).map((r) => r.message);
  return { message: ok.join(' '), error: failed.length ? [...ok, ...failed].join(' ') : '' };
}

/** Items present in one list and not the other, so "3 unsaved changes" means three switches flipped. */
export function listDifferenceCount(stored: string[], current: string[]): number {
  const a = new Set(stored.map((s) => s.toUpperCase()));
  const b = new Set(current.map((s) => s.toUpperCase()));
  let n = 0;
  for (const x of a) if (!b.has(x)) n++;
  for (const x of b) if (!a.has(x)) n++;
  return n;
}

/** Dotted paths of every leaf value that differs, for nested documents such as a theme. */
export function changedPaths(stored: unknown, current: unknown, prefix = ''): string[] {
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  if (isObj(stored) || isObj(current)) {
    const a = isObj(stored) ? stored : {};
    const b = isObj(current) ? current : {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].flatMap((k) => changedPaths(a[k], b[k], prefix ? `${prefix}.${k}` : k));
  }
  return canonical(stored) === canonical(current) ? [] : [prefix];
}
