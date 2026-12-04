package com.sugamflow.school.fee.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * One fee summary for the admin dashboard and the finance page. Cash, online and other always add
 * up to the collected total, and pending rows never carry a zero balance.
 */
public final class FeeSummaryFigures {

  public static final int TOP_PENDING_LIMIT = 5;

  private static final String[] ONLINE_MARKERS = {
    "UPI", "CARD", "NET", "ONLINE", "GATEWAY", "NEFT", "RTGS", "IMPS", "BANK", "WALLET", "QR",
    "RAZORPAY", "PAYTM", "PHONEPE", "GPAY"
  };

  private FeeSummaryFigures() {}

  public record ModeAmount(String mode, double amount) {}

  public record Inputs(
      double totalCollected,
      double collectedToday,
      double collectedMonthToDate,
      double collectedPrevMonthToDate,
      double pendingFees,
      double overdueFees,
      long pendingCount,
      List<ModeAmount> modes,
      List<Map<String, Object>> pendingRows) {}

  public static Map<String, Object> build(Inputs in) {
    double total = round(Math.max(0, in.totalCollected()));
    double cash = 0;
    double online = 0;
    List<Map<String, Object>> modes = new ArrayList<>();
    for (ModeAmount m : in.modes() == null ? List.<ModeAmount>of() : in.modes()) {
      if (m == null || !(m.amount() > 0)) {
        continue;
      }
      String bucket = bucket(m.mode());
      if ("CASH".equals(bucket)) {
        cash += m.amount();
      } else if ("ONLINE".equals(bucket)) {
        online += m.amount();
      }
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("mode", m.mode() == null || m.mode().isBlank() ? "OTHER" : m.mode().trim());
      row.put("bucket", bucket);
      row.put("amount", round(m.amount()));
      modes.add(row);
    }
    cash = round(Math.min(cash, total));
    online = round(Math.min(online, Math.max(0, total - cash)));
    double other = round(Math.max(0, total - cash - online));

    double pending = round(Math.max(0, in.pendingFees()));
    List<Map<String, Object>> topPending = new ArrayList<>();
    for (Map<String, Object> row : in.pendingRows() == null ? List.<Map<String, Object>>of() : in.pendingRows()) {
      if (row == null || !(toDouble(row.get("dueAmount")) > 0)) {
        continue;
      }
      topPending.add(row);
    }
    topPending.sort((a, b) -> Double.compare(toDouble(b.get("dueAmount")), toDouble(a.get("dueAmount"))));
    if (topPending.size() > TOP_PENDING_LIMIT) {
      topPending = new ArrayList<>(topPending.subList(0, TOP_PENDING_LIMIT));
    }

    double base = total + pending;
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("totalCollected", total);
    out.put("collectedToday", round(in.collectedToday()));
    out.put("collectedThisMonth", round(in.collectedMonthToDate()));
    out.put("collectedPrevMonthToDate", round(in.collectedPrevMonthToDate()));
    out.put("monthDelta", monthDelta(in.collectedMonthToDate(), in.collectedPrevMonthToDate()));
    out.put("pendingFees", pending);
    out.put("overdueFees", round(Math.max(0, in.overdueFees())));
    out.put("pendingCount", Math.max(0, in.pendingCount()));
    out.put("cashAmount", cash);
    out.put("onlineAmount", online);
    out.put("otherAmount", other);
    out.put("progress", base > 0 ? (int) Math.round(total / base * 100) : 0);
    out.put("paymentModes", modes);
    out.put("topPending", topPending);
    return out;
  }

  /** Month to date against the same days of last month; null when last month has nothing to compare. */
  static Integer monthDelta(double monthToDate, double prevMonthToDate) {
    if (!(prevMonthToDate > 0)) {
      return null;
    }
    return (int) Math.round((monthToDate - prevMonthToDate) / prevMonthToDate * 100);
  }

  static String bucket(String mode) {
    String m = mode == null ? "" : mode.toUpperCase(Locale.ROOT);
    if (m.contains("CASH")) {
      return "CASH";
    }
    for (String marker : ONLINE_MARKERS) {
      if (m.contains(marker)) {
        return "ONLINE";
      }
    }
    return "OTHER";
  }

  private static double toDouble(Object v) {
    if (v == null) return 0d;
    if (v instanceof Number n) return n.doubleValue();
    try {
      return Double.parseDouble(String.valueOf(v));
    } catch (NumberFormatException e) {
      return 0d;
    }
  }

  private static double round(double v) {
    return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP).doubleValue();
  }
}
