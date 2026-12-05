import {
  formFromModuleSettings,
  mergeAttendanceSettings,
  validateAttendanceSettings,
  blankAttendanceSettings,
} from './attendance-settings.model';

describe('attendance-settings.model', () => {
  it('loads defaults and prefers markLateAfter over lateCutoffTime', () => {
    const form = formFromModuleSettings({
      enableAttendanceRules: false,
      punchInTime: '07:30',
      lateCutoffTime: '09:00',
      markLateAfter: '08:15',
      autoAbsentStaffAfter: '',
    });
    expect(form.enableAttendanceRules).toBe(false);
    expect(form.punchInTime).toBe('07:30');
    expect(form.markLateAfter).toBe('08:15');
    expect(form.autoAbsentStaffAfter).toBe('');
  });

  it('merges form values without dropping unrelated keys and syncs lateCutoffTime', () => {
    const merged = mergeAttendanceSettings(
      { minConfidence: 0.9, notifyParentEnabled: true, lateCutoffTime: '09:00' },
      {
        ...blankAttendanceSettings(),
        markLateAfter: '08:30',
        punchOutMinGapMinutes: 10,
      },
    );
    expect(merged['minConfidence']).toBe(0.9);
    expect(merged['notifyParentEnabled']).toBe(true);
    expect(merged['markLateAfter']).toBe('08:30');
    expect(merged['lateCutoffTime']).toBe('08:30');
    expect(merged['punchOutMinGapMinutes']).toBe(10);
  });

  it('rejects invalid times and gap', () => {
    const errors = validateAttendanceSettings({
      ...blankAttendanceSettings(),
      punchInTime: '8am',
      punchOutMinGapMinutes: -1,
      autoAbsentStaffAfter: 'noon',
    });
    expect(errors.punchInTime).toBeTruthy();
    expect(errors.punchOutMinGapMinutes).toBeTruthy();
    expect(errors.autoAbsentStaffAfter).toBeTruthy();
  });
});
