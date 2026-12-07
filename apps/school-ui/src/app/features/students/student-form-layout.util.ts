import {
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  FormLayoutMode,
} from '../../shared/dynamic-form';
import {
  DEFAULT_ADMIT_LAYOUT_TABS,
  EffectiveFormLayout,
  EffectiveFormTab,
} from '../../shared/form-layout/form-layout-config.models';
import { AdmitMode, AdmitSection, WIZARD_STEPS } from './student-wizard.util';

export interface AdmitWizardStepView {
  step: number;
  key: string;
  label: string;
  hint: string;
  sectionIds: string[];
}

/** Visible tabs ordered by sequence (mandatory always kept). */
export function visibleFormTabs(effective: EffectiveFormLayout | null | undefined): EffectiveFormTab[] {
  const tabs = effective?.tabs?.length ? effective.tabs : DEFAULT_ADMIT_LAYOUT_TABS;
  return [...tabs]
    .filter((t) => t && (t.mandatory || t.visible !== false))
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
}

export function resolveAdmitWizardSteps(
  effective: EffectiveFormLayout | null | undefined,
): AdmitWizardStepView[] {
  const tabs = visibleFormTabs(effective);
  if (!tabs.length) {
    return WIZARD_STEPS.map((s, i) => ({
      step: s.step,
      key: `step_${s.step}`,
      label: s.label,
      hint: s.hint,
      sectionIds: DEFAULT_ADMIT_LAYOUT_TABS[i]?.sectionIds ?? [],
    }));
  }
  return tabs.map((tab, index) => ({
    step: index + 1,
    key: tab.key,
    label: tab.label || `Tab ${index + 1}`,
    hint: tab.hint || '',
    sectionIds: [...(tab.sectionIds ?? [])],
  }));
}

export function sectionVisibleForAdmitLayout(
  mode: AdmitMode,
  step: number,
  section: AdmitSection,
  effective: EffectiveFormLayout | null | undefined,
): boolean {
  if (mode === 'full') return true;
  if (mode === 'quick') return false;
  const steps = resolveAdmitWizardSteps(effective);
  const current = steps.find((s) => s.step === step) ?? steps[0];
  return !!current?.sectionIds.includes(section);
}

/**
 * Apply effective layout to a full (unfiltered) admit definition.
 * - wizard: SINGLE + active tab sections merged under tab title
 * - full: TABS (D5) with one engine section per visible tab
 * - quick / missing config: unchanged
 */
export function applyAdmitFormLayout(
  definition: DynamicFormDefinition,
  mode: AdmitMode,
  step: number,
  effective: EffectiveFormLayout | null | undefined,
): DynamicFormDefinition {
  if (!definition?.sections?.length || mode === 'quick') {
    return definition;
  }
  if (!effective?.tabs?.length) {
    return definition;
  }

  const byId = new Map<string, DynamicFormSection>();
  for (const section of definition.sections) {
    if (section?.id) byId.set(section.id, section);
  }

  const tabs = visibleFormTabs(effective);
  const layoutMode = normalizeLayoutMode(effective.layoutMode);

  if (mode === 'wizard') {
    const steps = resolveAdmitWizardSteps(effective);
    const current = steps.find((s) => s.step === step) ?? steps[0];
    const engineIds = (current?.sectionIds ?? []).filter((id) => id !== 'custom' && id !== 'fees');
    const sections = mergeSectionsForTab(
      current?.key || 'tab',
      current?.label || 'Step',
      engineIds,
      byId,
    );
    return {
      ...definition,
      layoutMode: 'SINGLE',
      sections,
    };
  }

  const sections = tabs
    .map((tab) => {
      const engineIds = (tab.sectionIds ?? []).filter((id) => id !== 'custom' && id !== 'fees');
      const merged = mergeSectionsForTab(tab.key, tab.label || tab.key, engineIds, byId);
      return merged[0];
    })
    .filter(Boolean) as DynamicFormSection[];

  return {
    ...definition,
    layoutMode: layoutMode === 'WIZARD_STEPS' ? 'WIZARD_STEPS' : 'TABS',
    sections,
  };
}

function mergeSectionsForTab(
  tabKey: string,
  tabLabel: string,
  sectionIds: string[],
  byId: Map<string, DynamicFormSection>,
): DynamicFormSection[] {
  const fields: DynamicFormField[] = [];
  for (const id of sectionIds) {
    const section = byId.get(id);
    if (section?.fields?.length) {
      fields.push(...section.fields);
    }
  }
  if (!fields.length) {
    return [];
  }
  return [{ id: tabKey, title: tabLabel, fields }];
}

function normalizeLayoutMode(raw: string | undefined | null): FormLayoutMode {
  const mode = (raw || 'TABS').toUpperCase();
  if (mode === 'SINGLE' || mode === 'WIZARD_STEPS' || mode === 'TABS') {
    return mode;
  }
  return 'TABS';
}
