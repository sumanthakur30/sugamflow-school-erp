import {
  buildMappingRows,
  buildPromoteBody,
  canUseByClassEndpoint,
  currentSessionKey,
  decideAction,
  groupByTargetClass,
  isPromotableStatus,
  mappingComplete,
  nextSessionKey,
  parseCustomIds,
  resolveScopeStudentIds,
  toWizardStudent,
  type WizardStudent,
} from './promotion-wizard.util';

describe('promotion-wizard.util', () => {
  const students: WizardStudent[] = [
    { id: 'a', fullName: 'Ada', admissionNo: '1', classSection: 'Grade 8-A', status: 'ACTIVE' },
    { id: 'b', fullName: 'Bea', admissionNo: '2', classSection: 'Grade 8-B', status: 'ACTIVE' },
    { id: 'c', fullName: 'Cal', admissionNo: '3', classSection: 'Grade 9-A', status: 'ACTIVE' },
    { id: 'd', fullName: 'Dee', admissionNo: '4', classSection: 'Grade 8-A', status: 'TRANSFERRED' },
  ];

  it('reads current / next session keys from lifecycle defs', () => {
    const sessions = [
      { definitionKey: '2025-26', payload: { definitionKey: '2025-26', current: true, nextSessionKey: '2026-27' } },
      { definitionKey: '2026-27', payload: { definitionKey: '2026-27', name: '2026-27' } },
    ];
    expect(currentSessionKey(sessions)).toBe('2025-26');
    expect(nextSessionKey(sessions)).toBe('2026-27');
  });

  it('parses custom ID lists', () => {
    expect(parseCustomIds('a, b;c\nd')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('filters terminal statuses', () => {
    expect(isPromotableStatus('ACTIVE')).toBe(true);
    expect(isPromotableStatus('TRANSFERRED')).toBe(false);
  });

  it('resolves one section / one class / multi / whole / single / custom', () => {
    expect(
      resolveScopeStudentIds({ scope: 'one_section', students, sectionLabel: 'Grade 8-A' }),
    ).toEqual(['a']);
    expect(
      resolveScopeStudentIds({
        scope: 'one_class',
        students,
        className: 'Grade 8',
        classLabelsForClass: { 'Grade 8': ['Grade 8-A', 'Grade 8-B'] },
      }),
    ).toEqual(['a', 'b']);
    expect(
      resolveScopeStudentIds({
        scope: 'multi_class',
        students,
        multiClassLabels: ['Grade 8-A', 'Grade 9-A'],
      }),
    ).toEqual(['a', 'c']);
    expect(resolveScopeStudentIds({ scope: 'whole_school', students })).toEqual(['a', 'b', 'c']);
    expect(
      resolveScopeStudentIds({ scope: 'single', students, singleStudentId: 'c' }),
    ).toEqual(['c']);
    expect(
      resolveScopeStudentIds({ scope: 'custom', students, customIds: ['a', 'missing'] }),
    ).toEqual(['a']);
  });

  it('builds mapping rows and detects overrides', () => {
    const rows = buildMappingRows(
      students,
      ['a', 'b'],
      { 'Grade 8-A': 'Grade 9-A', 'Grade 8-B': 'Grade 9-B' },
      { 'Grade 8-A': 'Grade 9-C' },
    );
    expect(rows).toEqual([
      { from: 'Grade 8-A', to: 'Grade 9-C', override: true, studentCount: 1 },
      { from: 'Grade 8-B', to: 'Grade 9-B', override: false, studentCount: 1 },
    ]);
    expect(mappingComplete(rows)).toBe(true);
    expect(mappingComplete([{ from: 'X', to: '', override: false, studentCount: 1 }])).toBe(false);
  });

  it('groups by target class and picks by-class endpoint when safe', () => {
    const groups = groupByTargetClass(
      students,
      ['a', 'b'],
      { 'Grade 8-A': 'Grade 9-A', 'Grade 8-B': 'Grade 9-B' },
    );
    expect(groups).toEqual([
      { fromClass: 'Grade 8-A', toClass: 'Grade 9-A', studentIds: ['a'] },
      { fromClass: 'Grade 8-B', toClass: 'Grade 9-B', studentIds: ['b'] },
    ]);
    expect(
      canUseByClassEndpoint(
        'one_section',
        [{ from: 'Grade 8-A', to: 'Grade 9-A', override: false, studentCount: 1 }],
        'Grade 8-A',
      ),
    ).toBe(true);
    expect(
      canUseByClassEndpoint(
        'one_section',
        [{ from: 'Grade 8-A', to: 'Grade 9-C', override: true, studentCount: 1 }],
        'Grade 8-A',
      ),
    ).toBe(false);
  });

  it('decides promote vs rollover from session pair', () => {
    expect(decideAction('2025-26', '2025-26')).toBe('promote');
    expect(decideAction('2025-26', '2026-27')).toBe('rollover');
  });

  it('maps student rows via classFieldKey', () => {
    const row = toWizardStudent(
      { id: 'x', admissionNo: '9', status: 'ACTIVE', answers: { fullName: 'X', classApplied: 'G1' } },
      'classApplied',
    );
    expect(row).toEqual({
      id: 'x',
      fullName: 'X',
      admissionNo: '9',
      classSection: 'G1',
      status: 'ACTIVE',
    });
  });

  it('builds promote API body for wizard confirm (SPM-9)', () => {
    expect(
      buildPromoteBody({
        studentIds: ['a', 'b'],
        targetClass: 'Grade 9-A',
        promotionMapKey: 'default_grade_map',
        reason: 'Annual promotion',
      }),
    ).toEqual({
      studentIds: ['a', 'b'],
      targetClass: 'Grade 9-A',
      promotionMapKey: 'default_grade_map',
      reason: 'Annual promotion',
    });
    expect(buildPromoteBody({ studentIds: ['a'] })).toEqual({ studentIds: ['a'] });
  });
});
