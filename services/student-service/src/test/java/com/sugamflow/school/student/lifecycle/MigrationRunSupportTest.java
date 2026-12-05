package com.sugamflow.school.student.lifecycle;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MigrationRunSupportTest {

  @Test
  void splitClassSectionHandlesSectionSuffix() {
    assertEquals("Grade 8", MigrationRunSupport.splitClassSection("Grade 8-A")[0]);
    assertEquals("A", MigrationRunSupport.splitClassSection("Grade 8-A")[1]);
    assertEquals("Nursery", MigrationRunSupport.splitClassSection("Nursery")[0]);
    assertEquals("", MigrationRunSupport.splitClassSection("Nursery")[1]);
    assertEquals("", MigrationRunSupport.splitClassSection(null)[0]);
  }

  @Test
  void aggregateClassSectionsJoinsDistinct() {
    Map<String, String> agg =
        MigrationRunSupport.aggregateClassSections(
            List.of(
                Map.of("fromClass", "1st-A", "toClass", "2nd-A"),
                Map.of("fromClass", "1st-B", "toClass", "2nd-B"),
                Map.of("fromClass", "1st-A", "toClass", "2nd-A")));
    assertEquals("1st", agg.get("fromClasses"));
    assertTrue(agg.get("fromSections").contains("A"));
    assertTrue(agg.get("fromSections").contains("B"));
    assertEquals("2nd", agg.get("toClasses"));
  }

  @Test
  void deriveOrphanRunsGroupsSameDaySamePath() {
    List<Map<String, Object>> orphans =
        List.of(
            Map.of(
                "id", "e1",
                "eventType", "PROMOTE",
                "academicSessionId", "2025-26",
                "createdAt", "2026-10-17T05:13:00Z",
                "payload", Map.of("fromClass", "1st-A", "toClass", "2nd-A", "reason", "Annual")),
            Map.of(
                "id", "e2",
                "eventType", "PROMOTE",
                "academicSessionId", "2025-26",
                "createdAt", "2026-10-17T05:14:00Z",
                "payload", Map.of("fromClass", "1st-A", "toClass", "2nd-A", "reason", "Annual")),
            Map.of(
                "id", "e3",
                "eventType", "PROMOTE",
                "academicSessionId", "2025-26",
                "createdAt", "2026-10-17T05:15:00Z",
                "payload", Map.of("fromClass", "Nursery", "toClass", "Lkg", "reason", "Annual")));
    List<Map<String, Object>> runs = MigrationRunSupport.deriveOrphanRuns(orphans);
    assertEquals(2, runs.size());
    Map<String, Object> first =
        runs.stream()
            .filter(r -> "1st".equals(String.valueOf(r.get("fromClasses"))))
            .findFirst()
            .orElseThrow();
    assertEquals(2, first.get("totalStudents"));
    assertEquals(true, first.get("derived"));
    assertTrue(String.valueOf(first.get("id")).startsWith("derived:"));
  }
}
