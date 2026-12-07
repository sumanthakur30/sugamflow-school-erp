import {
  OPS_SECTION_GATE_ROUTE,
  campusNeedsOpsSectionGate,
  classesWithoutSectionsNeedOpsGate,
  opsSectionGateCtaLabel,
  opsSectionGateMessage,
  selectedClassNeedsOpsSectionGate,
} from './ops-section-gate';

describe('ops-section-gate (CSR-5 / D3a)', () => {
  it('routes Add First Section CTA to the academic desk', () => {
    expect(OPS_SECTION_GATE_ROUTE).toBe('/admin/academic');
    expect(opsSectionGateCtaLabel('Section')).toBe('Add First Section');
    expect(opsSectionGateCtaLabel('Division')).toBe('Add First Division');
  });

  it('gates campus-wide when no sections exist', () => {
    expect(campusNeedsOpsSectionGate([])).toBeTrue();
    expect(campusNeedsOpsSectionGate(null)).toBeTrue();
    expect(campusNeedsOpsSectionGate([{ id: 's1' }])).toBeFalse();
  });

  it('gates selected class when it has zero ACTIVE sections', () => {
    const sections = [
      { classId: 'c1', status: 'ACTIVE' },
      { classId: 'c2', status: 'INACTIVE' },
    ];
    expect(selectedClassNeedsOpsSectionGate('', sections)).toBeFalse();
    expect(selectedClassNeedsOpsSectionGate('c1', sections)).toBeFalse();
    expect(selectedClassNeedsOpsSectionGate('c2', sections)).toBeTrue();
    expect(selectedClassNeedsOpsSectionGate('c3', sections)).toBeTrue();
  });

  it('detects ACTIVE classes with no ACTIVE sections on campus', () => {
    expect(
      classesWithoutSectionsNeedOpsGate(
        [{ status: 'ACTIVE' }, { status: 'INACTIVE' }],
        [{ status: 'INACTIVE' }],
      ),
    ).toBeTrue();
    expect(
      classesWithoutSectionsNeedOpsGate([{ status: 'ACTIVE' }], [{ status: 'ACTIVE' }]),
    ).toBeFalse();
    expect(classesWithoutSectionsNeedOpsGate([{ status: 'INACTIVE' }], [])).toBeFalse();
  });

  it('builds desk-specific empty copy', () => {
    expect(opsSectionGateMessage({ desk: 'attendance', mode: 'campus' })).toContain('Attendance');
    expect(opsSectionGateMessage({ desk: 'exam', mode: 'class' })).toContain('no active sections');
    expect(opsSectionGateMessage({ desk: 'attendance' })).toContain('requires');
    expect(opsSectionGateMessage({ desk: 'timetable', sectionNoun: 'Division' })).toContain(
      'division',
    );
  });

  it('CSR-6: class-mode empty copy points operators at Add First Section, not schema forks', () => {
    const examClass = opsSectionGateMessage({
      desk: 'exam',
      mode: 'class',
      classNoun: 'Grade',
      sectionNoun: 'Division',
    });
    expect(examClass).toContain('grade');
    expect(examClass).toContain('divisions');
    expect(examClass).toContain('Exam marks');
    expect(examClass).toContain('require');

    const attendanceCampus = opsSectionGateMessage({ desk: 'attendance', mode: 'campus' });
    expect(attendanceCampus).toContain('Class & Section Management');
    expect(opsSectionGateCtaLabel()).toBe('Add First Section');
  });
});
