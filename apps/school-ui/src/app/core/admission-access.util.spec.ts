import { canManageAdmissions } from './admission-access.util';

describe('canManageAdmissions', () => {
  it('allows campus admin roles without an explicit permission', () => {
    for (const role of [
      'PRINCIPAL',
      'ADMIN',
      'SHOP_OWNER',
      'SUPER_ADMIN',
      'OWNER',
      'SCHOOL_OWNER',
      'SCHOOL_ADMIN',
    ]) {
      expect(canManageAdmissions(role, [])).toBeTrue();
    }
  });

  it('allows reception/teacher only with MANAGE_ADMISSIONS', () => {
    expect(canManageAdmissions('RECEPTION', [])).toBeFalse();
    expect(canManageAdmissions('TEACHER', ['MANAGE_STUDENTS'])).toBeFalse();
    expect(canManageAdmissions('RECEPTION', ['MANAGE_ADMISSIONS'])).toBeTrue();
    expect(canManageAdmissions('teacher', ['manage_admissions'])).toBeTrue();
  });

  it('never allows portal personas', () => {
    expect(canManageAdmissions('PARENT', ['MANAGE_ADMISSIONS'])).toBeFalse();
    expect(canManageAdmissions('STUDENT', ['MANAGE_ADMISSIONS'])).toBeFalse();
    expect(canManageAdmissions(null, ['MANAGE_ADMISSIONS'])).toBeFalse();
  });
});
