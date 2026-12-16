import { GlobalSearchHit, hitUrl } from './settings-global-search';
import { SettingsSearchResult } from '../../shared/settings';

const KIND_LABEL: Record<GlobalSearchHit['kind'], string> = {
  area: 'Area',
  page: 'Page',
  setting: 'Setting',
};

/** Maps global search hits to the rows the shared search box renders. */
export function toSearchResults(hits: GlobalSearchHit[]): SettingsSearchResult[] {
  return hits.map((h) => ({
    id: h.id + (h.fragment ? `#${h.fragment}` : ''),
    label: h.label,
    detail: h.detail,
    trail: h.trail,
    kindLabel: KIND_LABEL[h.kind],
  }));
}

/** Finds the URL of the hit behind a search row. */
export function urlForResult(hits: GlobalSearchHit[], result: SettingsSearchResult): string | null {
  const hit = hits.find((h) => h.id + (h.fragment ? `#${h.fragment}` : '') === result.id);
  return hit ? hitUrl(hit) : null;
}
