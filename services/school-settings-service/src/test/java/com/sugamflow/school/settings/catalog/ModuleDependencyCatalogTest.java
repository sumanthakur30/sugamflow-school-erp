package com.sugamflow.school.settings.catalog;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class ModuleDependencyCatalogTest {

  @Test
  void studentDisableWarnsAboutCoreDependents() {
    assertTrue(ModuleDependencyCatalog.dependentsOf("student").contains("attendance"));
    assertTrue(ModuleDependencyCatalog.dependentsOf("student").contains("fee"));
  }

  @Test
  void unknownModuleHasNoDependents() {
    assertEquals(0, ModuleDependencyCatalog.dependentsOf("unknown").size());
  }
}
