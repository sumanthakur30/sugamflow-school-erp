import {
  classStatusFeedback,
  nextAcademicStatus,
  sectionDisplayLabel,
  sectionStatusFeedback,
} from './academic-structure-status.util';

describe('academic-structure-status.util (CSM-5)', () => {
  it('toggles ACTIVE ↔ INACTIVE for class and section rows', () => {
    expect(nextAcademicStatus('ACTIVE')).toBe('INACTIVE');
    expect(nextAcademicStatus('INACTIVE')).toBe('ACTIVE');
    expect(nextAcademicStatus(undefined)).toBe('INACTIVE');
    expect(nextAcademicStatus(null)).toBe('INACTIVE');
    expect(nextAcademicStatus('')).toBe('INACTIVE');
  });

  it('builds desk feedback copy after class deactivate / activate', () => {
    expect(classStatusFeedback('Grade 5', 'INACTIVE')).toBe('Grade 5 hidden from admission.');
    expect(classStatusFeedback('Grade 5', 'ACTIVE')).toBe('Grade 5 is active.');
  });

  it('builds desk feedback copy after section deactivate / activate', () => {
    expect(sectionStatusFeedback('Grade 5-A', 'INACTIVE')).toBe(
      'Grade 5-A hidden from admission and pickers.',
    );
    expect(sectionStatusFeedback('A', 'ACTIVE')).toBe('A is active.');
  });

  it('prefers studentLabel for section display text', () => {
    expect(sectionDisplayLabel({ studentLabel: 'Grade 5-A', name: 'A' })).toBe('Grade 5-A');
    expect(sectionDisplayLabel({ name: 'B' })).toBe('B');
    expect(sectionDisplayLabel({})).toBe('Section');
    expect(sectionDisplayLabel(null)).toBe('Section');
  });
});
