import {
  academicClassKey,
  academicClassSequence,
  activeClassesInOrder,
  suggestedCatalogGaps,
} from './academic-class-order';

describe('academic-class-order', () => {
  it('treats Grade and Class as the same ladder key', () => {
    expect(academicClassKey('Grade 7')).toBe('class:7');
    expect(academicClassKey('Class 7')).toBe('class:7');
  });

  it('orders by ladder sequence not alpha', () => {
    const rows = activeClassesInOrder([
      { id: '10', name: 'Grade 10', sequenceNo: 10, status: 'ACTIVE' },
      { id: '2', name: 'Grade 2', sequenceNo: 2, status: 'ACTIVE' },
      { id: '1', name: 'Grade 1', sequenceNo: 1, status: 'INACTIVE' },
      { id: null as any, name: 'Grade 3', suggested: true },
    ]);
    expect(rows.map((r) => r.name)).toEqual(['Grade 2', 'Grade 10']);
    expect(academicClassSequence('Grade 2', 2)).toBe(50);
  });

  it('lists suggested catalog gaps', () => {
    expect(
      suggestedCatalogGaps([
        { name: 'Grade 1', suggested: false, id: '1' },
        { name: 'Grade 2', suggested: true },
      ]).map((r) => r.name),
    ).toEqual(['Grade 2']);
  });
});
