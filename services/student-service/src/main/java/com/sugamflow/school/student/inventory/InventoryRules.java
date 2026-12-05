package com.sugamflow.school.student.inventory;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Set;

/** Pure validation helpers for campus inventory / assets. */
public final class InventoryRules {

  public static final Set<String> ITEM_STATUSES = Set.of("ACTIVE", "INACTIVE", "DISCONTINUED");
  public static final Set<String> ASSET_STATUSES =
      Set.of("IN_SERVICE", "IN_REPAIR", "RETIRED", "LOST");
  public static final Set<String> MOVEMENT_TYPES =
      Set.of("IN", "OUT", "ADJUST", "ISSUE", "RETURN");

  private InventoryRules() {}

  public static String normalizeSku(String raw) {
    String value = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    if (value.isBlank()) {
      throw new IllegalArgumentException("SKU is required");
    }
    if (value.length() > 64) {
      throw new IllegalArgumentException("SKU must be 64 characters or fewer");
    }
    return value;
  }

  public static String normalizeAssetTag(String raw) {
    String value = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    if (value.isBlank()) {
      throw new IllegalArgumentException("Asset tag is required");
    }
    if (value.length() > 64) {
      throw new IllegalArgumentException("Asset tag must be 64 characters or fewer");
    }
    return value;
  }

  public static String normalizeStatus(String raw, Set<String> allowed, String fallback) {
    String value =
        raw == null || raw.isBlank()
            ? fallback
            : raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_');
    if (!allowed.contains(value)) {
      throw new IllegalArgumentException("Unsupported status: " + value);
    }
    return value;
  }

  public static String normalizeMovementType(String raw) {
    String value = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    if (!MOVEMENT_TYPES.contains(value)) {
      throw new IllegalArgumentException("Unsupported movement type: " + raw);
    }
    return value;
  }

  public static BigDecimal requirePositiveQty(BigDecimal qty) {
    BigDecimal value = qty == null ? BigDecimal.ZERO : qty.setScale(2, RoundingMode.HALF_UP);
    if (value.compareTo(BigDecimal.ZERO) <= 0) {
      throw new IllegalArgumentException("Quantity must be greater than zero");
    }
    return value;
  }

  public static BigDecimal applyMovement(BigDecimal onHand, String type, BigDecimal qty) {
    BigDecimal balance = onHand == null ? BigDecimal.ZERO : onHand;
    BigDecimal amount = requirePositiveQty(qty);
    return switch (type) {
      case "IN", "RETURN" -> balance.add(amount);
      case "OUT", "ISSUE" -> {
        BigDecimal next = balance.subtract(amount);
        if (next.compareTo(BigDecimal.ZERO) < 0) {
          throw new IllegalArgumentException("Insufficient stock for this movement");
        }
        yield next;
      }
      case "ADJUST" -> amount; // absolute set
      default -> throw new IllegalArgumentException("Unsupported movement type: " + type);
    };
  }

  public static boolean isLowStock(BigDecimal quantity, BigDecimal reorderLevel) {
    BigDecimal qty = quantity == null ? BigDecimal.ZERO : quantity;
    BigDecimal level = reorderLevel == null ? BigDecimal.ZERO : reorderLevel;
    return qty.compareTo(level) <= 0;
  }
}
