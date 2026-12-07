import {
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  FormLayoutMode,
} from '../../shared/dynamic-form';
import {
  DEFAULT_STUDENT_MASTER_LAYOUT_TABS,
  EffectiveFormLayout,
  EffectiveFormTab,
} from '../../shared/form-layout/form-layout-config.models';

/** Visible Student Master tabs (mandatory always kept). Fail-soft to seeded defaults. */
export function visibleStudentMasterTabs(
  effective: EffectiveFormLayout | null | undefined,
): EffectiveFormTab[] {
  const tabs = effective?.tabs?.length ? effective.tabs : DEFAULT_STUDENT_MASTER_LAYOUT_TABS;
  return [...tabs]
    .filter((t) => t && (t.mandatory || t.visible !== false))
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
}

/**
 * Apply effective form-layout to a Student Master edit definition.
 * Stamps TABS with one engine section per visible tab (D5 / D8 — layout wins).
 * Fail-soft: missing/empty layout leaves the built runtime definition unchanged.
 */
export function applyStudentMasterFormLayout(
  definition: DynamicFormDefinition,
  effective: EffectiveFormLayout | null | undefined,
): DynamicFormDefinition {
  if (!definition?.sections?.length) {
    return definition;
  }
  if (!effective?.tabs?.length) {
    return definition;
  }

  const byId = new Map<string, DynamicFormSection>();
  for (const section of definition.sections) {
    if (section?.id) byId.set(section.id, section);
  }

  const tabs = visibleStudentMasterTabs(effective);
  const layoutMode = normalizeLayoutMode(effective.layoutMode);
  const sections = tabs
    .map((tab) => mergeSectionsForTab(tab.key, tab.label || tab.key, tab.sectionIds ?? [], byId))
    .filter(Boolean) as DynamicFormSection[];

  if (!sections.length) {
    return definition;
  }

  return {
    ...definition,
    layoutMode:
      layoutMode === 'WIZARD_STEPS' ? 'WIZARD_STEPS' : layoutMode === 'SINGLE' ? 'SINGLE' : 'TABS',
    sections,
  };
}

/**
 * Host chrome visibility for Student Master (house / class_picker).
 * Fail-soft to visible when layout is unavailable. Hidden tabs drop their chrome keys.
 * Form-level house chrome stays visible unless a tab exclusively owns it and that tab is hidden.
 */
export function studentMasterHostChromeVisible(
  chromeKey: string,
  effective: EffectiveFormLayout | null | undefined,
): boolean {
  if (!effective?.tabs?.length) {
    return true;
  }
  const visible = visibleStudentMasterTabs(effective);
  if (visible.some((tab) => tabHostChrome(tab).includes(chromeKey))) {
    return true;
  }
  const claimedByAnyTab = (effective.tabs || []).some((tab) =>
    tabHostChrome(tab).includes(chromeKey),
  );
  if (claimedByAnyTab) {
    return false;
  }
  const formChrome = effective.hostChrome || [];
  if (!formChrome.length) {
    return true;
  }
  return formChrome.includes(chromeKey);
}

function tabHostChrome(tab: EffectiveFormTab): string[] {
  const raw = tab.payload?.['hostChrome'];
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item)).filter(Boolean);
}

function mergeSectionsForTab(
  tabKey: string,
  tabLabel: string,
  sectionIds: string[],
  byId: Map<string, DynamicFormSection>,
): DynamicFormSection | null {
  const fields: DynamicFormField[] = [];
  for (const id of sectionIds) {
    const section = byId.get(id);
    if (section?.fields?.length) {
      fields.push(...section.fields);
    }
  }
  if (!fields.length) {
    return null;
  }
  return { id: tabKey, title: tabLabel, fields };
}

function normalizeLayoutMode(raw: string | undefined | null): FormLayoutMode {
  const mode = (raw || 'TABS').toUpperCase();
  if (mode === 'SINGLE' || mode === 'WIZARD_STEPS' || mode === 'TABS') {
    return mode;
  }
  return 'TABS';
}
