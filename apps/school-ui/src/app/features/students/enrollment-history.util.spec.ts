import { enrollmentPlacementLabel, enrollmentTransitionLabel } from './enrollment-history.util';

describe('enrollment-history.util (SPM-8)', () => {
  it('labels prior placement with class section and session', () => {
    expect(
      enrollmentPlacementLabel({
        classSection: 'Grade 8-A',
        academicSessionId: '2024-25',
      })
    ).toBe('Grade 8-A · 2024-25');
  });

  it('falls back to classValue-sectionValue when classSection missing', () => {
    expect(
      enrollmentPlacementLabel({
        classValue: '1st',
        sectionValue: 'B',
        academicSessionId: '2025-26',
      })
    ).toBe('1st-B · 2025-26');
  });

  it('shows transition from → to for promote/rollover', () => {
    expect(
      enrollmentTransitionLabel({
        fromClass: 'Nursery',
        toClass: 'Lkg',
      })
    ).toBe('Nursery → Lkg');
  });
});
