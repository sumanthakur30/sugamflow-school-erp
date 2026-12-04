package com.sugamflow.school.student.service;

import com.sugamflow.school.student.web.StudentException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/**
 * A student's transport route and stop, kept inside the student answers.
 *
 * <p>Answer keys, all additive:
 *
 * <ul>
 *   <li>{@code transportRouteId} - id of the transport route the student was linked to.
 *   <li>{@code transportRoute} - route key. Older students already carry this from the admission form.
 *   <li>{@code transportRouteName} - route name at the time of linking, so lists need no extra call.
 *   <li>{@code transportStop} - stop name. Before the link it was free text; it still holds that text.
 * </ul>
 *
 * <p>Compatibility rule: a stop without a route id is a legacy stop. It is shown as it was typed and
 * is never cleared or rewritten unless someone changes the route or the stop.
 */
public final class TransportLink {

  public static final String ROUTE_ID = "transportRouteId";
  public static final String ROUTE_KEY = "transportRoute";
  public static final String ROUTE_NAME = "transportRouteName";
  public static final String STOP = "transportStop";

  static final int MAX_LENGTH = 191;

  private TransportLink() {}

  /** Read side used by the directory and exports. Never null values, so callers need no checks. */
  public static Map<String, Object> view(Map<String, Object> answers) {
    Map<String, Object> source = answers == null ? Map.of() : answers;
    String routeId = text(source.get(ROUTE_ID));
    String routeKey = text(source.get(ROUTE_KEY));
    String routeName = text(source.get(ROUTE_NAME));
    String stop = text(source.get(STOP));
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("transportRouteId", routeId);
    out.put("transportRouteKey", routeKey);
    out.put("transportRoute", !routeName.isEmpty() ? routeName : routeKey);
    out.put("transportStop", stop);
    out.put("transportLinked", !routeId.isEmpty());
    out.put("transportStopLegacy", !stop.isEmpty() && routeId.isEmpty());
    return out;
  }

  /**
   * Write side. Validates lengths and keeps a stop from outliving its route: when the route changes
   * and the request does not also set a stop, the old stop no longer belongs to the new route.
   *
   * @param answers merged answers about to be saved
   * @param before answers as stored
   * @param incoming only what the request sent
   */
  public static void applyOnUpdate(
      Map<String, Object> answers, Map<String, Object> before, Map<String, Object> incoming) {
    for (String key : new String[] {ROUTE_ID, ROUTE_KEY, ROUTE_NAME, STOP}) {
      if (!incoming.containsKey(key)) {
        continue;
      }
      String value = text(incoming.get(key));
      if (value.length() > MAX_LENGTH) {
        throw new StudentException("VALIDATION", "Transport value is too long (" + key + ")");
      }
      answers.put(key, value);
    }
    if (routeChanged(before, incoming) && !incoming.containsKey(STOP) && before.containsKey(STOP)) {
      answers.put(STOP, "");
    }
  }

  /**
   * A student with no linked route yet (legacy) has a stop that belongs to nothing, so linking a
   * route to it never counts as a change and never clears the stop.
   */
  private static boolean routeChanged(Map<String, Object> before, Map<String, Object> incoming) {
    String previousId = text(before.get(ROUTE_ID));
    if (!previousId.isEmpty()) {
      String nextId = incoming.containsKey(ROUTE_ID) ? text(incoming.get(ROUTE_ID)) : previousId;
      return !Objects.equals(previousId, nextId);
    }
    String previousKey = text(before.get(ROUTE_KEY));
    if (previousKey.isEmpty() || !incoming.containsKey(ROUTE_KEY)) {
      return false;
    }
    return !Objects.equals(previousKey, text(incoming.get(ROUTE_KEY)));
  }

  private static String text(Object value) {
    return value == null ? "" : String.valueOf(value).trim();
  }
}
