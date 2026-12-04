package com.sugamflow.school.student.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sugamflow.school.student.web.StudentException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class TransportLinkTest {

  private static Map<String, Object> map(Object... pairs) {
    Map<String, Object> m = new LinkedHashMap<>();
    for (int i = 0; i < pairs.length; i += 2) {
      m.put((String) pairs[i], pairs[i + 1]);
    }
    return m;
  }

  private static Map<String, Object> merged(Map<String, Object> before, Map<String, Object> incoming) {
    Map<String, Object> answers = new LinkedHashMap<>(before);
    answers.putAll(incoming);
    TransportLink.applyOnUpdate(answers, before, incoming);
    return answers;
  }

  @Test
  void legacyFreeTextStopStaysReadableAndIsFlaggedLegacy() {
    Map<String, Object> view = TransportLink.view(map("transportStop", "  Main Gate "));
    assertEquals("Main Gate", view.get("transportStop"));
    assertEquals("", view.get("transportRouteId"));
    assertEquals(false, view.get("transportLinked"));
    assertEquals(true, view.get("transportStopLegacy"));
  }

  @Test
  void linkedStudentExposesRouteNameAndIsNotLegacy() {
    Map<String, Object> view =
        TransportLink.view(
            map(
                "transportRouteId", "r-1",
                "transportRoute", "route_a",
                "transportRouteName", "City Center Route A",
                "transportStop", "Market"));
    assertEquals("City Center Route A", view.get("transportRoute"));
    assertEquals("route_a", view.get("transportRouteKey"));
    assertEquals(true, view.get("transportLinked"));
    assertEquals(false, view.get("transportStopLegacy"));
  }

  @Test
  void routeKeyFromTheAdmissionFormIsShownWhenNoNameWasStored() {
    Map<String, Object> view = TransportLink.view(map("transportRoute", "route_a"));
    assertEquals("route_a", view.get("transportRoute"));
    assertEquals(false, view.get("transportLinked"));
  }

  @Test
  void studentWithNoTransportGetsEmptyStringsNotNulls() {
    Map<String, Object> view = TransportLink.view(null);
    assertEquals("", view.get("transportStop"));
    assertEquals("", view.get("transportRoute"));
    assertFalse((Boolean) view.get("transportLinked"));
    assertFalse((Boolean) view.get("transportStopLegacy"));
  }

  @Test
  void linkingARouteToALegacyStudentKeepsTheTypedStop() {
    Map<String, Object> before = map("transportStop", "Main Gate");
    Map<String, Object> after = merged(before, map("transportRouteId", "r-1"));
    assertEquals("Main Gate", after.get("transportStop"));
  }

  @Test
  void linkingARouteWithSameKeyKeepsTheStopOfAFormStudent() {
    Map<String, Object> before = map("transportRoute", "route_a", "transportStop", "Market");
    Map<String, Object> after = merged(before, map("transportRouteId", "r-1", "transportRoute", "route_a"));
    assertEquals("Market", after.get("transportStop"));
  }

  @Test
  void changingTheLinkedRouteClearsAStopThatBelongedToTheOldRoute() {
    Map<String, Object> before = map("transportRouteId", "r-1", "transportStop", "Market");
    Map<String, Object> after = merged(before, map("transportRouteId", "r-2"));
    assertEquals("", after.get("transportStop"));
  }

  @Test
  void changingRouteAndStopTogetherKeepsTheNewStop() {
    Map<String, Object> before = map("transportRouteId", "r-1", "transportStop", "Market");
    Map<String, Object> after =
        merged(before, map("transportRouteId", "r-2", "transportStop", "Station"));
    assertEquals("Station", after.get("transportStop"));
    assertEquals("r-2", after.get("transportRouteId"));
  }

  @Test
  void clearingTheRouteClearsTheStop() {
    Map<String, Object> before = map("transportRouteId", "r-1", "transportStop", "Market");
    Map<String, Object> after = merged(before, map("transportRouteId", ""));
    assertEquals("", after.get("transportStop"));
  }

  @Test
  void changingOnlyTheStopLeavesTheRouteAlone() {
    Map<String, Object> before = map("transportRouteId", "r-1", "transportStop", "Market");
    Map<String, Object> after = merged(before, map("transportStop", "Station"));
    assertEquals("r-1", after.get("transportRouteId"));
    assertEquals("Station", after.get("transportStop"));
  }

  @Test
  void anUpdateThatDoesNotTouchTransportLeavesItUnchanged() {
    Map<String, Object> before = map("transportRouteId", "r-1", "transportStop", "Market");
    Map<String, Object> after = merged(before, map("rollNo", "12"));
    assertEquals("Market", after.get("transportStop"));
    assertEquals("r-1", after.get("transportRouteId"));
  }

  @Test
  void valuesAreTrimmedAndOverlongValuesRejected() {
    Map<String, Object> after = merged(map(), map("transportStop", "  Gate 2  "));
    assertEquals("Gate 2", after.get("transportStop"));
    StudentException ex =
        assertThrows(
            StudentException.class, () -> merged(map(), map("transportStop", "x".repeat(192))));
    assertTrue(ex.getMessage().contains("transportStop"));
  }
}
