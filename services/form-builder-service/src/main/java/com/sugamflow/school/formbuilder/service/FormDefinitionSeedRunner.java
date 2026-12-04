package com.sugamflow.school.formbuilder.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Seeds platform forms, including student_master, before the first user request.
 *
 * <p>Ported from fix/student-form-builder-availability (7e79d89), which the live form-builder 1.0.5
 * was built from. A failure here is logged and not fatal: {@code list} and {@code get} seed lazily
 * as well, so the first request still creates the defaults.
 */
@Component
public class FormDefinitionSeedRunner implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(FormDefinitionSeedRunner.class);

  private final FormDefinitionService forms;

  public FormDefinitionSeedRunner(FormDefinitionService forms) {
    this.forms = forms;
  }

  @Override
  public void run(ApplicationArguments args) {
    try {
      forms.ensureDefaults();
      log.info("Platform form definitions are present, including student_master");
    } catch (RuntimeException ex) {
      log.warn("Startup form seeding failed; forms will be seeded on first request: {}", ex.getMessage());
    }
  }
}
