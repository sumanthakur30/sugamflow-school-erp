import { canViewStaffAttendance } from './attendance-access.util';

describe('staff attendance tab visibility', () => {
  it('shows the tab to a teacher holding MARK_ATTENDANCE', () => {
    expect(canViewStaffAttendance('TEACHER', ['MARK_ATTENDANCE'])).toBeTrue();
  });

  it('hides the tab from a teacher without MARK_ATTENDANCE', () => {
    expect(canViewStaffAttendance('TEACHER', [])).toBeFalse();
    expect(canViewStaffAttendance('TEACHER', ['ENTER_MARKS'])).toBeFalse();
    expect(canViewStaffAttendance('teacher', ['MANAGE_INSTITUTION_SETTINGS'])).toBeFalse();
  });

  it('keeps the tab for admin roles', () => {
    expect(canViewStaffAttendance('SHOP_OWNER', [])).toBeTrue();
    expect(canViewStaffAttendance('School Admin', [])).toBeTrue();
    expect(canViewStaffAttendance('PRINCIPAL', [])).toBeTrue();
  });

  it('never shows the tab to portal or unknown roles', () => {
    expect(canViewStaffAttendance('PARENT', ['MARK_ATTENDANCE'])).toBeFalse();
    expect(canViewStaffAttendance('GUARDIAN', ['MARK_ATTENDANCE'])).toBeFalse();
    expect(canViewStaffAttendance('STUDENT', ['MARK_ATTENDANCE'])).toBeFalse();
    expect(canViewStaffAttendance('', ['MARK_ATTENDANCE'])).toBeFalse();
    expect(canViewStaffAttendance(null, ['MARK_ATTENDANCE'])).toBeFalse();
  });

  it('lets other staff through with the attendance permission', () => {
    expect(canViewStaffAttendance('RECEPTION', ['MARK_ATTENDANCE'])).toBeTrue();
    expect(canViewStaffAttendance('RECEPTION', [])).toBeFalse();
  });
});
