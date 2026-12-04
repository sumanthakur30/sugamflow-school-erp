import {
  buildRouteChoices,
  choiceValue,
  describeTransport,
  findChoice,
  isLegacyStop,
  parseStops,
  selectedRouteValue,
  selectionFromAnswers,
  selectRoute,
  selectStop,
  stopOptions,
  toAnswers,
} from './transport-link.util';

const ROUTES = [
  { id: 'r-1', routeKey: 'route_a', routeName: 'City Center Route A', stops: 'Campus, Market, Station' },
  { id: 'r-2', routeKey: 'route_b', routeName: 'North Route', stops: '' },
];
const DEFINITIONS = [
  { definitionKey: 'route_a', payload: { name: 'Old A', stops: ['X'] } },
  { definitionKey: 'route_c', payload: { name: 'Legacy C', stops: ['Dairy', 'Temple'] } },
];

describe('parseStops', () => {
  it('splits commas and lines, trims, and drops blanks and repeats', () => {
    expect(parseStops(' Campus, Market ,,market\nStation ')).toEqual(['Campus', 'Market', 'Station']);
  });
  it('accepts a list and null', () => {
    expect(parseStops(['A', ' ', 'B'])).toEqual(['A', 'B']);
    expect(parseStops(null)).toEqual([]);
  });
});

describe('buildRouteChoices', () => {
  const choices = buildRouteChoices(ROUTES, DEFINITIONS);
  it('lists transport routes first and adds definitions only for keys not already present', () => {
    expect(choices.map((c) => c.key)).toEqual(['route_a', 'route_b', 'route_c']);
    expect(choices[0].label).toBe('City Center Route A');
  });
  it('keeps the definition stops for definition-only routes', () => {
    expect(choices[2]).toEqual({ id: '', key: 'route_c', label: 'Legacy C', stops: ['Dairy', 'Temple'] });
  });
  it('uses the key as the select value when a route has no id', () => {
    expect(choiceValue(choices[2])).toBe('key:route_c');
    expect(choiceValue(choices[0])).toBe('r-1');
  });
  it('survives empty or missing lists', () => {
    expect(buildRouteChoices(null, undefined)).toEqual([]);
  });
});

describe('route then stop', () => {
  const choices = buildRouteChoices(ROUTES, DEFINITIONS);
  const none = selectionFromAnswers({});

  it('picking a route fills id, key and name, with no stop yet', () => {
    const sel = selectRoute(choices, 'r-1', none);
    expect(sel).toEqual({ routeId: 'r-1', routeKey: 'route_a', routeName: 'City Center Route A', stop: '' });
    expect(stopOptions(choices, sel).map((o) => o.value)).toEqual(['Campus', 'Market', 'Station']);
  });
  it('picking a stop keeps the route', () => {
    const sel = selectStop(selectRoute(choices, 'r-1', none), 'Market');
    expect(toAnswers(sel)).toEqual({
      transportRouteId: 'r-1',
      transportRoute: 'route_a',
      transportRouteName: 'City Center Route A',
      transportStop: 'Market',
    });
  });
  it('changing the route clears the stop, choosing the same route keeps it', () => {
    const onA = selectStop(selectRoute(choices, 'r-1', none), 'Market');
    expect(selectRoute(choices, 'r-2', onA).stop).toBe('');
    expect(selectRoute(choices, 'r-1', onA).stop).toBe('Market');
  });
  it('choosing the blank option clears everything', () => {
    const onA = selectStop(selectRoute(choices, 'r-1', none), 'Market');
    expect(toAnswers(selectRoute(choices, '', onA))).toEqual({
      transportRouteId: '',
      transportRoute: '',
      transportRouteName: '',
      transportStop: '',
    });
  });
  it('a route with no stops offers none, so the picker can fall back to typing', () => {
    expect(stopOptions(choices, selectRoute(choices, 'r-2', none))).toEqual([]);
  });
});

describe('old free-text values', () => {
  const choices = buildRouteChoices(ROUTES, DEFINITIONS);

  it('a student with only a typed stop is legacy and the text is kept as an option', () => {
    const sel = selectionFromAnswers({ transportStop: 'Main Gate' });
    expect(isLegacyStop(sel)).toBe(true);
    expect(stopOptions(choices, sel)).toEqual([
      { value: 'Main Gate', label: 'Main Gate (not on this route)', legacy: true },
    ]);
    expect(describeTransport(sel)).toBe('Main Gate');
  });
  it('a route key from the old admission form still selects that route', () => {
    const sel = selectionFromAnswers({ transportRoute: 'route_a', transportStop: 'Market' });
    expect(findChoice(choices, sel)?.id).toBe('r-1');
    expect(selectedRouteValue(choices, sel)).toBe('r-1');
    expect(stopOptions(choices, sel).find((o) => o.value === 'Market')?.legacy).toBe(false);
  });
  it('linking the same route to a legacy student keeps the typed stop', () => {
    const sel = selectionFromAnswers({ transportRoute: 'route_a', transportStop: 'Market' });
    const linked = selectRoute(choices, 'r-1', sel);
    expect(linked.routeId).toBe('r-1');
    expect(linked.stop).toBe('Market');
    expect(isLegacyStop(linked)).toBe(false);
  });
  it('picking a route for a student with only a typed stop keeps that stop until a real one is picked', () => {
    const sel = selectionFromAnswers({ transportStop: 'Main Gate' });
    const linked = selectRoute(choices, 'r-1', sel);
    expect(linked.stop).toBe('Main Gate');
    expect(stopOptions(choices, linked)[0].legacy).toBe(true);
    expect(selectStop(linked, 'Market').stop).toBe('Market');
  });
  it('a stored route that is no longer listed shows no selection but is not lost', () => {
    const sel = selectionFromAnswers({ transportRoute: 'route_gone', transportRouteName: 'Gone', transportStop: 'Old' });
    expect(selectedRouteValue(choices, sel)).toBe('');
    expect(describeTransport(sel)).toBe('Gone - Old');
  });
  it('a stop that left its route is flagged, not dropped', () => {
    const sel = selectionFromAnswers({ transportRouteId: 'r-1', transportRoute: 'route_a', transportStop: 'Removed Stop' });
    const first = stopOptions(choices, sel)[0];
    expect(first.legacy).toBe(true);
    expect(first.value).toBe('Removed Stop');
  });
});
