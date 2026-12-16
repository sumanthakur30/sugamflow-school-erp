import { pageForCategory, scopeLabel } from './settings-registry';

/**
 * One plain sentence about where a category's values apply. The registry's scope (from the audit)
 * is used when the category has a page there; otherwise the category's own ORG / BRANCH tag.
 */
export function categoryScopeSentence(categoryKey: string, categoryScope: string, prefix = 'Applies to'): string {
  const page = pageForCategory(categoryKey);
  if (page) {
    return `${prefix}: ${scopeLabel(page.scope)}`;
  }
  const raw = categoryScope === 'BRANCH' ? 'this campus' : categoryScope === 'ORG' ? 'the whole school' : categoryScope;
  return raw ? `${prefix}: ${raw}` : '';
}
