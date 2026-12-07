import type { SfCrumb } from '../ui/layout-primitives.component';
import {
  MODULE_WORKSPACE_SLOT_LABELS,
  MODULE_WORKSPACE_SLOT_ORDER,
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
  ModuleWorkspaceSlotId,
} from './module-workspace.types';

export interface VisibleModuleWorkspaceSlot {
  id: ModuleWorkspaceSlotId;
  label: string;
  items: ModuleWorkspaceLink[];
  /** First item — default landing for the slot strip. */
  primary: ModuleWorkspaceLink;
}

/** Drop empty slots and normalize labels / primary link (D2a / D6 / D7 / D8). */
export function visibleModuleWorkspaceSlots(
  slots: ModuleWorkspaceSlotDef[],
): VisibleModuleWorkspaceSlot[] {
  const byId = new Map(slots.map((slot) => [slot.id, slot]));
  const out: VisibleModuleWorkspaceSlot[] = [];
  for (const id of MODULE_WORKSPACE_SLOT_ORDER) {
    const slot = byId.get(id);
    if (!slot?.items?.length) continue;
    out.push({
      id,
      label: slot.label?.trim() || MODULE_WORKSPACE_SLOT_LABELS[id],
      items: slot.items,
      primary: slot.items[0],
    });
  }
  return out;
}

/** Resolve the active slot from a requested id; fall back to the first visible slot. */
export function resolveModuleWorkspaceSlot(
  slots: VisibleModuleWorkspaceSlot[],
  requested: string | null | undefined,
): VisibleModuleWorkspaceSlot | null {
  if (!slots.length) return null;
  return slots.find((slot) => slot.id === requested) ?? slots[0];
}

/**
 * Pick the best matching link for the current URL within a slot (exact path + query wins).
 * Nested detail routes still match the parent path prefix.
 */
export function resolveModuleWorkspaceLink(
  items: ModuleWorkspaceLink[],
  url: string,
): ModuleWorkspaceLink | null {
  if (!items.length) return null;
  const [path, query = ''] = url.split('#')[0].split('?');
  const params = new URLSearchParams(query);
  let best: { item: ModuleWorkspaceLink; score: number } | null = null;
  for (const item of items) {
    const exact = path === item.path;
    if (!exact && !path.startsWith(item.path + '/')) continue;
    const wanted = Object.entries(item.queryParams ?? {});
    if (exact && wanted.some(([key, value]) => params.get(key) !== value)) continue;
    const score = item.path.length * 10 + (exact ? 5 : 0) + (exact ? wanted.length : 0);
    if (!best || score > best.score) best = { item, score };
  }
  return best?.item ?? items[0];
}

/** Infer which visible slot owns the current URL (for deep-link entry). */
export function findModuleWorkspaceSlotForUrl(
  slots: VisibleModuleWorkspaceSlot[],
  url: string,
): VisibleModuleWorkspaceSlot | null {
  if (!slots.length) return null;
  let best: { slot: VisibleModuleWorkspaceSlot; score: number } | null = null;
  for (const slot of slots) {
    for (const item of slot.items) {
      const [path, query = ''] = url.split('#')[0].split('?');
      const params = new URLSearchParams(query);
      const exact = path === item.path;
      if (!exact && !path.startsWith(item.path + '/')) continue;
      const wanted = Object.entries(item.queryParams ?? {});
      if (exact && wanted.some(([key, value]) => params.get(key) !== value)) continue;
      const score = item.path.length * 10 + (exact ? 5 : 0) + (exact ? wanted.length : 0);
      if (!best || score > best.score) best = { slot, score };
    }
  }
  return best?.slot ?? slots[0];
}

export function isModuleWorkspaceLinkActive(
  url: string,
  link: Pick<ModuleWorkspaceLink, 'path' | 'queryParams'>,
): boolean {
  const [path, query = ''] = url.split('#')[0].split('?');
  if (path !== link.path && !path.startsWith(link.path + '/')) return false;
  const params = new URLSearchParams(query);
  const wanted = Object.entries(link.queryParams ?? {});
  if (path === link.path && wanted.some(([key, value]) => params.get(key) !== value)) {
    return false;
  }
  return true;
}

/** Shell / page breadcrumb convention: Module › Slot (rendered with existing crumb separators). */
export function moduleWorkspaceCrumbs(
  moduleLabel: string,
  slotLabel: string,
  modulePath?: string,
  moduleQueryParams?: Record<string, string>,
): SfCrumb[] {
  const crumbs: SfCrumb[] = [];
  if (moduleLabel) {
    crumbs.push({
      label: moduleLabel,
      link: modulePath,
      queryParams: moduleQueryParams,
    });
  }
  if (slotLabel) {
    crumbs.push({ label: slotLabel });
  }
  return crumbs;
}

/** Href string used by nav / hybrid sidebar matching. */
export function moduleWorkspaceHref(link: Pick<ModuleWorkspaceLink, 'path' | 'queryParams'>): string {
  const entries = Object.entries(link.queryParams ?? {});
  if (!entries.length) return link.path;
  const q = new URLSearchParams();
  for (const [key, value] of entries) q.set(key, value);
  return `${link.path}?${q.toString()}`;
}
