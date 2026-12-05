import {
  formFromModuleSettings,
  mergeAttendanceSettings,
  validateAttendanceSettings,
  blankAttendanceSettings,
  normalizeAttendanceChannels,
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
    expect(form.rosterNotificationChannels).toEqual(['SMS', 'IN_APP']);
    expect(form.notifyParentEnabled).toBe(true);
    expect(form.notifyStudentEnabled).toBe(false);
  });

  it('merges form values without dropping unrelated keys and syncs lateCutoffTime', () => {
    const merged = mergeAttendanceSettings(
      { minConfidence: 0.9, notifyParentEnabled: true, lateCutoffTime: '09:00' },
      {
        ...blankAttendanceSettings(),
        markLateAfter: '08:30',
        punchOutMinGapMinutes: 10,
        rosterNotificationChannels: ['SMS', 'WHATSAPP'],
        notifyStudentEnabled: true,
        notifyParentEnabled: false,
      },
    );
    expect(merged['minConfidence']).toBe(0.9);
    expect(merged['markLateAfter']).toBe('08:30');
    expect(merged['lateCutoffTime']).toBe('08:30');
    expect(merged['punchOutMinGapMinutes']).toBe(10);
    expect(merged['rosterNotificationChannels']).toEqual(['SMS', 'WHATSAPP']);
    expect(merged['notifyStudentEnabled']).toBe(true);
    expect(merged['notifyParentEnabled']).toBe(false);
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

  it('normalizes channels and keeps WhatsApp opt-in only', () => {
    expect(normalizeAttendanceChannels(['sms', 'WhatsApp', 'sms', 'FAX'])).toEqual(['SMS', 'WHATSAPP']);
    expect(normalizeAttendanceChannels(null)).toEqual(['SMS', 'IN_APP']);
  });

  it('requires a channel when roster alerts stay on', () => {
    const errors = validateAttendanceSettings({
      ...blankAttendanceSettings(),
      notifyOnRosterSubmit: true,
      rosterNotificationChannels: [],
    });
    expect(errors.rosterNotificationChannels).toBeTruthy();
  });
});
