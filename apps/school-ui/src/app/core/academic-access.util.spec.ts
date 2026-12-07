import { canManageAcademicStructure } from './academic-access.util';

describe('canManageAcademicStructure (CSM-3 / D6)', () => {
  it('allows config-admin roles without an explicit permission', () => {
    for (const role of [
      'SHOP_OWNER',
      'SUPER_ADMIN',
      'ADMIN',
      'PRINCIPAL',
      'OWNER',
      'SCHOOL_OWNER',
      'SCHOOL_ADMIN',
    ]) {
      expect(canManageAcademicStructure(role, [])).toBeTrue();
    }
  });

  it('allows non-admin staff only with MANAGE_ACADEMIC_STRUCTURE', () => {
    expect(canManageAcademicStructure('TEACHER', [])).toBeFalse();
    expect(canManageAcademicStructure('STAFF', ['MANAGE_ACADEMIC_STRUCTURE'])).toBeTrue();
    expect(canManageAcademicStructure('RECEPTION', ['MANAGE_ADMISSIONS'])).toBeFalse();
    expect(canManageAcademicStructure('ACCOUNTANT', ['MANAGE_STUDENTS'])).toBeFalse();
  });

  it('never allows portal personas even with the permission', () => {
    expect(canManageAcademicStructure('PARENT', ['MANAGE_ACADEMIC_STRUCTURE'])).toBeFalse();
    expect(canManageAcademicStructure('STUDENT', ['MANAGE_ACADEMIC_STRUCTURE'])).toBeFalse();
    expect(canManageAcademicStructure(null, ['MANAGE_ACADEMIC_STRUCTURE'])).toBeFalse();
  });
});
