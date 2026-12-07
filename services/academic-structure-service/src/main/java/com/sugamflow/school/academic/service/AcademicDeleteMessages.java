package com.sugamflow.school.academic.service;

/** Operator-facing hard-delete refusals (CSR-4 / D4a). Prefer soft-deactivate. */
public final class AcademicDeleteMessages {

  public static final String CLASS_HAS_SECTIONS =
      "Remove or deactivate the sections under this class first";

  public static final String CLASS_HAS_STUDENTS =
      "Cannot delete this class: enrolled students still reference it. Deactivate it instead.";

  public static final String SECTION_HAS_STUDENTS =
      "Cannot delete this section: enrolled students still reference it. Deactivate it instead.";

  public static final String SECTION_HAS_TIMETABLE =
      "Cannot delete this section: timetable slots still reference it. Deactivate it instead.";

  public static final String SECTION_HAS_ATTENDANCE =
      "Cannot delete this section: attendance records still reference it. Deactivate it instead.";

  public static final String SECTION_HAS_EXAMS =
      "Cannot delete this section: exam definitions still reference it. Deactivate it instead.";

  private AcademicDeleteMessages() {}
}
