import {
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  FormLayoutMode,
} from '../../shared/dynamic-form';
import {
  DEFAULT_ADMISSION_LAYOUT_TABS,
  EffectiveFormLayout,
  EffectiveFormTab,
} from '../../shared/form-layout/form-layout-config.models';

/** Visible layout tabs (mandatory always kept). Fail-soft to seeded defaults. */
export function visibleAdmissionTabs(
  effective: EffectiveFormLayout | null | undefined,
): EffectiveFormTab[] {
  const tabs = effective?.tabs?.length ? effective.tabs : DEFAULT_ADMISSION_LAYOUT_TABS;
  return [...tabs]
    .filter((t) => t && (t.mandatory || t.visible !== false))
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
}

/**
 * Apply effective form-layout to an Admission Application definition.
 * Stamps TABS (D5) with one engine section per visible tab (tab→many Form Builder sections).
 * Fail-soft: missing/empty layout leaves the Form Builder definition unchanged.
 */
export function applyAdmissionFormLayout(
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

  const tabs = visibleAdmissionTabs(effective);
  const layoutMode = normalizeLayoutMode(effective.layoutMode);
  const sections = tabs
    .map((tab) => mergeSectionsForTab(tab.key, tab.label || tab.key, tab.sectionIds ?? [], byId))
    .filter(Boolean) as DynamicFormSection[];

  if (!sections.length) {
    return definition;
  }

  return {
    ...definition,
    layoutMode: layoutMode === 'WIZARD_STEPS' ? 'WIZARD_STEPS' : layoutMode === 'SINGLE' ? 'SINGLE' : 'TABS',
    sections,
  };
}

/**
 * Whether host chrome (paper / class_picker) should render for the current layout.
 * Fail-soft to visible when layout is unavailable. Hidden tabs drop their chrome keys.
 */
export function admissionHostChromeVisible(
  chromeKey: string,
  effective: EffectiveFormLayout | null | undefined,
): boolean {
  if (!effective?.tabs?.length) {
    return true;
  }
  const visible = visibleAdmissionTabs(effective);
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
