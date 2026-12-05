package com.sugamflow.school.student.service;

import com.sugamflow.school.common.security.AccessScope;
import com.sugamflow.school.common.security.PersonaRoles;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Who may read a student's photos, KYC attachments and issued documents. Staff without a
 * relationship restriction see every student on their campus; a parent sees only linked children;
 * a teacher sees photos of students in their classes but never KYC or issued documents; a
 * student sees only their own photo, never KYC or issued documents.
 */
@Component
public class StudentVaultAccess {

  private final RelationshipAccessService relationshipAccess;

  public StudentVaultAccess(RelationshipAccessService relationshipAccess) {
    this.relationshipAccess = relationshipAccess;
  }

  public AccessScope resolve(TenantScope scope) {
    return relationshipAccess.resolve(scope);
  }

  /** {@code photoOnly} is true when the caller only needs a student/guardian photo. */
  public boolean allows(AccessScope access, StudentRecordEntity student, boolean photoOnly) {
    if (!access.restricted()) {
      return true;
    }
    if (!photoOnly && !PersonaRoles.isParent(access.persona())) {
      return false;
    }
    return access.allowsStudentDto(dto(student));
  }

  public boolean allowsStudent(AccessScope access, String studentId, String admissionNo) {
    if (!access.restricted()) {
      return true;
    }
    return PersonaRoles.isParent(access.persona())
        && (access.allowsStudentId(studentId) || access.allowsAdmissionNo(admissionNo));
  }

  private static Map<String, Object> dto(StudentRecordEntity student) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", student.getId() == null ? null : student.getId().toString());
    dto.put("admissionNo", student.getAdmissionNo());
    dto.put("answers", student.getAnswers());
    return dto;
  }
}
