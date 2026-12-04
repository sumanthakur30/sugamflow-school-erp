package com.sugamflow.school.formbuilder.version;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/** Builds an Excel import template from a form definition: one header row plus a guide sheet. */
public final class FormImportTemplateBuilder {

  private FormImportTemplateBuilder() {}

  public static byte[] build(Map<String, Object> payload) {
    List<Map<String, String>> columns = FormVersionRules.templateColumns(payload);
    try (XSSFWorkbook workbook = new XSSFWorkbook();
        ByteArrayOutputStream out = new ByteArrayOutputStream()) {
      Font bold = workbook.createFont();
      bold.setBold(true);
      CellStyle header = workbook.createCellStyle();
      header.setFont(bold);

      Sheet data = workbook.createSheet("Import");
      Row headerRow = data.createRow(0);
      Sheet guide = workbook.createSheet("Guide");
      Row guideHeader = guide.createRow(0);
      String[] guideTitles = {"Column", "Field key", "Type", "Required"};
      for (int i = 0; i < guideTitles.length; i++) {
        Cell cell = guideHeader.createCell(i);
        cell.setCellValue(guideTitles[i]);
        cell.setCellStyle(header);
      }
      int index = 0;
      for (Map<String, String> column : columns) {
        boolean required = Boolean.parseBoolean(column.get("required"));
        String label = column.get("label") + (required ? " *" : "");
        Cell cell = headerRow.createCell(index);
        cell.setCellValue(label);
        cell.setCellStyle(header);
        data.setColumnWidth(index, Math.min(255, Math.max(14, label.length() + 4)) * 256);

        Row row = guide.createRow(index + 1);
        row.createCell(0).setCellValue(label);
        row.createCell(1).setCellValue(column.get("key"));
        row.createCell(2).setCellValue(column.get("type"));
        row.createCell(3).setCellValue(required ? "Yes" : "No");
        index++;
      }
      for (int i = 0; i < guideTitles.length; i++) {
        guide.autoSizeColumn(i);
      }
      workbook.write(out);
      return out.toByteArray();
    } catch (IOException ex) {
      throw new UncheckedIOException(ex);
    }
  }
}
