import { matchFeeStructure } from './fee-structure-match';

describe('matchFeeStructure', () => {
  const rows = [
    { definitionKey: 'grade_8_annual', payload: { eligibility: { classSection: 'Grade 8-A', academicSessionId: '2025-26' } } },
    { definitionKey: 'GRADE_8_ANNUAL', payload: { eligibility: { classSection: 'Grade 8-A', academicSessionId: '2025-26' } } },
    { definitionKey: 'admission_pack', payload: { eligibility: {} } },
    { definitionKey: 'grade_9', payload: { eligibility: { classSection: 'Grade 9', academicSessionId: '2025-26' } } },
  ];

  it('matches Grade 8 to the section-scoped annual pack (same rules as fee-service)', () => {
    expect(matchFeeStructure(rows, 'Grade 8', '2025-26')).toBe('grade_8_annual');
    expect(matchFeeStructure(rows, 'Grade 8-B', '2025-26')).toBe('grade_8_annual');
  });

  it('does not invent a structure for a class without eligibility', () => {
    expect(matchFeeStructure(rows, 'Grade 1', '2025-26')).toBe('');
    expect(matchFeeStructure(rows, 'Grade 7', '2025-26')).toBe('');
  });

  it('ignores packs with blank classSection (admission packs)', () => {
    expect(matchFeeStructure(rows, 'Grade 8', '2025-26')).not.toBe('admission_pack');
  });

  it('prefers the session year when configured', () => {
    const withOld = [
      ...rows,
      {
        definitionKey: 'grade_9_old',
        payload: { eligibility: { classSection: 'Grade 9', academicSessionId: '2024-25' } },
      },
    ];
    expect(matchFeeStructure(withOld, 'Grade 9', '2024-25')).toBe('grade_9_old');
    expect(matchFeeStructure(withOld, 'Grade 9', '2025-26')).toBe('grade_9');
  });
});
