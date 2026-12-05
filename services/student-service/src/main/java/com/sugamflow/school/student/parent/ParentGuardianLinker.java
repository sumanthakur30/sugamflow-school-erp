package com.sugamflow.school.student.parent;

import com.sugamflow.school.student.persistence.entity.StudentRecordEntity;
import com.sugamflow.school.student.service.RelationshipAccessService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Stamps / clears {@code guardians[].userId|username|authUsername} so parent portal scoping works
 * without a separate parent table (D3).
 */
public final class ParentGuardianLinker {

  public static final String GUARDIANS_KEY = RelationshipAccessService.GUARDIANS_KEY;

  private ParentGuardianLinker() {}

  public record StampResult(boolean changed, boolean alreadyLinked) {}

  /**
   * Ensures at least one guardian row carries the parent directory identity. Prefer an already
   * linked row, then a mobile match for {@code parent-&lt;10digits&gt;}, then an unlinked guardian,
   * otherwise append a new guardian.
   */
  @SuppressWarnings("unchecked")
  public static StampResult stamp(
      StudentRecordEntity student, String username, String displayName, String actorUserId) {
    if (student == null || isBlank(username)) {
      return new StampResult(false, false);
    }
    String login = username.trim();
    Map<String, Object> answers =
        student.getAnswers() == null
            ? new LinkedHashMap<>()
            : new LinkedHashMap<>(student.getAnswers());
    List<Map<String, Object>> guardians = copyGuardians(answers.get(GUARDIANS_KEY));

    Map<String, Object> target = findAlreadyLinked(guardians, login);
    boolean already = target != null;
    if (target == null) {
      target = findByMobile(guardians, login);
    }
    if (target == null) {
      target = findUnlinked(guardians);
    }
    if (target == null) {
      target = new LinkedHashMap<>();
      String name = text(displayName);
      if (name == null) {
        name = "Parent";
      }
      target.put("fullName", name);
      target.put("relation", "Guardian");
      guardians.add(target);
    }

    boolean changed = applyIdentity(target, login, displayName);
    if (!changed && already) {
      return new StampResult(false, true);
    }
    if (!changed) {
      return new StampResult(false, already);
    }

    answers.put(GUARDIANS_KEY, guardians);
    student.setAnswers(answers);
    student.setUpdatedAt(Instant.now());
    appendHistory(student, "PARENT_LINKED", "Linked parent login " + login, actorUserId);
    return new StampResult(true, already);
  }

  /** Clears identity fields that match {@code username} on any guardian row. */
  @SuppressWarnings("unchecked")
  public static boolean unstamp(StudentRecordEntity student, String username, String actorUserId) {
    if (student == null || isBlank(username)) {
      return false;
    }
    String login = username.trim();
    Map<String, Object> answers =
        student.getAnswers() == null
            ? new LinkedHashMap<>()
            : new LinkedHashMap<>(student.getAnswers());
    List<Map<String, Object>> guardians = copyGuardians(answers.get(GUARDIANS_KEY));
    boolean changed = false;
    for (Map<String, Object> guardian : guardians) {
      if (!identityOwned(guardian, login)) {
        continue;
      }
      if (guardian.remove("userId") != null) {
        changed = true;
      }
      if (guardian.remove("username") != null) {
        changed = true;
      }
      if (guardian.remove("authUsername") != null) {
        changed = true;
      }
    }
    if (!changed) {
      return false;
    }
    answers.put(GUARDIANS_KEY, guardians);
    student.setAnswers(answers);
    student.setUpdatedAt(Instant.now());
    appendHistory(student, "PARENT_UNLINKED", "Unlinked parent login " + login, actorUserId);
    return true;
  }

  /** True when any guardian identity equals {@code username} (case-insensitive). */
  public static boolean isLinked(Map<String, Object> answers, String username) {
    return RelationshipAccessService.guardianMatches(answers, username);
  }

  static List<Map<String, Object>> copyGuardians(Object raw) {
    List<Map<String, Object>> out = new ArrayList<>();
    if (!(raw instanceof List<?> list)) {
      return out;
    }
    for (Object item : list) {
      if (item instanceof Map<?, ?> map) {
        @SuppressWarnings("unchecked")
        Map<String, Object> copy = new LinkedHashMap<>((Map<String, Object>) map);
        out.add(copy);
      }
    }
    return out;
  }

  private static Map<String, Object> findAlreadyLinked(
      List<Map<String, Object>> guardians, String login) {
    for (Map<String, Object> guardian : guardians) {
      if (identityOwned(guardian, login)) {
        return guardian;
      }
    }
    return null;
  }

  private static Map<String, Object> findByMobile(
      List<Map<String, Object>> guardians, String login) {
    String mobile = mobileFromUsername(login);
    if (mobile == null) {
      return null;
    }
    for (Map<String, Object> guardian : guardians) {
      String gMobile = ParentAccountPlanner.normalizeMobile(text(guardian.get("mobile")));
      if (mobile.equals(gMobile)) {
        return guardian;
      }
    }
    return null;
  }

  private static Map<String, Object> findUnlinked(List<Map<String, Object>> guardians) {
    for (Map<String, Object> guardian : guardians) {
      if (isBlank(text(guardian.get("userId")))
          && isBlank(text(guardian.get("username")))
          && isBlank(text(guardian.get("authUsername")))) {
        return guardian;
      }
    }
    return null;
  }

  private static boolean applyIdentity(
      Map<String, Object> guardian, String login, String displayName) {
    boolean changed = false;
    if (!RelationshipAccessService.identityMatches(text(guardian.get("userId")), login)) {
      guardian.put("userId", login);
      changed = true;
    }
    if (!RelationshipAccessService.identityMatches(text(guardian.get("username")), login)) {
      guardian.put("username", login);
      changed = true;
    }
    if (!RelationshipAccessService.identityMatches(text(guardian.get("authUsername")), login)) {
      guardian.put("authUsername", login);
      changed = true;
    }
    if (!isBlank(displayName)) {
      String name = text(guardian.get("fullName"));
      if (name == null) {
        name = text(guardian.get("name"));
      }
      if (name == null) {
        guardian.put("fullName", displayName.trim());
        changed = true;
      }
    }
    return changed;
  }

  private static boolean identityOwned(Map<String, Object> guardian, String login) {
    return RelationshipAccessService.identityMatches(text(guardian.get("userId")), login)
        || RelationshipAccessService.identityMatches(text(guardian.get("username")), login)
        || RelationshipAccessService.identityMatches(text(guardian.get("authUsername")), login);
  }

  private static String mobileFromUsername(String username) {
    if (username == null) {
      return null;
    }
    String lower = username.trim().toLowerCase(Locale.ROOT);
    if (!lower.startsWith(ParentAccountPlanner.USERNAME_PREFIX)) {
      return null;
    }
    String digits = lower.substring(ParentAccountPlanner.USERNAME_PREFIX.length()).replaceAll("\\D", "");
    return digits.length() == 10 ? digits : null;
  }

  private static void appendHistory(
      StudentRecordEntity student, String type, String message, String actorUserId) {
    List<Map<String, Object>> history =
        student.getHistory() == null
            ? new ArrayList<>()
            : new ArrayList<>(student.getHistory());
    Map<String, Object> event = new LinkedHashMap<>();
    event.put("type", type);
    event.put("at", Instant.now().toString());
    event.put("userId", actorUserId);
    event.put("message", message);
    history.add(event);
    student.setHistory(history);
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }

  private static String text(Object value) {
    if (value == null) {
      return null;
    }
    String text = String.valueOf(value).trim();
    return text.isEmpty() ? null : text;
  }
}
