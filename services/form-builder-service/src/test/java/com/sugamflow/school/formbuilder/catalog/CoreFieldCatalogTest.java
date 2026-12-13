package com.sugamflow.school.formbuilder.catalog;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

class CoreFieldCatalogTest {

  @Test
  void catalogHasStableUniqueKeysAndSeedDefaults() {
    List<Map<String, Object>> all = CoreFieldCatalog.all();
    assertFalse(all.isEmpty());
    Set<String> keys = new HashSet<>();
    for (Map<String, Object> def : all) {
      String key = String.valueOf(def.get("key"));
      assertTrue(keys.add(key), "duplicate key " + key);
      assertTrue(def.containsKey("label"));
      assertTrue(def.containsKey("type"));
      assertTrue(def.containsKey("group"));
      assertTrue(def.containsKey("rendererId"));
      assertTrue(def.containsKey("defaultEnabled"));
      assertTrue(def.containsKey("showInListing"));
    }
    assertTrue(keys.contains("fullName"));
    assertTrue(keys.contains("fatherName"));
    assertTrue(keys.contains("admissionNo"));
    assertTrue(keys.contains("bloodGroup"));
    assertTrue(keys.contains("documentsComplete"));
    assertTrue(keys.contains("studentPhoto"));
    assertTrue(keys.contains("birthCertificate"));
    assertTrue(keys.contains("aadhaarCard"));

    Map<String, Object> photo = CoreFieldCatalog.find("studentPhoto").orElseThrow();
    assertEquals("IMAGE", photo.get("type"));
    assertEquals("Documents", photo.get("group"));
    assertEquals(true, photo.get("defaultMandatory"));

    Map<String, Object> fullName = CoreFieldCatalog.find("fullName").orElseThrow();
    assertEquals(true, fullName.get("defaultEnabled"));
    assertEquals(true, fullName.get("showInListing"));
    assertEquals("Applicant", fullName.get("group"));

    Map<String, Object> bloodGroup = CoreFieldCatalog.find("bloodGroup").orElseThrow();
    assertEquals("DROPDOWN", bloodGroup.get("type"));
    assertEquals("Applicant", bloodGroup.get("group"));
    assertEquals(true, bloodGroup.get("defaultEnabled"));
    assertEquals(false, bloodGroup.get("showInListing"));

    Map<String, Object> email = CoreFieldCatalog.find("email").orElseThrow();
    assertEquals(false, email.get("showInListing"));

    Map<String, Object> aadhaar = CoreFieldCatalog.find("aadhaar").orElseThrow();
    assertEquals(false, aadhaar.get("defaultEnabled"));
  }

  @Test
  void groupFilterIsCaseInsensitive() {
    List<Map<String, Object>> academic = CoreFieldCatalog.byGroup("academic");
    assertFalse(academic.isEmpty());
    assertTrue(academic.stream().allMatch(d -> "Academic".equals(d.get("group"))));
    assertTrue(CoreFieldCatalog.find("missing").isEmpty());
  }
}
