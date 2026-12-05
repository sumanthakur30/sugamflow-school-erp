package com.sugamflow.school.student.lifecycle;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class LifecycleCatalogCollegeTest {

  @Test
  void k12DefaultsRemainUnchanged() {
    List<Map<String, Object>> maps = LifecycleCatalog.defaultPromotionMaps();
    assertEquals("default_grade_map", maps.get(0).get("definitionKey"));
    assertEquals("transfer_certificate", LifecycleCatalog.defaultTcPolicies().get(0).get("templateKey"));
  }

  @Test
  void collegeDefaultsUseSemesterProgressionAndMigration() {
    List<Map<String, Object>> maps =
        LifecycleCatalog.defaultPromotionMaps(LifecycleCatalog.MODE_COLLEGE_HIGHER_ED);
    assertEquals("default_semester_map", maps.get(0).get("definitionKey"));
    assertTrue(Boolean.TRUE.equals(maps.get(0).get("carryForwardBacklogs")));

    List<Map<String, Object>> tc =
        LifecycleCatalog.defaultTcPolicies(LifecycleCatalog.MODE_COLLEGE_HIGHER_ED);
    assertEquals("migration_certificate", tc.get(0).get("templateKey"));
  }
}
