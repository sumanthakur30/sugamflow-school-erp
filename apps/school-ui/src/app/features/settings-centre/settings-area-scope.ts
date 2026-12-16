import { SettingsPageDef, scopeLabel } from './settings-registry';

/** One phrase for a card that groups pages: the shared scope when all agree, else "Varies by page". */
export function areaScopeLabel(pages: SettingsPageDef[]): string {
  const scopes = new Set(pages.map((p) => p.scope));
  if (scopes.size === 1) {
    return scopeLabel([...scopes][0]);
  }
  return scopes.size > 1 ? 'Varies by page' : '';
}
