import { changedFormKeys, changedPaths, listDifferenceCount, screenScopeHint, summariseSaveResults } from './settings-screen';

describe('screen scope hint', () => {
  it('names the campus and session for campus-and-session screens', () => {
    expect(screenScopeHint('attendance-settings', 'Main Campus', '2026-27')).toBe('Saved for Main Campus, 2026-27.');
  });

  it('says whole school for school-wide screens', () => {
    expect(screenScopeHint('school-profile', 'Main Campus', '2026-27')).toBe('Applies to the whole school.');
  });

  it('is empty for an unknown screen', () => {
    expect(screenScopeHint('nope', 'a', 'b')).toBe('');
  });
});

describe('changed form keys', () => {
  const stored = { a: 1, b: 'x', list: ['SMS', 'EMAIL'], nested: { z: 1, y: 2 } };

  it('is empty for an untouched form, whatever the key order', () => {
    expect(changedFormKeys(stored, { nested: { y: 2, z: 1 }, list: ['SMS', 'EMAIL'], b: 'x', a: 1 })).toEqual([]);
  });

  it('lists each changed key once', () => {
    expect(changedFormKeys(stored, { ...stored, a: 2, list: ['SMS'] }).sort()).toEqual(['a', 'list']);
  });

  it('notices keys that appear or disappear', () => {
    expect(changedFormKeys(stored, { a: 1, b: 'x', list: ['SMS', 'EMAIL'], nested: { z: 1, y: 2 }, c: true })).toEqual(['c']);
    expect(changedFormKeys(stored, { a: 1 }).sort()).toEqual(['b', 'list', 'nested']);
  });

  it('treats a list in a different order as changed', () => {
    expect(changedFormKeys(stored, { ...stored, list: ['EMAIL', 'SMS'] })).toEqual(['list']);
  });
});

describe('save result summary', () => {
  it('joins successes and has no error', () => {
    expect(summariseSaveResults([{ ok: true, message: 'A saved.' }, { ok: true, message: 'B saved.' }])).toEqual({ message: 'A saved. B saved.', error: '' });
  });

  it('puts what saved before what failed', () => {
    expect(summariseSaveResults([{ ok: true, message: 'A saved.' }, { ok: false, message: 'B failed.' }])).toEqual({ message: 'A saved.', error: 'A saved. B failed.' });
  });
});

describe('list difference count', () => {
  it('counts additions and removals, ignoring case and order', () => {
    expect(listDifferenceCount(['MANAGE_STAFF', 'b'], ['B', 'manage_staff'])).toBe(0);
    expect(listDifferenceCount(['a', 'b'], ['b', 'c', 'd'])).toBe(3);
  });
});

describe('changed paths', () => {
  const stored = { colors: { primary: '#111', accent: '#222' }, branding: { schoolName: 'A' }, tags: ['x'] };

  it('is empty for an equal document', () => {
    expect(changedPaths(stored, JSON.parse(JSON.stringify(stored)))).toEqual([]);
  });

  it('names each changed leaf once', () => {
    const next = { ...stored, colors: { ...stored.colors, primary: '#999' }, branding: { schoolName: 'B', logo: 'x.png' } };
    expect(changedPaths(stored, next).sort()).toEqual(['branding.logo', 'branding.schoolName', 'colors.primary']);
  });

  it('treats a missing section and an empty one as different only when a value is set', () => {
    expect(changedPaths({}, { colors: {} })).toEqual([]);
    expect(changedPaths({}, { colors: { primary: '#1' } })).toEqual(['colors.primary']);
  });

  it('compares lists as values', () => {
    expect(changedPaths(stored, { ...stored, tags: ['x', 'y'] })).toEqual(['tags']);
  });
});
