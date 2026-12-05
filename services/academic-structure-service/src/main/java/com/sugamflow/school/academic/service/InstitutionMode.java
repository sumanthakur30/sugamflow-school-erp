package com.sugamflow.school.academic.service;

import java.util.Locale;

/** Shared institution mode codes used by Academic & Lifecycle engines. */
public final class InstitutionMode {

  public static final String SCHOOL_K12 = "SCHOOL_K12";
  public static final String COLLEGE_HIGHER_ED = "COLLEGE_HIGHER_ED";
  public static final String COACHING = "COACHING";

  private InstitutionMode() {}

  public static String normalize(String raw) {
    if (raw == null || raw.isBlank()) {
      return SCHOOL_K12;
    }
    String v = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
    if (v.equals("COLLEGE") || v.equals("HIGHER_ED") || v.equals("COLLEGE_HIGHER_ED")) {
      return COLLEGE_HIGHER_ED;
    }
    if (v.equals("COACHING")) {
      return COACHING;
    }
    if (v.equals("SCHOOL") || v.equals("K12") || v.equals("SCHOOL_K12")) {
      return SCHOOL_K12;
    }
    return SCHOOL_K12;
  }

  public static boolean isCollege(String raw) {
    return COLLEGE_HIGHER_ED.equals(normalize(raw));
  }
}
