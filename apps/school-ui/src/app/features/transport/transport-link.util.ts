/**
 * A student's transport route and stop.
 *
 * Routes come from the transport route list (`/api/transport/routes`), with the older route
 * definitions (`/api/transport/ops/routes`) added for keys that list does not have. Stops are the
 * stops of the chosen route. A stop typed before this link existed is a legacy value: it stays
 * visible and selectable until someone picks a stop from the route.
 */
export interface RouteChoice {
  /** Transport route id. Empty for a route that only exists as an older definition. */
  id: string;
  key: string;
  label: string;
  stops: string[];
}

export interface TransportSelection {
  routeId: string;
  routeKey: string;
  routeName: string;
  stop: string;
}

export interface StopOption {
  value: string;
  label: string;
  legacy: boolean;
}

export const EMPTY_TRANSPORT_SELECTION: TransportSelection = {
  routeId: '',
  routeKey: '',
  routeName: '',
  stop: '',
};

const text = (value: unknown): string => (value == null ? '' : String(value).trim());

/** Stops arrive as a list (route definitions) or as one comma or line separated string (route master). */
export function parseStops(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw : text(raw).split(/[,\n;]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const name = text(part);
    const folded = name.toLowerCase();
    if (!name || seen.has(folded)) continue;
    seen.add(folded);
    out.push(name);
  }
  return out;
}

export function buildRouteChoices(routes: any[] | null | undefined, definitions: any[] | null | undefined): RouteChoice[] {
  const out: RouteChoice[] = [];
  const keys = new Set<string>();
  for (const row of routes ?? []) {
    const id = text(row?.id);
    const key = text(row?.routeKey);
    if (!id && !key) continue;
    out.push({ id, key, label: text(row?.routeName) || key, stops: parseStops(row?.stops) });
    if (key) keys.add(key.toLowerCase());
  }
  for (const row of definitions ?? []) {
    const payload = row?.payload && typeof row.payload === 'object' ? row.payload : {};
    const key = text(row?.definitionKey || payload.definitionKey || row?.key);
    if (!key || keys.has(key.toLowerCase())) continue;
    out.push({
      id: '',
      key,
      label: text(payload.name || payload.label || row?.name || row?.label) || key,
      stops: parseStops(payload.stops ?? row?.stops),
    });
    keys.add(key.toLowerCase());
  }
  return out;
}

/** Value used by a route `<select>`; the id when there is one, otherwise the key. */
export function choiceValue(choice: RouteChoice): string {
  return choice.id || `key:${choice.key}`;
}

export function selectionFromAnswers(answers: Record<string, unknown> | null | undefined): TransportSelection {
  const a = answers ?? {};
  return {
    routeId: text(a['transportRouteId']),
    routeKey: text(a['transportRoute']),
    routeName: text(a['transportRouteName']),
    stop: text(a['transportStop']),
  };
}

export function findChoice(choices: RouteChoice[], selection: TransportSelection): RouteChoice | undefined {
  if (selection.routeId) {
    const byId = choices.find((c) => c.id === selection.routeId);
    if (byId) return byId;
  }
  if (selection.routeKey) {
    const key = selection.routeKey.toLowerCase();
    return choices.find((c) => c.key.toLowerCase() === key);
  }
  return undefined;
}

/** The value the route select should show; empty when the stored route is not in the list. */
export function selectedRouteValue(choices: RouteChoice[], selection: TransportSelection): string {
  const choice = findChoice(choices, selection);
  return choice ? choiceValue(choice) : '';
}

/** Choosing a route drops the old stop, because that stop belonged to the old route. */
export function selectRoute(choices: RouteChoice[], value: string, current: TransportSelection): TransportSelection {
  const choice = choices.find((c) => choiceValue(c) === value);
  if (!choice) return { ...EMPTY_TRANSPORT_SELECTION };
  const hadRoute = !!(current.routeId || current.routeKey);
  const same = findChoice(choices, current) === choice;
  return {
    routeId: choice.id,
    routeKey: choice.key,
    routeName: choice.label,
    // A typed stop with no route yet is kept until a stop is picked from the route.
    stop: same || !hadRoute ? current.stop : '',
  };
}

export function selectStop(selection: TransportSelection, stop: string): TransportSelection {
  return { ...selection, stop: text(stop) };
}

/** Stops of the chosen route, plus the stored stop when the route no longer lists it (a legacy value). */
export function stopOptions(choices: RouteChoice[], selection: TransportSelection): StopOption[] {
  const choice = findChoice(choices, selection);
  const options: StopOption[] = (choice?.stops ?? []).map((s) => ({ value: s, label: s, legacy: false }));
  const current = selection.stop;
  if (current && !options.some((o) => o.value.toLowerCase() === current.toLowerCase())) {
    options.unshift({ value: current, label: `${current} (not on this route)`, legacy: true });
  }
  return options;
}

/** True when the student has a stop but no linked route: the free text from before this field was linked. */
export function isLegacyStop(selection: TransportSelection): boolean {
  return !!selection.stop && !selection.routeId;
}

/** Answer keys the student update and admission APIs store. */
export function toAnswers(selection: TransportSelection): Record<string, string> {
  return {
    transportRouteId: selection.routeId,
    transportRoute: selection.routeKey,
    transportRouteName: selection.routeName,
    transportStop: selection.stop,
  };
}

/** Readable line for lists and the profile, for example "City Center Route A - Market". */
export function describeTransport(selection: TransportSelection): string {
  const route = selection.routeName || selection.routeKey;
  if (route && selection.stop) return `${route} - ${selection.stop}`;
  return route || selection.stop;
}
