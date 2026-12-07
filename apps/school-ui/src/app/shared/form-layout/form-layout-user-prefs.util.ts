import { EffectiveFormTab } from './form-layout-config.models';

/** Visible tabs ordered by sequence (mandatory always shown). */
export function visiblePrefTabs(tabs: EffectiveFormTab[] | null | undefined): EffectiveFormTab[] {
  return (tabs || [])
    .filter((t) => t.mandatory || t.visible !== false)
    .slice()
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
}

/** 1-based wizard step for a registry tab key; falls back to 1 when missing/hidden. */
export function stepFromTabKey(
  tabs: EffectiveFormTab[] | null | undefined,
  tabKey: string | null | undefined,
): number {
  const visible = visiblePrefTabs(tabs);
  if (!visible.length) return 1;
  if (!tabKey) return 1;
  const idx = visible.findIndex((t) => t.key === tabKey);
  return idx >= 0 ? idx + 1 : 1;
}

/** Registry tab key for a 1-based wizard step. */
export function tabKeyFromStep(
  tabs: EffectiveFormTab[] | null | undefined,
  step: number,
): string | null {
  const visible = visiblePrefTabs(tabs);
  if (!visible.length) return null;
  const idx = Math.max(0, Math.min(visible.length, step) - 1);
  return visible[idx]?.key ?? null;
}

/** 0-based section index matching a tab key (section id === tab key or first sectionIds). */
export function sectionIndexFromTabKey(
  sectionIds: Array<string | undefined | null>,
  tabKey: string | null | undefined,
  tabs?: EffectiveFormTab[] | null,
): number {
  if (!tabKey || !sectionIds.length) return 0;
  const direct = sectionIds.findIndex((id) => id === tabKey);
  if (direct >= 0) return direct;
  const tab = (tabs || []).find((t) => t.key === tabKey);
  const mapped = tab?.sectionIds?.[0];
  if (mapped) {
    const viaSection = sectionIds.findIndex((id) => id === mapped);
    if (viaSection >= 0) return viaSection;
  }
  return 0;
}

/** Resolve tab key from a visible section id using registry sectionIds. */
export function tabKeyFromSectionId(
  sectionId: string | null | undefined,
  tabs: EffectiveFormTab[] | null | undefined,
): string | null {
  if (!sectionId) return null;
  const visible = visiblePrefTabs(tabs);
  const hit = visible.find(
    (t) => t.key === sectionId || (t.sectionIds || []).includes(sectionId),
  );
  return hit?.key ?? null;
}
