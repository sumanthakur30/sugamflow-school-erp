package com.sugamflow.school.formbuilder.version;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.io.ByteArrayInputStream;
import java.util.List;
import java.util.Map;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class FormImportTemplateBuilderTest {

  @Test
  void buildsHeaderRowAndGuideSheetFromTheForm() throws Exception {
    Map<String, Object> form =
        Map.of(
            "sections",
            List.of(
                Map.of(
                    "title", "Main",
                    "fields",
                        List.of(
                            Map.of("key", "name", "label", "Student name", "type", "TEXTBOX", "mandatory", true),
                            Map.of("key", "dob", "label", "Date of birth", "type", "DATE")))));

    byte[] bytes = FormImportTemplateBuilder.build(form);
    try (Workbook workbook = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
      Sheet data = workbook.getSheet("Import");
      assertNotNull(data);
      assertEquals("Student name *", data.getRow(0).getCell(0).getStringCellValue());
      assertEquals("Date of birth", data.getRow(0).getCell(1).getStringCellValue());
      Sheet guide = workbook.getSheet("Guide");
      assertEquals("name", guide.getRow(1).getCell(1).getStringCellValue());
      assertEquals("Yes", guide.getRow(1).getCell(3).getStringCellValue());
      assertEquals("No", guide.getRow(2).getCell(3).getStringCellValue());
    }
  }
}
