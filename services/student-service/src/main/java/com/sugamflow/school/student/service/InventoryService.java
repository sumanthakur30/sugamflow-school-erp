package com.sugamflow.school.student.service;

import com.sugamflow.school.common.tenant.TenantContext;
import com.sugamflow.school.common.tenant.TenantScope;
import com.sugamflow.school.student.inventory.InventoryRules;
import com.sugamflow.school.student.persistence.entity.InventoryAssetEntity;
import com.sugamflow.school.student.persistence.entity.InventoryItemEntity;
import com.sugamflow.school.student.persistence.entity.InventoryMovementEntity;
import com.sugamflow.school.student.persistence.repo.InventoryAssetRepository;
import com.sugamflow.school.student.persistence.repo.InventoryItemRepository;
import com.sugamflow.school.student.persistence.repo.InventoryMovementRepository;
import com.sugamflow.school.student.web.StudentException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InventoryService {

  private final InventoryItemRepository items;
  private final InventoryAssetRepository assets;
  private final InventoryMovementRepository movements;

  public InventoryService(
      InventoryItemRepository items,
      InventoryAssetRepository assets,
      InventoryMovementRepository movements) {
    this.items = items;
    this.assets = assets;
    this.movements = movements;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> summary() {
    TenantScope scope = TenantContext.require();
    List<InventoryItemEntity> itemRows = items.findByOrganizationIdOrderByNameAsc(scope.organizationId());
    List<InventoryAssetEntity> assetRows =
        assets.findByOrganizationIdOrderByNameAsc(scope.organizationId());
    long lowStock =
        itemRows.stream()
            .filter(row -> InventoryRules.isLowStock(row.getQuantity(), row.getReorderLevel()))
            .count();
    long inRepair =
        assetRows.stream().filter(row -> "IN_REPAIR".equalsIgnoreCase(row.getStatus())).count();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("itemCount", itemRows.size());
    out.put("assetCount", assetRows.size());
    out.put("lowStockCount", lowStock);
    out.put("inRepairCount", inRepair);
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listItems() {
    TenantScope scope = TenantContext.require();
    List<Map<String, Object>> out = new ArrayList<>();
    for (InventoryItemEntity row : items.findByOrganizationIdOrderByNameAsc(scope.organizationId())) {
      out.add(toItemDto(row));
    }
    return out;
  }

  @Transactional
  public Map<String, Object> saveItem(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    UUID id = parseUuid(body.get("id"));
    InventoryItemEntity entity;
    if (id != null) {
      entity =
          items
              .findByIdAndOrganizationId(id, scope.organizationId())
              .orElseThrow(() -> new StudentException("NOT_FOUND", "Inventory item not found"));
    } else {
      entity = new InventoryItemEntity();
      entity.setId(UUID.randomUUID());
      entity.setOrganizationId(scope.organizationId());
      entity.setBranchId(scope.branchId());
      entity.setCreatedAt(Instant.now());
      entity.setCreatedBy(scope.userId());
      entity.setQuantity(BigDecimal.ZERO);
    }
    String sku = InventoryRules.normalizeSku(string(body.get("sku")));
    if ((id == null || !sku.equalsIgnoreCase(entity.getSku()))
        && items.existsByOrganizationIdAndSkuIgnoreCase(scope.organizationId(), sku)) {
      throw new StudentException("CONFLICT", "SKU already exists: " + sku);
    }
    try {
      entity.setSku(sku);
      entity.setName(requireText(body.get("name"), "Name is required"));
      entity.setCategory(blankTo(string(body.get("category")), "GENERAL"));
      entity.setUnit(blankTo(string(body.get("unit")), "PCS"));
      entity.setReorderLevel(decimalOr(body.get("reorderLevel"), entity.getReorderLevel()));
      entity.setUnitCost(nullableDecimal(body.get("unitCost")));
      entity.setLocation(blankToNull(string(body.get("location"))));
      entity.setStatus(
          InventoryRules.normalizeStatus(
              string(body.get("status")), InventoryRules.ITEM_STATUSES, "ACTIVE"));
      entity.setNotes(blankToNull(string(body.get("notes"))));
      if (id == null && body.get("quantity") != null) {
        entity.setQuantity(decimalOr(body.get("quantity"), BigDecimal.ZERO));
      }
    } catch (IllegalArgumentException ex) {
      throw new StudentException("VALIDATION", ex.getMessage());
    }
    entity.setUpdatedAt(Instant.now());
    return toItemDto(items.save(entity));
  }

  @Transactional
  public Map<String, Object> moveStock(UUID itemId, Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    InventoryItemEntity item =
        items
            .findByIdAndOrganizationId(itemId, scope.organizationId())
            .orElseThrow(() -> new StudentException("NOT_FOUND", "Inventory item not found"));
    String type;
    BigDecimal qty;
    BigDecimal next;
    try {
      type = InventoryRules.normalizeMovementType(string(body.get("movementType")));
      qty = decimalOr(body.get("quantity"), null);
      next = InventoryRules.applyMovement(item.getQuantity(), type, qty);
    } catch (IllegalArgumentException ex) {
      throw new StudentException("VALIDATION", ex.getMessage());
    }
    item.setQuantity(next);
    item.setUpdatedAt(Instant.now());
    items.save(item);

    InventoryMovementEntity movement = new InventoryMovementEntity();
    movement.setId(UUID.randomUUID());
    movement.setOrganizationId(scope.organizationId());
    movement.setBranchId(scope.branchId());
    movement.setItemId(item.getId());
    movement.setMovementType(type);
    movement.setQuantity(
        "ADJUST".equals(type) ? next : InventoryRules.requirePositiveQty(qty));
    movement.setBalanceAfter(next);
    movement.setReferenceNote(blankToNull(string(body.get("referenceNote"))));
    movement.setCreatedBy(scope.userId());
    movement.setCreatedAt(Instant.now());
    movements.save(movement);

    Map<String, Object> out = toItemDto(item);
    out.put("movementId", movement.getId().toString());
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listMovements(UUID itemId) {
    TenantScope scope = TenantContext.require();
    items
        .findByIdAndOrganizationId(itemId, scope.organizationId())
        .orElseThrow(() -> new StudentException("NOT_FOUND", "Inventory item not found"));
    List<Map<String, Object>> out = new ArrayList<>();
    for (InventoryMovementEntity row :
        movements.findTop50ByOrganizationIdAndItemIdOrderByCreatedAtDesc(
            scope.organizationId(), itemId)) {
      Map<String, Object> dto = new LinkedHashMap<>();
      dto.put("id", row.getId().toString());
      dto.put("movementType", row.getMovementType());
      dto.put("quantity", row.getQuantity());
      dto.put("balanceAfter", row.getBalanceAfter());
      dto.put("referenceNote", row.getReferenceNote());
      dto.put("createdBy", row.getCreatedBy());
      dto.put("createdAt", row.getCreatedAt());
      out.add(dto);
    }
    return out;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> listAssets() {
    TenantScope scope = TenantContext.require();
    List<Map<String, Object>> out = new ArrayList<>();
    for (InventoryAssetEntity row :
        assets.findByOrganizationIdOrderByNameAsc(scope.organizationId())) {
      out.add(toAssetDto(row));
    }
    return out;
  }

  @Transactional
  public Map<String, Object> saveAsset(Map<String, Object> body) {
    TenantScope scope = TenantContext.require();
    UUID id = parseUuid(body.get("id"));
    InventoryAssetEntity entity;
    if (id != null) {
      entity =
          assets
              .findByIdAndOrganizationId(id, scope.organizationId())
              .orElseThrow(() -> new StudentException("NOT_FOUND", "Asset not found"));
    } else {
      entity = new InventoryAssetEntity();
      entity.setId(UUID.randomUUID());
      entity.setOrganizationId(scope.organizationId());
      entity.setBranchId(scope.branchId());
      entity.setCreatedAt(Instant.now());
      entity.setCreatedBy(scope.userId());
    }
    String tag = InventoryRules.normalizeAssetTag(string(body.get("assetTag")));
    if ((id == null || !tag.equalsIgnoreCase(entity.getAssetTag()))
        && assets.existsByOrganizationIdAndAssetTagIgnoreCase(scope.organizationId(), tag)) {
      throw new StudentException("CONFLICT", "Asset tag already exists: " + tag);
    }
    try {
      entity.setAssetTag(tag);
      entity.setName(requireText(body.get("name"), "Name is required"));
      entity.setCategory(blankTo(string(body.get("category")), "EQUIPMENT"));
      entity.setSerialNo(blankToNull(string(body.get("serialNo"))));
      entity.setAssignedTo(blankToNull(string(body.get("assignedTo"))));
      entity.setLocation(blankToNull(string(body.get("location"))));
      entity.setPurchaseDate(parseDate(body.get("purchaseDate")));
      entity.setPurchaseCost(nullableDecimal(body.get("purchaseCost")));
      entity.setConditionLabel(blankTo(string(body.get("conditionLabel")), "GOOD"));
      entity.setStatus(
          InventoryRules.normalizeStatus(
              string(body.get("status")), InventoryRules.ASSET_STATUSES, "IN_SERVICE"));
      entity.setNotes(blankToNull(string(body.get("notes"))));
    } catch (IllegalArgumentException ex) {
      throw new StudentException("VALIDATION", ex.getMessage());
    }
    entity.setUpdatedAt(Instant.now());
    return toAssetDto(assets.save(entity));
  }

  private Map<String, Object> toItemDto(InventoryItemEntity row) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", row.getId().toString());
    dto.put("sku", row.getSku());
    dto.put("name", row.getName());
    dto.put("category", row.getCategory());
    dto.put("unit", row.getUnit());
    dto.put("quantity", row.getQuantity());
    dto.put("reorderLevel", row.getReorderLevel());
    dto.put("unitCost", row.getUnitCost());
    dto.put("location", row.getLocation());
    dto.put("status", row.getStatus());
    dto.put("notes", row.getNotes());
    dto.put("lowStock", InventoryRules.isLowStock(row.getQuantity(), row.getReorderLevel()));
    dto.put("updatedAt", row.getUpdatedAt());
    return dto;
  }

  private Map<String, Object> toAssetDto(InventoryAssetEntity row) {
    Map<String, Object> dto = new LinkedHashMap<>();
    dto.put("id", row.getId().toString());
    dto.put("assetTag", row.getAssetTag());
    dto.put("name", row.getName());
    dto.put("category", row.getCategory());
    dto.put("serialNo", row.getSerialNo());
    dto.put("assignedTo", row.getAssignedTo());
    dto.put("location", row.getLocation());
    dto.put("purchaseDate", row.getPurchaseDate() == null ? null : row.getPurchaseDate().toString());
    dto.put("purchaseCost", row.getPurchaseCost());
    dto.put("conditionLabel", row.getConditionLabel());
    dto.put("status", row.getStatus());
    dto.put("notes", row.getNotes());
    dto.put("updatedAt", row.getUpdatedAt());
    return dto;
  }

  private static UUID parseUuid(Object raw) {
    if (raw == null) {
      return null;
    }
    String value = String.valueOf(raw).trim();
    if (value.isBlank() || "null".equalsIgnoreCase(value)) {
      return null;
    }
    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException ex) {
      throw new StudentException("VALIDATION", "Invalid id");
    }
  }

  private static LocalDate parseDate(Object raw) {
    String value = string(raw);
    if (value.isBlank()) {
      return null;
    }
    return LocalDate.parse(value);
  }

  private static String requireText(Object raw, String message) {
    String value = string(raw).trim();
    if (value.isBlank()) {
      throw new StudentException("VALIDATION", message);
    }
    return value;
  }

  private static String string(Object raw) {
    return raw == null ? "" : String.valueOf(raw);
  }

  private static String blankTo(String raw, String fallback) {
    return raw == null || raw.isBlank() ? fallback : raw.trim();
  }

  private static String blankToNull(String raw) {
    return raw == null || raw.isBlank() ? null : raw.trim();
  }

  private static BigDecimal decimalOr(Object raw, BigDecimal fallback) {
    if (raw == null || String.valueOf(raw).isBlank()) {
      return fallback;
    }
    try {
      return new BigDecimal(String.valueOf(raw).trim());
    } catch (NumberFormatException ex) {
      throw new StudentException("VALIDATION", "Invalid number: " + raw);
    }
  }

  private static BigDecimal nullableDecimal(Object raw) {
    if (raw == null || String.valueOf(raw).isBlank()) {
      return null;
    }
    return decimalOr(raw, null);
  }
}
