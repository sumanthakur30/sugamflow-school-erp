package com.sugamflow.school.student.parent;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.sugamflow.school.student.parent.ParentAccountPlanner.Plan;
import com.sugamflow.school.student.parent.ParentAccountPlanner.StudentInfo;
import java.util.List;
import org.junit.jupiter.api.Test;

class ParentAccountPlannerTest {

  private static StudentInfo student(String no, String name, String household, String guardian, String... contacts) {
    return new StudentInfo(no, name, household, List.of(contacts), guardian);
  }

  @Test
  void siblingsInOneHouseholdShareOneAccount() {
    List<Plan> plans =
        ParentAccountPlanner.plan(
            List.of(
                student("A-2", "Riya", "H1", "Mr Rao", "+91 98765 43210"),
                student("A-1", "Amit", "H1", null, "9876543210")));
    assertEquals(1, plans.size());
    Plan plan = plans.get(0);
    assertEquals("parent-9876543210", plan.username());
    assertEquals("HOUSEHOLD", plan.basis());
    assertEquals(List.of("A-1", "A-2"), plan.admissionNos());
    assertEquals("Mr Rao", plan.displayName());
  }

  @Test
  void unlinkedSiblingsWithTheSameMobileAreMerged() {
    List<Plan> plans =
        ParentAccountPlanner.plan(
            List.of(
                student("B-1", "Neha", null, null, "9000000001"),
                student("B-2", "Karan", null, null, "09000000001")));
    assertEquals(1, plans.size());
    assertEquals("MOBILE", plans.get(0).basis());
    assertEquals(List.of("B-1", "B-2"), plans.get(0).admissionNos());
  }

  @Test
  void householdAndMobileGroupsThatShareAUsernameAreMerged() {
    List<Plan> plans =
        ParentAccountPlanner.plan(
            List.of(
                student("C-1", "One", "H9", null, "9111111111"),
                student("C-2", "Two", null, null, "9111111111")));
    assertEquals(1, plans.size());
    assertEquals(List.of("C-1", "C-2"), plans.get(0).admissionNos());
  }

  @Test
  void studentWithoutAnyMobileGetsAnAdmissionBasedUsername() {
    List<Plan> plans =
        ParentAccountPlanner.plan(List.of(student("2026/045", "Zoya", null, null, "12345", " ")));
    assertEquals(1, plans.size());
    assertEquals("parent-2026-045", plans.get(0).username());
    assertEquals("STUDENT", plans.get(0).basis());
    assertEquals("Parent of Zoya", plans.get(0).displayName());
  }

  @Test
  void differentMobilesStaySeparateAndBlankAdmissionIsSkipped() {
    List<Plan> plans =
        ParentAccountPlanner.plan(
            List.of(
                student("D-1", "P", null, null, "9222222222"),
                student("D-2", "Q", null, null, "9333333333"),
                student(" ", "R", null, null, "9444444444")));
    assertEquals(2, plans.size());
  }

  @Test
  void normalizesMobileToLastTenDigits() {
    assertEquals("9876543210", ParentAccountPlanner.normalizeMobile("+91-98765 43210"));
    assertNull(ParentAccountPlanner.normalizeMobile("12345"));
    assertNull(ParentAccountPlanner.normalizeMobile(null));
  }
}
