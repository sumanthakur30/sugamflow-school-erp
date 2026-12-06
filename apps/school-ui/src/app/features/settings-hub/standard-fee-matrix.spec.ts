import {
  activatePricedCells,
  bindStandardFeeMatrix,
  buildStandardFeesSaveBody,
  cellKey,
  normalizeCellAmount,
  parseCellAmount,
  standardFeesSaveHasPricedLines,
  validateStandardFeeMatrix,
} from './standard-fee-matrix';

const STANDARD = [
  { headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' },
  { headKey: 'ANNUAL', label: 'Annual Fee', frequency: 'Y' },
  { headKey: 'EXAM', label: 'Examination Fee', frequency: 'HY' },
  { headKey: 'COMPUTER', label: 'Computer Fee', frequency: 'Y' },
  { headKey: 'LIBRARY', label: 'Library Fee', frequency: 'Y' },
  { headKey: 'SPORTS', label: 'Sports Fee', frequency: 'Y' },
  { headKey: 'DEVELOPMENT', label: 'Development Fee', frequency: 'Y' },
];

const grade8Structure = {
  definitionKey: 'grade_8_annual',
  payload: {
    eligibility: { classSection: 'Grade 8-A', academicSessionId: '2025-26' },
    lines: [
      { headKey: 'ANNUAL', amount: 5000, frequency: 'Y' },
      { headKey: 'TUITION', amount: 12000, frequency: 'M' },
      { headKey: 'LIBRARY', amount: 500, frequency: 'Y' },
      { headKey: 'EXAM', amount: 800, frequency: 'HY' },
      { headKey: 'COMPUTER', amount: 1500, frequency: 'Q' },
      { headKey: 'SPORTS', amount: 400, frequency: 'Y' },
      { headKey: 'DEVELOPMENT', amount: 1000, frequency: 'Y' },
    ],
  },
};

describe('standard fee matrix façade', () => {
  it('binds Grade 8 amounts from finance structures and prefers that class over empty Grade 1', () => {
    const bound = bindStandardFeeMatrix({
      classes: [
        { name: 'Grade 1', sequenceNo: 1 },
        { name: 'Grade 8', sequenceNo: 8 },
      ],
      structures: [grade8Structure, { definitionKey: 'admission_pack', payload: { eligibility: {}, lines: [] } }],
      sessionId: '2025-26',
      knownHeads: [],
      standardFees: STANDARD,
    });

    expect(bound.preferredClass).toBe('Grade 8');
    expect(bound.structureKeyByClass.get('Grade 8')).toBe('grade_8_annual');
    expect(bound.structureKeyByClass.get('Grade 1')).toBe('');
    expect(bound.cells.get(cellKey('Grade 8', 'TUITION'))).toEqual({ amount: '12000', active: true });
    expect(bound.cells.get(cellKey('Grade 8', 'ANNUAL'))).toEqual({ amount: '5000', active: true });
    const total = [...bound.cells.entries()]
      .filter(([k, c]) => k.startsWith('Grade 8::') && c.active)
      .reduce((sum, [, c]) => sum + Number(c.amount), 0);
    expect(total).toBe(21200);
    expect(bound.categories.map((c) => c.headKey)).toContain('TUITION');
  });

  it('builds the standard-fees save body that fee-service writes as structure payloads', () => {
    const cells = new Map([
      [cellKey('Grade 8', 'TUITION'), { amount: '12000', active: true }],
      [cellKey('Grade 8', 'ANNUAL'), { amount: '5000', active: true }],
      [cellKey('Grade 1', 'TUITION'), { amount: '', active: false }],
    ]);
    const body = buildStandardFeesSaveBody({
      sessionId: '2025-26',
      categories: [
        { headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' },
        { headKey: 'ANNUAL', label: 'Annual Fee', frequency: 'Y' },
      ],
      classes: [{ name: 'Grade 1' }, { name: 'Grade 8' }],
      cells,
    });

    expect(body.academicSessionId).toBe('2025-26');
    expect(body.classes.find((c) => c.className === 'Grade 8')?.lines).toEqual([
      { headKey: 'TUITION', amount: 12000, active: true },
      { headKey: 'ANNUAL', amount: 5000, active: true },
    ]);
    expect(body.classes.find((c) => c.className === 'Grade 1')?.lines).toEqual([]);
  });

  it('rejects an active fee without an amount (same rule as StandardFeePlan)', () => {
    const cells = new Map([[cellKey('Grade 8', 'TUITION'), { amount: '', active: true }]]);
    const problem = validateStandardFeeMatrix({
      categories: [{ headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' }],
      classes: [{ name: 'Grade 8' }],
      cells,
    });
    expect(problem?.error).toContain('Tuition Fee');
    expect(problem?.className).toBe('Grade 8');
  });

  it('auto-enables Use for priced cells so Grade 1 amounts are not dropped on save', () => {
    const categories = [
      { headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' },
      { headKey: 'ANNUAL', label: 'Annual Fee', frequency: 'Y' },
    ];
    const classes = [{ name: 'Grade 1' }, { name: 'Grade 8' }];
    const cells = new Map([
      [cellKey('Grade 1', 'TUITION'), { amount: '1500', active: false }],
      [cellKey('Grade 1', 'ANNUAL'), { amount: '2000', active: false }],
      // Intentional inactive amount while another fee is already active — leave alone.
      [cellKey('Grade 8', 'TUITION'), { amount: '12000', active: true }],
      [cellKey('Grade 8', 'ANNUAL'), { amount: '500', active: false }],
    ]);
    expect(activatePricedCells(cells, classes, categories)).toBe(2);
    expect(cells.get(cellKey('Grade 1', 'TUITION'))?.active).toBe(true);
    expect(cells.get(cellKey('Grade 1', 'ANNUAL'))?.active).toBe(true);
    expect(cells.get(cellKey('Grade 8', 'ANNUAL'))?.active).toBe(false);

    const body = buildStandardFeesSaveBody({
      sessionId: '2025-26',
      categories,
      classes,
      cells,
    });
    expect(standardFeesSaveHasPricedLines(body)).toBe(true);
    expect(body.classes.find((c) => c.className === 'Grade 1')?.lines).toEqual([
      { headKey: 'TUITION', amount: 1500, active: true },
      { headKey: 'ANNUAL', amount: 2000, active: true },
    ]);
  });

  it('blocks empty save when no amounts and no Use are set', () => {
    const cells = new Map([[cellKey('Grade 1', 'TUITION'), { amount: '', active: false }]]);
    const body = buildStandardFeesSaveBody({
      sessionId: '2025-26',
      categories: [{ headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' }],
      classes: [{ name: 'Grade 1' }],
      cells,
    });
    expect(standardFeesSaveHasPricedLines(body)).toBe(false);
    expect(validateStandardFeeMatrix({ categories: [], classes: [{ name: 'Grade 1' }], cells })?.error).toContain(
      'Add at least one fee type',
    );
  });

  it('parses number-input amounts so Save does not throw on .trim()', () => {
    // Live Grade 7 bug: type=number ngModel stores numbers; prior code called amount.trim().
    expect(parseCellAmount(7000)).toBe(7000);
    expect(parseCellAmount(null)).toBe(0);
    expect(parseCellAmount('1100')).toBe(1100);
    const cell = { amount: 7000 as string | number | null, active: true };
    normalizeCellAmount(cell);
    expect(cell.amount).toBe('7000');

    const cells = new Map([
      [cellKey('Grade 7', 'TUITION'), { amount: 7000, active: true }],
      [cellKey('Grade 7', 'MISC'), { amount: 1100, active: true }],
      [cellKey('Grade 7', 'ANNUAL'), { amount: null, active: false }],
    ]);
    const problem = validateStandardFeeMatrix({
      categories: [
        { headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' },
        { headKey: 'MISC', label: 'Other Fees', frequency: 'OT' },
        { headKey: 'ANNUAL', label: 'Annual Fee', frequency: 'Y' },
      ],
      classes: [{ name: 'Grade 7' }],
      cells,
    });
    expect(problem).toBe(null);
    const body = buildStandardFeesSaveBody({
      sessionId: '2025-26',
      categories: [
        { headKey: 'TUITION', label: 'Tuition Fee', frequency: 'M' },
        { headKey: 'MISC', label: 'Other Fees', frequency: 'OT' },
        { headKey: 'ANNUAL', label: 'Annual Fee', frequency: 'Y' },
      ],
      classes: [{ name: 'Grade 7' }],
      cells,
    });
    expect(body.classes[0].lines).toEqual([
      { headKey: 'TUITION', amount: 7000, active: true },
      { headKey: 'MISC', amount: 1100, active: true },
    ]);
    expect(standardFeesSaveHasPricedLines(body)).toBe(true);
  });
});
