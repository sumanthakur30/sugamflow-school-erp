import {
  conditionMatches,
  formVisibilityRules,
  isFieldVisible,
  otherFieldKeys,
  parseConditionalVisibilityRule,
  parseConditionalVisibilityRules,
  resolveFieldVisibilityRule,
  visibleFieldsInSection,
  visibleSections,
} from './dynamic-form-visibility';
import { ConditionalVisibilityRule, DynamicFormField } from './dynamic-form.models';
import { validateAnswers } from './dynamic-form-validators';

const field = (over: Partial<DynamicFormField>): DynamicFormField => ({
  key: 'field',
  label: 'Field',
  type: 'TEXTBOX',
  ...over,
});

describe('dynamic-form-visibility', () => {
  it('treats missing show-when as always visible', () => {
    expect(conditionMatches(null, [], { a: '1' })).toBe(true);
    expect(conditionMatches('', ['x'], {})).toBe(true);
    expect(conditionMatches('uses_bus', [], { uses_bus: 'true' })).toBe(true);
    expect(isFieldVisible(field({ key: 'name' }), {})).toBe(true);
  });

  it('hides enabled===false fields regardless of answers', () => {
    expect(isFieldVisible(field({ key: 'email', enabled: false }), { email: 'a@b.in' })).toBe(
      false,
    );
  });

  it('evaluates per-field visibleWhen against answers (yes/no ↔ true/false)', () => {
    const busStop = field({
      key: 'bus_stop',
      visibleWhenKey: 'uses_bus',
      visibleWhenValues: ['true'],
    });
    expect(isFieldVisible(busStop, { uses_bus: false })).toBe(false);
    expect(isFieldVisible(busStop, { uses_bus: true })).toBe(true);
    expect(isFieldVisible(busStop, { uses_bus: 'yes' })).toBe(true);
    expect(isFieldVisible(busStop, { uses_bus: 'YES' })).toBe(true);
    expect(isFieldVisible(busStop, {})).toBe(false);
  });

  it('matches MULTI_SELECT answers when any selected value is wanted', () => {
    const note = field({
      key: 'club_note',
      visibleWhenKey: 'clubs',
      visibleWhenValues: ['Chess', 'Robotics'],
    });
    expect(isFieldVisible(note, { clubs: ['Drama'] })).toBe(false);
    expect(isFieldVisible(note, { clubs: ['Drama', 'Chess'] })).toBe(true);
  });

  it('parses form-level conditionalVisibility with additive aliases', () => {
    const rules = parseConditionalVisibilityRules([
      {
        fieldKey: 'bus_stop',
        visibleWhenKey: 'uses_bus',
        visibleWhenValues: ['true'],
      },
      { targetKey: 'hostel_block', whenKey: 'needs_hostel', whenValues: 'yes, true' },
      { key: 'bad', whenKey: 'x' }, // missing values → skipped
      null,
    ]);
    expect(rules).toEqual([
      { fieldKey: 'bus_stop', visibleWhenKey: 'uses_bus', visibleWhenValues: ['true'] },
      {
        fieldKey: 'hostel_block',
        visibleWhenKey: 'needs_hostel',
        visibleWhenValues: ['yes', 'true'],
      },
    ]);
    expect(parseConditionalVisibilityRule('nope')).toBe(null);
  });

  it('prefers per-field visibleWhen over form-level rules for the same key', () => {
    const formRules: ConditionalVisibilityRule[] = [
      { fieldKey: 'detail', visibleWhenKey: 'mode', visibleWhenValues: ['A'] },
    ];
    const withField = field({
      key: 'detail',
      visibleWhenKey: 'mode',
      visibleWhenValues: ['B'],
    });
    expect(resolveFieldVisibilityRule(withField, formRules).visibleWhenValues).toEqual(['B']);
    expect(isFieldVisible(withField, { mode: 'A' }, formRules)).toBe(false);
    expect(isFieldVisible(withField, { mode: 'B' }, formRules)).toBe(true);

    const bare = field({ key: 'detail' });
    expect(isFieldVisible(bare, { mode: 'A' }, formRules)).toBe(true);
    expect(isFieldVisible(bare, { mode: 'B' }, formRules)).toBe(false);
  });

  it('filters sections/fields for a visibility matrix', () => {
    const sections = [
      {
        id: 'main',
        title: 'Main',
        fields: [
          field({ key: 'uses_bus', type: 'CHECKBOX', label: 'Uses bus' }),
          field({
            key: 'bus_stop',
            label: 'Bus stop',
            visibleWhenKey: 'uses_bus',
            visibleWhenValues: ['true'],
          }),
          field({ key: 'email', enabled: false }),
        ],
      },
      {
        id: 'hostel',
        title: 'Hostel',
        fields: [
          field({
            key: 'hostel_block',
            label: 'Block',
            // condition supplied only via form rules
          }),
        ],
      },
    ];
    const formRules = formVisibilityRules({
      conditionalVisibility: [
        { fieldKey: 'hostel_block', visibleWhenKey: 'uses_bus', visibleWhenValues: ['true'] },
      ],
    });

    const off = visibleSections(sections, { uses_bus: false }, formRules);
    expect(off.length).toBe(1);
    expect(visibleFieldsInSection(off[0], { uses_bus: false }, formRules).map((f) => f.key)).toEqual(
      ['uses_bus'],
    );

    const on = visibleSections(sections, { uses_bus: true }, formRules);
    expect(on.length).toBe(2);
    expect(visibleFieldsInSection(on[0], { uses_bus: true }, formRules).map((f) => f.key)).toEqual([
      'uses_bus',
      'bus_stop',
    ]);
    expect(visibleFieldsInSection(on[1], { uses_bus: true }, formRules).map((f) => f.key)).toEqual([
      'hostel_block',
    ]);
  });

  it('skips hidden mandatory fields during validation', () => {
    const fields = [
      field({ key: 'uses_bus', type: 'CHECKBOX' }),
      field({
        key: 'bus_stop',
        label: 'Bus stop',
        mandatory: true,
        visibleWhenKey: 'uses_bus',
        visibleWhenValues: ['true'],
      }),
    ];
    expect(validateAnswers(fields, { uses_bus: false })).toEqual({});
    expect(validateAnswers(fields, { uses_bus: true })).toEqual({
      bus_stop: 'Bus stop is required',
    });
    // Caller can opt out of visibility respect
    expect(
      validateAnswers(fields, { uses_bus: false }, { respectVisibility: false })['bus_stop'],
    ).toBe('Bus stop is required');
  });

  it('lists sibling keys for show-when editors', () => {
    expect(
      otherFieldKeys(
        [
          { fields: [field({ key: 'a' }), field({ key: 'b' })] },
          { fields: [field({ key: 'a' }), field({ key: 'c' })] },
        ],
        'b',
      ),
    ).toEqual(['a', 'c']);
  });
});
