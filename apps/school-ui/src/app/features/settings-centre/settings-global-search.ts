import { SETTINGS_CATEGORIES } from './settings-categories';
import { AccessContext, canOpenCategoryPage, canOpenPage, visibleAreas } from './settings-access';
import { SettingFieldDef } from './settings-form.util';
import {
  SettingsPageDef,
  areaOfPage,
  areaUrl,
  allPages,
  pagesForHref,
} from './settings-registry';

export type GlobalHitKind = 'area' | 'page' | 'setting';

export interface GlobalSearchHit {
  id: string;
  kind: GlobalHitKind;
  label: string;
  detail: string;
  /** "Area > Page" trail shown under the label. */
  trail: string;
  /** Existing route to open. */
  route: string;
  /** In-page anchor (the id of a setting's input in the Settings Centre). */
  fragment?: string;
  score: number;
}

/** Business words people type that are not in the labels. One entry per concept, no values. */
const SYNONYMS: Record<string, string> = {
  fine: 'late fee',
  penalty: 'late fee',
  tc: 'transfer certificate',
  logo: 'branding',
  grade: 'class',
  password: 'staff access',
  login: 'staff access',
  holiday: 'calendar',
  sms: 'notification',
  whatsapp: 'notification',
};

function scoreText(token: string, label: string, extra: string): number {
  const l = label.toLowerCase();
  if (l === token) return 100;
  if (l.startsWith(token)) return 80;
  if (l.split(/[\s/&()-]+/).some((w) => w.startsWith(token))) return 60;
  if (l.includes(token)) return 40;
  if (extra.toLowerCase().includes(token)) return 20;
  return 0;
}

/**
 * Every word must match somewhere; the score is the average of the per-word scores, with a bonus
 * when the whole phrase is in the label. Zero means no match.
 */
export function scoreQuery(query: string, label: string, extra: string): number {
  const phrase = query.trim().toLowerCase();
  const tokens = phrase.split(/\s+/).filter(Boolean);
  if (!tokens.length) return 0;
  let total = 0;
  for (const token of tokens) {
    let s = scoreText(token, label, extra);
    if (!s && SYNONYMS[token]) {
      s = Math.min(scoreText(SYNONYMS[token], label, extra), 40);
    }
    if (!s) return 0;
    total += s;
  }
  let score = total / tokens.length;
  if (tokens.length > 1 && label.toLowerCase().includes(phrase)) {
    score += 20;
  }
  return score;
}

export interface SearchData {
  /** Typed settings by Centre category key, from `GET /api/config/settings/categories`. */
  fieldsByCategory: Record<string, SettingFieldDef[]>;
}

/**
 * Searches areas, pages and typed settings, and returns only what the person may open.
 * Technical keys and raw module documents are deliberately not indexed in this slice.
 */
export function searchGlobal(
  query: string,
  ctx: AccessContext,
  data: SearchData = { fieldsByCategory: {} },
  limit = 30,
): GlobalSearchHit[] {
  if (!query.trim()) {
    return [];
  }
  const hits: GlobalSearchHit[] = [];

  for (const area of visibleAreas(ctx)) {
    const s = scoreQuery(query, area.title, `${area.description} ${area.pages.map((p) => p.title).join(' ')}`);
    if (s) {
      hits.push({
        id: `area:${area.slug}`,
        kind: 'area',
        label: area.title,
        detail: area.description,
        trail: 'Settings area',
        route: areaUrl(area.slug),
        score: s + 10,
      });
    }
    for (const page of area.pages) {
      if (!canOpenPage(page, ctx)) continue;
      const ps = scoreQuery(query, page.title, `${page.description} ${page.keywords}`);
      if (ps) {
        hits.push({
          id: `page:${page.id}`,
          kind: 'page',
          label: page.title,
          detail: page.description,
          trail: `${area.title} › ${page.title}`,
          route: page.route,
          score: ps + 5,
        });
      }
    }
  }

  for (const cat of SETTINGS_CATEGORIES) {
    if (!canOpenCategoryPage(cat.key, ctx)) continue;
    const page = allPages().find((p) => p.categoryKey === cat.key);
    const area = page ? areaOfPage(page.id) : undefined;
    for (const f of data.fieldsByCategory[cat.key] ?? []) {
      const s = scoreQuery(query, f.label, `${f.description ?? ''} ${f.group ?? ''}`);
      if (!s) continue;
      hits.push({
        id: `setting:${f.moduleKey}.${f.key}:${cat.key}`,
        kind: 'setting',
        label: f.label,
        detail: f.description ?? '',
        trail: `${area?.title ?? 'Settings'} › ${cat.title}`,
        route: `/admin/settings/${cat.key}`,
        fragment: `${f.moduleKey}-${f.key}`,
        score: s,
      });
    }
  }

  const seen = new Set<string>();
  return hits
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .filter((h) => {
      const key = `${h.kind}|${h.route}|${h.fragment ?? ''}|${h.label}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

/** Full URL for a hit, including the in-page anchor when there is one. */
export function hitUrl(hit: GlobalSearchHit): string {
  return hit.fragment ? `${hit.route}#${hit.fragment}` : hit.route;
}

/**
 * Recent routes (as recorded by the shell) that map to a page the person may still open,
 * newest first, without duplicates.
 */
export function recentPages(recentHrefs: string[], ctx: AccessContext, limit = 4): SettingsPageDef[] {
  const out: SettingsPageDef[] = [];
  for (const href of recentHrefs) {
    for (const page of pagesForHref(href)) {
      if (out.some((p) => p.id === page.id) || !canOpenPage(page, ctx)) continue;
      out.push(page);
      break;
    }
    if (out.length >= limit) break;
  }
  return out;
}
