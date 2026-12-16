import { changedFormKeys, screenScopeHint } from './settings-screen';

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
