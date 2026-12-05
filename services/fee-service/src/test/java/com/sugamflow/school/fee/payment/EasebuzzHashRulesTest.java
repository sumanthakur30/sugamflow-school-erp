package com.sugamflow.school.fee.payment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class EasebuzzHashRulesTest {

  @Test
  void initiateHashIsStableSha512() {
    String hash =
        EasebuzzHashRules.initiateHash(
            "key123", "txn-1", "100.00", "Registration", "Asha", "asha@example.com", "salt9");
    assertEquals(128, hash.length());
    assertEquals(
        hash,
        EasebuzzHashRules.initiateHash(
            "key123", "txn-1", "100.00", "Registration", "Asha", "asha@example.com", "salt9"));
    assertFalse(
        hash.equals(
            EasebuzzHashRules.initiateHash(
                "key123", "txn-2", "100.00", "Registration", "Asha", "asha@example.com", "salt9")));
  }

  @Test
  void sha512LowerHex() {
    String hash = EasebuzzHashRules.sha512("abc");
    assertTrue(hash.matches("[0-9a-f]{128}"));
  }
}
