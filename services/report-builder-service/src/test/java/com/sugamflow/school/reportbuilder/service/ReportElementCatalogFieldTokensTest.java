package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class ReportElementCatalogFieldTokensTest {

  @Test
  void fieldTokensIncludeSampleScalarPaths() {
    List<Map<String, Object>> tokens = ReportElementCatalog.fieldTokens();
    assertFalse(tokens.isEmpty());
    Set<String> paths =
        tokens.stream().map(t -> String.valueOf(t.get("path"))).collect(Collectors.toSet());
    assertTrue(paths.contains("student.name"));
    assertTrue(paths.contains("student.admissionNo"));
    assertTrue(paths.contains("employee.employeeNo"));
    assertTrue(paths.contains("document.referenceNo"));
    assertTrue(paths.contains("context.verifyUrl"));
    assertTrue(paths.contains("context.schoolAddress"));
    assertTrue(paths.contains("marks.rows"));
    // DOC-1 admit card binds
    assertTrue(paths.contains("exam.name"));
    assertTrue(paths.contains("exam.papers"));
    assertTrue(paths.contains("student.rollNo"));
  }
}
