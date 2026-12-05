import {
  formatMigrationDate,
  migrationActorLabel,
  migrationPathSummary,
} from './migration-history.util';

describe('migration-history.util', () => {
  it('formats actor with fallback dash', () => {
    expect(migrationActorLabel({ actorLabel: 'Admin (OWNER)' })).toBe('Admin (OWNER)');
    expect(migrationActorLabel({ actorLabel: '  ' })).toBe('—');
    expect(migrationActorLabel(null)).toBe('—');
  });

  it('builds from → to path summary', () => {
    expect(
      migrationPathSummary({
        fromClasses: '1st',
        fromSections: 'A',
        toClasses: '2nd',
        toSections: 'B',
      }),
    ).toBe('1st / A → 2nd / B');
    expect(migrationPathSummary({ fromClasses: 'Nursery', toClasses: 'Lkg' })).toBe(
      'Nursery → Lkg',
    );
  });

  it('formats migration timestamps or dash', () => {
    expect(formatMigrationDate(null)).toBe('—');
    expect(formatMigrationDate('not-a-date')).toBe('not-a-date');
    const formatted = formatMigrationDate('2026-10-17T05:13:00Z');
    expect(formatted).not.toBe('—');
    expect(formatted.length).toBeGreaterThan(4);
  });
});
