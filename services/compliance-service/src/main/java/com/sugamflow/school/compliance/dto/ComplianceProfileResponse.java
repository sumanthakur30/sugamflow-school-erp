package com.sugamflow.school.compliance.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import com.sugamflow.school.compliance.persistence.entity.SchoolComplianceProfileEntity;

public record ComplianceProfileResponse(
    Long id,
    String organizationId,
    String boardCode,
    String activePackKey,
    String schoolName,
    String affiliationNumber,
    String schoolCode,
    String udisePlus,
    String diseCode,
    String addressLine,
    String city,
    String stateCode,
    String pincode,
    String principalName,
    String principalMobile,
    String principalEmail,
    String schoolPhone,
    String schoolEmail,
    String bankAccountName,
    String bankAccountNumber,
    String bankIfsc,
    String trustSocietyName,
    String recognitionDetails,
    String infrastructureNotes,
    String schoolTagline,
    String headerTagline,
    String shortSmsName,
    String whatsappNumber,
    String websiteUrl,
    int sessionStartMonth,
    List<Integer> schoolMonths,
    LocalDate sessionStartDate,
    LocalDate sessionEndDate,
    Instant createdAt,
    Instant updatedAt,
    int profileCompletenessPercent) {

  public static ComplianceProfileResponse from(SchoolComplianceProfileEntity e, int completeness) {
    List<Integer> months =
        e.getSchoolMonths() == null || e.getSchoolMonths().isEmpty()
            ? SchoolComplianceProfileEntity.defaultSchoolMonths()
            : List.copyOf(e.getSchoolMonths());
    return new ComplianceProfileResponse(
        e.getId(),
        e.getOrganizationId(),
        e.getBoardCode(),
        e.getActivePackKey(),
        e.getSchoolName(),
        e.getAffiliationNumber(),
        e.getSchoolCode(),
        e.getUdisePlus(),
        e.getDiseCode(),
        e.getAddressLine(),
        e.getCity(),
        e.getStateCode(),
        e.getPincode(),
        e.getPrincipalName(),
        e.getPrincipalMobile(),
        e.getPrincipalEmail(),
        e.getSchoolPhone(),
        e.getSchoolEmail(),
        e.getBankAccountName(),
        e.getBankAccountNumber(),
        e.getBankIfsc(),
        e.getTrustSocietyName(),
        e.getRecognitionDetails(),
        e.getInfrastructureNotes(),
        e.getSchoolTagline(),
        e.getHeaderTagline(),
        e.getShortSmsName(),
        e.getWhatsappNumber(),
        e.getWebsiteUrl(),
        e.getSessionStartMonth() < 1 || e.getSessionStartMonth() > 12 ? 4 : e.getSessionStartMonth(),
        months,
        e.getSessionStartDate(),
        e.getSessionEndDate(),
        e.getCreatedAt(),
        e.getUpdatedAt(),
        completeness);
  }
}
