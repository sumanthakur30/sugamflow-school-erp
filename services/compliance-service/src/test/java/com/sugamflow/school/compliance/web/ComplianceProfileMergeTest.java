package com.sugamflow.school.compliance.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.compliance.persistence.entity.SchoolComplianceProfileEntity;
import com.sugamflow.school.compliance.persistence.repo.SchoolComplianceProfileRepository;
import com.sugamflow.school.compliance.service.BoardPackService;
import com.sugamflow.school.compliance.service.ComplianceService;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.Jackson2ObjectMapperBuilder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;

/**
 * Compliance profile and School profile share one row. The Compliance form does not send the School
 * profile fields, so a save from it must leave them untouched, while a client that sends a field
 * (including an explicit null or blank) still changes it.
 */
class ComplianceProfileMergeTest {

  private static final String ORG = "org-1";

  private SchoolComplianceProfileRepository repository;
  private SchoolComplianceProfileEntity stored;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    TenantContext.set(new TenantScope(ORG, "main", "2026-27", "u1", "SHOP_OWNER", null));

    stored = new SchoolComplianceProfileEntity();
    stored.setOrganizationId(ORG);
    stored.setBoardCode("CBSE");
    stored.setActivePackKey("CBSE-2026.1");
    stored.setSchoolName("Old name");
    stored.setAddressLine("Old address");
    stored.setSchoolTagline("Learn well");
    stored.setHeaderTagline("Header line");
    stored.setShortSmsName("DEMOSCH");
    stored.setWhatsappNumber("9999999999");
    stored.setWebsiteUrl("https://school.example");
    stored.setSchoolMonths(List.of(6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5));
    stored.setSessionStartMonth(6);
    stored.setSessionStartDate(LocalDate.of(2026, 6, 1));
    stored.setSessionEndDate(LocalDate.of(2027, 5, 31));

    repository = mock(SchoolComplianceProfileRepository.class);
    when(repository.findByOrganizationId(ORG)).thenReturn(Optional.of(stored));
    when(repository.save(any(SchoolComplianceProfileEntity.class)))
        .thenAnswer(inv -> inv.getArgument(0));

    BoardPackService boardPackService = mock(BoardPackService.class);
    ComplianceService service =
        new ComplianceService(
            repository, null, null, null, null, null, boardPackService);

    LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
    validator.afterPropertiesSet();
    ComplianceController controller =
        new ComplianceController(service, null, Jackson2ObjectMapperBuilder.json().build(), validator);
    mvc =
        MockMvcBuilders.standaloneSetup(controller)
            .setControllerAdvice(new ComplianceExceptionHandler())
            .setValidator(validator)
            .build();
  }

  @AfterEach
  void tearDown() {
    TenantContext.clear();
  }

  @Test
  void complianceFormSaveKeepsSchoolProfileFields() throws Exception {
    String complianceFormBody =
        """
        {"boardCode":"CBSE","activePackKey":"CBSE-2026.1","schoolName":"New name",
         "affiliationNumber":"2730001","schoolCode":"S1","udisePlus":"U1","diseCode":"",
         "addressLine":"New address","city":"Pune","stateCode":"MH","pincode":"411001",
         "principalName":"P","principalMobile":"","principalEmail":"","schoolPhone":"",
         "schoolEmail":"","bankAccountName":"","bankAccountNumber":"","bankIfsc":"",
         "trustSocietyName":"Trust","recognitionDetails":"","infrastructureNotes":""}
        """;

    mvc.perform(put("/api/compliance/profile").contentType(MediaType.APPLICATION_JSON).content(complianceFormBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.schoolName").value("New name"))
        .andExpect(jsonPath("$.data.schoolTagline").value("Learn well"));

    assertEquals("New name", stored.getSchoolName());
    assertEquals("New address", stored.getAddressLine());
    assertEquals("Learn well", stored.getSchoolTagline());
    assertEquals("Header line", stored.getHeaderTagline());
    assertEquals("DEMOSCH", stored.getShortSmsName());
    assertEquals("9999999999", stored.getWhatsappNumber());
    assertEquals("https://school.example", stored.getWebsiteUrl());
    assertEquals(List.of(6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5), stored.getSchoolMonths());
    assertEquals(6, stored.getSessionStartMonth());
    assertEquals(LocalDate.of(2026, 6, 1), stored.getSessionStartDate());
    assertEquals(LocalDate.of(2027, 5, 31), stored.getSessionEndDate());
  }

  @Test
  void explicitNullAndBlankStillClearTheField() throws Exception {
    String schoolProfileBody =
        """
        {"id":7,"organizationId":"org-1","profileCompletenessPercent":40,
         "boardCode":"CBSE","activePackKey":"CBSE-2026.1","schoolName":"Old name",
         "schoolTagline":null,"headerTagline":"","shortSmsName":"NEWSMS",
         "schoolMonths":[4,5,6,7,8,9,10,11,12,1,2,3],"sessionStartMonth":4,
         "sessionStartDate":null,"sessionEndDate":null}
        """;

    mvc.perform(put("/api/compliance/profile").contentType(MediaType.APPLICATION_JSON).content(schoolProfileBody))
        .andExpect(status().isOk());

    assertNull(stored.getSchoolTagline());
    assertNull(stored.getHeaderTagline());
    assertEquals("NEWSMS", stored.getShortSmsName());
    assertEquals(4, stored.getSessionStartMonth());
    assertNull(stored.getSessionStartDate());
    assertNull(stored.getSessionEndDate());
    assertEquals("Old address", stored.getAddressLine());
  }

  @Test
  void validationErrorsKeepTheFieldColonMessageShape() throws Exception {
    mvc.perform(
            put("/api/compliance/profile")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"shortSmsName\":\"THIS-NAME-IS-WAY-TOO-LONG\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.success").value(false))
        .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.startsWith("shortSmsName: ")));
    assertEquals("DEMOSCH", stored.getShortSmsName());
  }
}
