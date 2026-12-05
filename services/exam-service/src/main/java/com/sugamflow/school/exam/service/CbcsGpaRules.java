package com.sugamflow.school.exam.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Pure CBCS SGPA/CGPA and backlog helpers. Scale defaults to 10-pt; 4-pt supported.
 * K-12 percentage gradebooks do not call this path.
 */
public final class CbcsGpaRules {

  public static final String SCALE_TEN = "TEN_POINT";
  public static final String SCALE_FOUR = "FOUR_POINT";
  public static final BigDecimal ATTENDANCE_ELIGIBILITY_PCT = new BigDecimal("75");

  private CbcsGpaRules() {}

  public static BigDecimal gradePointFromPercentage(BigDecimal percentage, String scaleType) {
    if (percentage == null) {
      return null;
    }
    double pct = percentage.doubleValue();
    double gp10;
    if (pct >= 90) {
      gp10 = 10;
    } else if (pct >= 80) {
      gp10 = 9;
    } else if (pct >= 70) {
      gp10 = 8;
    } else if (pct >= 60) {
      gp10 = 7;
    } else if (pct >= 50) {
      gp10 = 6;
    } else if (pct >= 40) {
      gp10 = 5;
    } else if (pct >= 35) {
      gp10 = 4;
    } else {
      gp10 = 0;
    }
    if (SCALE_FOUR.equalsIgnoreCase(scaleType)) {
      return BigDecimal.valueOf(gp10 * 0.4).setScale(2, RoundingMode.HALF_UP);
    }
    return BigDecimal.valueOf(gp10).setScale(2, RoundingMode.HALF_UP);
  }

  public static String letterGrade(BigDecimal percentage) {
    if (percentage == null) {
      return null;
    }
    double pct = percentage.doubleValue();
    if (pct >= 90) {
      return "O";
    }
    if (pct >= 80) {
      return "A+";
    }
    if (pct >= 70) {
      return "A";
    }
    if (pct >= 60) {
      return "B+";
    }
    if (pct >= 50) {
      return "B";
    }
    if (pct >= 40) {
      return "C";
    }
    if (pct >= 35) {
      return "P";
    }
    return "F";
  }

  public static boolean isPass(BigDecimal gradePoint) {
    return gradePoint != null && gradePoint.compareTo(BigDecimal.ZERO) > 0;
  }

  /** Credit-weighted SGPA for one term. */
  public static Map<String, Object> computeSgpa(List<Map<String, Object>> courseResults, String scaleType) {
    BigDecimal creditSum = BigDecimal.ZERO;
    BigDecimal pointSum = BigDecimal.ZERO;
    List<Map<String, Object>> rows = new ArrayList<>();
    for (Map<String, Object> course : courseResults == null ? List.<Map<String, Object>>of() : courseResults) {
      BigDecimal credits = toDecimal(course.get("credits"));
      BigDecimal percentage = toDecimal(course.get("percentage"));
      if (credits == null || credits.compareTo(BigDecimal.ZERO) <= 0 || percentage == null) {
        continue;
      }
      BigDecimal gp = gradePointFromPercentage(percentage, scaleType);
      String letter = letterGrade(percentage);
      boolean pass = isPass(gp);
      BigDecimal weighted = credits.multiply(gp == null ? BigDecimal.ZERO : gp);
      creditSum = creditSum.add(credits);
      pointSum = pointSum.add(weighted);
      Map<String, Object> row = new LinkedHashMap<>(course);
      row.put("gradePoint", gp);
      row.put("letterGrade", letter);
      row.put("pass", pass);
      rows.add(row);
    }
    BigDecimal sgpa =
        creditSum.compareTo(BigDecimal.ZERO) == 0
            ? null
            : pointSum.divide(creditSum, 3, RoundingMode.HALF_UP);
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("scaleType", scaleType == null || scaleType.isBlank() ? SCALE_TEN : scaleType);
    out.put("earnedCredits", creditSum);
    out.put("gradePoints", pointSum);
    out.put("sgpa", sgpa);
    out.put("courses", rows);
    return out;
  }

  /** Cumulative CGPA from prior cumulative credits/points + this term. */
  public static Map<String, Object> computeCgpa(
      BigDecimal priorCredits, BigDecimal priorPoints, Map<String, Object> termSgpa) {
    BigDecimal earned = toDecimal(termSgpa.get("earnedCredits"));
    BigDecimal points = toDecimal(termSgpa.get("gradePoints"));
    BigDecimal cumCredits =
        (priorCredits == null ? BigDecimal.ZERO : priorCredits)
            .add(earned == null ? BigDecimal.ZERO : earned);
    BigDecimal cumPoints =
        (priorPoints == null ? BigDecimal.ZERO : priorPoints)
            .add(points == null ? BigDecimal.ZERO : points);
    BigDecimal cgpa =
        cumCredits.compareTo(BigDecimal.ZERO) == 0
            ? null
            : cumPoints.divide(cumCredits, 3, RoundingMode.HALF_UP);
    Map<String, Object> out = new LinkedHashMap<>(termSgpa);
    out.put("cumulativeCredits", cumCredits);
    out.put("cumulativeGradePoints", cumPoints);
    out.put("cgpa", cgpa);
    return out;
  }

  public static boolean examEligible(BigDecimal attendancePct) {
    if (attendancePct == null) {
      return false;
    }
    return attendancePct.compareTo(ATTENDANCE_ELIGIBILITY_PCT) >= 0;
  }

  public static BigDecimal combinedPercentage(BigDecimal internalPct, BigDecimal endSemPct,
      BigDecimal internalWeight, BigDecimal endSemWeight) {
    BigDecimal iw = internalWeight == null ? new BigDecimal("40") : internalWeight;
    BigDecimal ew = endSemWeight == null ? new BigDecimal("60") : endSemWeight;
    BigDecimal totalW = iw.add(ew);
    if (totalW.compareTo(BigDecimal.ZERO) == 0) {
      return null;
    }
    BigDecimal i = internalPct == null ? BigDecimal.ZERO : internalPct;
    BigDecimal e = endSemPct == null ? BigDecimal.ZERO : endSemPct;
    return i.multiply(iw).add(e.multiply(ew)).divide(totalW, 2, RoundingMode.HALF_UP);
  }

  private static BigDecimal toDecimal(Object raw) {
    if (raw == null) {
      return null;
    }
    if (raw instanceof BigDecimal bd) {
      return bd;
    }
    if (raw instanceof Number n) {
      return BigDecimal.valueOf(n.doubleValue());
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      return null;
    }
  }
}
