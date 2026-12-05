import { canManageStudents } from './student-access.util';

describe('canManageStudents', () => {
  it('allows config-admin roles without an explicit permission', () => {
    for (const role of [
      'SHOP_OWNER',
      'SUPER_ADMIN',
      'ADMIN',
      'PRINCIPAL',
      'OWNER',
      'SCHOOL_OWNER',
      'SCHOOL_ADMIN',
      'shop owner',
    ]) {
      expect(canManageStudents(role, [])).toBeTrue();
    }
  });

  it('requires MANAGE_STUDENTS for non-admin staff', () => {
    expect(canManageStudents('TEACHER', [])).toBeFalse();
    expect(canManageStudents('RECEPTION', [])).toBeFalse();
    expect(canManageStudents('ACCOUNTANT', ['MANAGE_ADMISSIONS'])).toBeFalse();
    expect(canManageStudents('RECEPTION', ['MANAGE_STUDENTS'])).toBeTrue();
    expect(canManageStudents('teacher', ['manage_students'])).toBeTrue();
  });

  it('never allows portal personas even with the permission claim', () => {
    expect(canManageStudents('PARENT', ['MANAGE_STUDENTS'])).toBeFalse();
    expect(canManageStudents('STUDENT', ['MANAGE_STUDENTS'])).toBeFalse();
    expect(canManageStudents('GUARDIAN', ['MANAGE_STUDENTS'])).toBeFalse();
    expect(canManageStudents(null, ['MANAGE_STUDENTS'])).toBeFalse();
  });
});
