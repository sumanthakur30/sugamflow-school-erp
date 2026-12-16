import {
  ControlField,
  addTags,
  canUseTimePicker,
  controlKind,
  optionsWithStored,
  parseNumberInput,
  removeTag,
  toggleOption,
} from './settings-controls';

const TIME = '([01][0-9]|2[0-3]):[0-5][0-9]';
const TIME_BLANK = '(|([01][0-9]|2[0-3]):[0-5][0-9])';

describe('control choice by field type', () => {
  it('gives a boolean a toggle', () => {
    expect(controlKind({ type: 'BOOLEAN' }, true)).toBe('toggle');
  });

  it('gives a number an input, or a dropdown when the catalog lists the allowed numbers', () => {
    expect(controlKind({ type: 'NUMBER' }, 5)).toBe('number');
    expect(controlKind({ type: 'NUMBER', options: ['1', '2', '3'] }, 2)).toBe('number-select');
  });

  it('gives free text an input, and long free text a multi-line box', () => {
    expect(controlKind({ type: 'TEXT', maxLength: 40 }, 'abc')).toBe('text');
    expect(controlKind({ type: 'TEXT', maxLength: 500 }, 'abc')).toBe('textarea');
    expect(controlKind({ type: 'TEXT', maxLength: 500, pattern: '[A-Z]+' }, 'ABC')).toBe('text');
  });

  it('gives a clock time a time picker only when the stored value fits it', () => {
    const f: ControlField = { type: 'TEXT', pattern: TIME };
    expect(controlKind(f, '09:30')).toBe('time');
    expect(controlKind(f, '9.30am')).toBe('text');
    expect(controlKind(f, '')).toBe('text');
    expect(controlKind({ type: 'TEXT', pattern: TIME_BLANK }, '')).toBe('time');
    expect(canUseTimePicker({ type: 'TEXT', pattern: TIME_BLANK }, '25:00')).toBeFalse();
    expect(canUseTimePicker({ type: 'TEXT', pattern: '[A-Z]+' }, '09:30')).toBeFalse();
  });

  it('gives a choice a segmented control when short, and a dropdown when long', () => {
    expect(controlKind({ type: 'CHOICE', options: ['A', 'B'] }, 'A')).toBe('segmented');
    expect(controlKind({ type: 'CHOICE', options: ['A', 'B', 'C', 'D'] }, 'A')).toBe('segmented');
    expect(controlKind({ type: 'CHOICE', options: ['A', 'B', 'C', 'D', 'E'] }, 'A')).toBe('select');
    expect(controlKind({ type: 'CHOICE' }, 'A')).toBe('select');
  });

  it('gives a list a multi-select when it has options and a tag editor when it does not', () => {
    expect(controlKind({ type: 'LIST', options: ['X', 'Y'] }, ['X'])).toBe('multi-select');
    expect(controlKind({ type: 'LIST' }, ['X'])).toBe('tags');
  });
});

describe('control value rules', () => {
  it('reads an empty number box as no value and anything else as a number', () => {
    expect(parseNumberInput('')).toBe(null);
    expect(parseNumberInput('  ')).toBe(null);
    expect(parseNumberInput('0')).toBe(0);
    expect(parseNumberInput('12.5')).toBe(12.5);
  });

  it('adds and removes multi-select options without repeating or losing values', () => {
    expect(toggleOption(['A'], 'B', true)).toEqual(['A', 'B']);
    expect(toggleOption(['A', 'B'], 'B', true)).toEqual(['A', 'B']);
    expect(toggleOption(['A', 'B'], 'A', false)).toEqual(['B']);
    expect(toggleOption(undefined, 'A', true)).toEqual(['A']);
  });

  it('adds tags split by comma or new line, trimmed and without repeats', () => {
    expect(addTags(['a'], ' b, c\nd ,a,, ')).toEqual(['a', 'b', 'c', 'd']);
    expect(addTags(undefined, '   ')).toEqual([]);
    expect(removeTag(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('keeps a stored value the catalog does not list selectable', () => {
    expect(optionsWithStored(['A', 'B'], ['B', 'Legacy'])).toEqual(['A', 'B', 'Legacy']);
    expect(optionsWithStored(['A'], undefined)).toEqual(['A']);
  });
});
