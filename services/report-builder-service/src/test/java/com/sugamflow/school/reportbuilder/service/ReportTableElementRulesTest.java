package com.sugamflow.school.reportbuilder.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ReportTableElementRulesTest {

  @Test
  void newTableElementHasColumnsAndBind() {
    Map<String, Object> el = ReportElementCatalog.newElement("table", 40, 200);
    assertEquals("table", el.get("type"));
    assertEquals("marks.rows", el.get("rowsBind"));
    assertTrue(el.get("columns") instanceof List<?>);
    assertFalse(((List<?>) el.get("columns")).isEmpty());
  }

  @Test
  void resolvesNestedMarkRows() {
    Map<String, Object> data = ReportElementCatalog.samplePreviewData();
    List<Map<String, Object>> rows = ReportTableElementRules.resolveRows(data, "marks.rows");
    assertEquals(3, rows.size());
    assertEquals("English", ReportTableElementRules.cellValue(rows.get(0), "subject"));
  }

  @Test
  void catalogIncludesTableType() {
    assertTrue(
        ReportElementCatalog.ELEMENT_TYPES.stream()
            .anyMatch(t -> "table".equals(t.get("type"))));
  }
}
