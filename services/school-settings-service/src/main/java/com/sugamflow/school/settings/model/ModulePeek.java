package com.sugamflow.school.settings.model;

import java.util.List;

/**
 * A read-only look at one module document: what the caller's scope resolves to, and which of the
 * three storage tiers actually hold a row. Producing it never writes.
 *
 * @param effective the resolved document ({@code resolvedFrom} is DEFAULT when no tier holds a row)
 * @param tiers one entry per tier, most specific first
 */
public record ModulePeek(ModuleSettings effective, List<TierRow> tiers) {

  /**
   * @param available false when the caller's scope cannot address this tier (no session selected,
   *     no campus selected)
   * @param exists true when a row is stored at exactly this tier
   */
  public record TierRow(String tier, boolean available, boolean exists, String updatedAt) {}
}
