import {
  classSectionSummary,
  sectionsForClass,
  suggestedSectionLabel,
} from './academic-desk.util';

describe('academic-desk.util (CSR-1)', () => {
  it('filters sections for a class id', () => {
    const rows = [
      { classId: 'c1', name: 'A' },
      { classId: 'c2', name: 'B' },
      { classId: 'c1', name: 'C' },
    ];
    expect(sectionsForClass(rows, 'c1').map((r: any) => r.name)).toEqual(['A', 'C']);
    expect(sectionsForClass(rows, null)).toEqual([]);
    expect(sectionsForClass([], 'c1')).toEqual([]);
  });

  it('summarizes section counts without student stats', () => {
    expect(classSectionSummary(0)).toBe('No sections');
    expect(classSectionSummary(1)).toBe('1 section');
    expect(classSectionSummary(3)).toBe('3 sections');
  });

  it('builds default student labels', () => {
    expect(suggestedSectionLabel('Nursery', 'A')).toBe('Nursery-A');
    expect(suggestedSectionLabel('', 'A')).toBe('');
    expect(suggestedSectionLabel('Grade 1', '  ')).toBe('');
  });
});
