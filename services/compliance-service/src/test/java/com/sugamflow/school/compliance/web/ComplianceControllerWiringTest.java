package com.sugamflow.school.compliance.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;

import com.sugamflow.school.compliance.service.ComplianceService;
import com.sugamflow.school.compliance.service.ValidationEngineService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.autoconfigure.validation.ValidationAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;

/** The controller takes ObjectMapper and jakarta Validator; both must resolve in a Boot web context. */
class ComplianceControllerWiringTest {

  private final WebApplicationContextRunner runner =
      new WebApplicationContextRunner()
          .withConfiguration(
              AutoConfigurations.of(
                  JacksonAutoConfiguration.class,
                  ValidationAutoConfiguration.class,
                  WebMvcAutoConfiguration.class))
          .withBean(ComplianceService.class, () -> mock(ComplianceService.class))
          .withBean(ValidationEngineService.class, () -> mock(ValidationEngineService.class))
          .withBean(ComplianceController.class);

  @Test
  void controllerIsCreatedWithoutAmbiguousValidatorOrMapper() {
    runner.run(
        context -> {
          assertEquals(null, context.getStartupFailure());
          assertEquals(1, context.getBeansOfType(ComplianceController.class).size());
        });
  }
}
