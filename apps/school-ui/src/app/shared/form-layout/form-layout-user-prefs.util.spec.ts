import {
  sectionIndexFromTabKey,
  stepFromTabKey,
  tabKeyFromSectionId,
  tabKeyFromStep,
  visiblePrefTabs,
} from './form-layout-user-prefs.util';
import { EffectiveFormTab } from './form-layout-config.models';

const tabs: EffectiveFormTab[] = [
  { key: 'student', sequence: 1, visible: true, mandatory: true, sectionIds: ['personal'] },
  { key: 'family_address', sequence: 2, visible: true, mandatory: true, sectionIds: ['family'] },
  { key: 'documents_fees', sequence: 3, visible: false, mandatory: false, sectionIds: ['fees'] },
];

describe('form-layout-user-prefs.util', () => {
  it('visiblePrefTabs drops non-mandatory hidden tabs', () => {
    expect(visiblePrefTabs(tabs).map((t) => t.key)).toEqual(['student', 'family_address']);
  });

  it('maps tab key ↔ 1-based wizard step', () => {
    expect(stepFromTabKey(tabs, 'family_address')).toBe(2);
    expect(stepFromTabKey(tabs, 'missing')).toBe(1);
    expect(tabKeyFromStep(tabs, 2)).toBe('family_address');
    expect(tabKeyFromStep(tabs, 99)).toBe('family_address');
  });

  it('maps section id ↔ tab key', () => {
    expect(tabKeyFromSectionId('family', tabs)).toBe('family_address');
    expect(tabKeyFromSectionId('student', tabs)).toBe('student');
    expect(sectionIndexFromTabKey(['personal', 'family'], 'family_address', tabs)).toBe(1);
    expect(sectionIndexFromTabKey(['applicant', 'docs'], 'missing', tabs)).toBe(0);
  });
});
