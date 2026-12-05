package com.sugamflow.school.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.academic.persistence.entity.AcademicCalendarEntity;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AcademicCalendarEventsTest {

  @Test
  void entityStoresEventsJson() {
    AcademicCalendarEntity entity = new AcademicCalendarEntity();
    entity.setId(UUID.randomUUID());
    entity.setOrganizationId("DEMO");
    entity.setBranchId("B1");
    entity.setAcademicSessionId("2026-27");
    entity.setWorkingDays(List.of("MON", "TUE", "WED", "THU", "FRI"));
    entity.setHolidays(List.of(Map.of("date", "2026-10-02", "name", "Gandhi Jayanti")));
    entity.setEvents(
        List.of(
            Map.of(
                "id", "evt-1",
                "title", "PTM",
                "type", "MEETING",
                "start", "2026-10-10")));
    assertEquals(1, entity.getEvents().size());
    assertEquals("PTM", entity.getEvents().get(0).get("title"));
    assertTrue(entity.getHolidays().get(0).get("name").toString().contains("Gandhi"));
  }
}
