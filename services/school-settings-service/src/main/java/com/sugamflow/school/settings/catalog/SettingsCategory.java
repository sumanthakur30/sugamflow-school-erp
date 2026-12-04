package com.sugamflow.school.settings.catalog;

import java.util.List;
import java.util.Set;

/**
 * One of the 23 Settings Control Centre categories.
 *
 * @param modules module-settings keys this category edits as typed forms; empty when the category is
 *     managed on its own existing screen
 * @param roles upper-case role codes that may open the category (config admins always may)
 * @param permissions School permission codes that also grant access
 */
public record SettingsCategory(
    String key,
    String title,
    String description,
    String scope,
    List<String> modules,
    Set<String> roles,
    Set<String> permissions) {}
