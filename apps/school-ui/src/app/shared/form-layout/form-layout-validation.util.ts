import {
  DynamicAnswers,
  DynamicFormDefinition,
} from '../dynamic-form/dynamic-form.models';
import { flattenFields, validateAnswers } from '../dynamic-form/dynamic-form-validators';
import { formVisibilityRules } from '../dynamic-form/dynamic-form-visibility';
import { EffectiveFormLayout, EffectiveFormTab } from './form-layout-config.models';

/**
 * D10 — Hide tab ≠ skip validation.
 * Validate against the full (pre-layout) definition so mandatory fields on UI-hidden
 * tabs still fail submit. Show-when remains the only skip path.
 */
export function validateFullFormDefinition(
  fullDefinition: DynamicFormDefinition | null | undefined,
  answers: DynamicAnswers,
): Record<string, string> {
  if (!fullDefinition?.sections?.length) return {};
  return validateAnswers(flattenFields(fullDefinition.sections), answers, {
    formRules: formVisibilityRules(fullDefinition),
    respectVisibility: true,
  });
}

/** Section ids owned by tabs that are UI-hidden (non-mandatory + visible=false). */
export function hiddenTabSectionIds(
  effective: EffectiveFormLayout | null | undefined,
): string[] {
  const tabs = effective?.tabs || [];
  const out: string[] = [];
  for (const tab of tabs) {
    if (tab.mandatory || tab.visible !== false) continue;
    for (const id of tab.sectionIds || []) {
      if (id) out.push(id);
    }
  }
  return out;
}

/** Whether a tab is UI-hidden while still carrying fields that must validate (D10). */
export function isUiHiddenTab(tab: EffectiveFormTab | null | undefined): boolean {
  if (!tab) return false;
  return !tab.mandatory && tab.visible === false;
}
