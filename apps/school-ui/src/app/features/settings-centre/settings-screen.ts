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
