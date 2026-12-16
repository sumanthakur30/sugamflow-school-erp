import { SaveBarState, defaultHint, nonEmptySections, saveBarView, unsavedText } from './settings-view';

const clean: SaveBarState = {
  editable: true,
  unsavedCount: 0,
  saving: false,
  hasErrors: false,
  saveError: '',
  saveMessage: '',
};

describe('save bar view', () => {
  it('shows nothing and keeps Save and Cancel off when nothing changed', () => {
    const v = saveBarView(clean);
    expect(v.statusKind).toBe('none');
    expect(v.statusText).toBe('');
    expect(v.saveDisabled).toBe(true);
    expect(v.cancelDisabled).toBe(true);
    expect(v.saveLabel).toBe('Save changes');
  });

  it('counts unsaved changes and enables Save and Cancel', () => {
    const v = saveBarView({ ...clean, unsavedCount: 3 });
    expect(v.statusKind).toBe('unsaved');
    expect(v.statusText).toBe('3 unsaved changes');
    expect(v.saveDisabled).toBe(false);
    expect(v.cancelDisabled).toBe(false);
    expect(saveBarView({ ...clean, unsavedCount: 1 }).statusText).toBe('1 unsaved change');
  });

  it('blocks Save while a field is invalid but still lets people cancel', () => {
    const v = saveBarView({ ...clean, unsavedCount: 1, hasErrors: true });
    expect(v.saveDisabled).toBe(true);
    expect(v.cancelDisabled).toBe(false);
  });

  it('locks Save and Cancel while saving and says so', () => {
    const v = saveBarView({ ...clean, unsavedCount: 2, saving: true });
    expect(v.saveDisabled).toBe(true);
    expect(v.cancelDisabled).toBe(true);
    expect(v.resetDisabled).toBe(true);
    expect(v.saveLabel).toBe('Saving…');
  });

  it('shows a saved message once nothing is left unsaved', () => {
    const v = saveBarView({ ...clean, saveMessage: 'Saved. This applies to new activity straight away.' });
    expect(v.statusKind).toBe('saved');
    expect(v.saveDisabled).toBe(true);
  });

  it('puts a server error first, and keeps Save available so the person can retry', () => {
    const v = saveBarView({
      ...clean,
      unsavedCount: 2,
      saveError: 'Late fee per day must be between 0 and 500.',
      saveMessage: 'old message',
    });
    expect(v.statusKind).toBe('error');
    expect(v.statusText).toBe('Late fee per day must be between 0 and 500.');
    expect(v.saveDisabled).toBe(false);
  });

  it('never offers Save to a read-only person', () => {
    const v = saveBarView({ ...clean, editable: false, unsavedCount: 4 });
    expect(v.saveDisabled).toBe(true);
  });

  it('words the unsaved count', () => {
    expect(unsavedText(0)).toBe('');
    expect(unsavedText(-1)).toBe('');
    expect(unsavedText(1)).toBe('1 unsaved change');
    expect(unsavedText(12)).toBe('12 unsaved changes');
  });
});

describe('section rendering rules', () => {
  it('drops sections that have no fields', () => {
    const sections = [
      { group: 'Late fees', fields: ['a', 'b'] },
      { group: 'Empty', fields: [] as string[] },
      { group: 'Receipts', fields: ['c'] },
    ];
    expect(nonEmptySections(sections).map((s) => s.group)).toEqual(['Late fees', 'Receipts']);
    expect(nonEmptySections([]).length).toBe(0);
  });
});

describe('default hint', () => {
  it('stays quiet when the value is the default or there is no default', () => {
    expect(defaultHint(30, 30)).toBe('');
    expect(defaultHint(undefined, 5)).toBe('');
    expect(defaultHint(null, 5)).toBe('');
    expect(defaultHint('', 'x')).toBe('');
    expect(defaultHint(['3'], ['3'])).toBe('');
  });

  it('shows the default when the value differs', () => {
    expect(defaultHint(0, 10)).toBe('Default: 0');
    expect(defaultHint(false, true)).toBe('Default: off');
    expect(defaultHint(true, false)).toBe('Default: on');
    expect(defaultHint('RCPT', 'SCH')).toBe('Default: RCPT');
    expect(defaultHint(['3', '7'], ['3'])).toBe('Default: 3, 7');
  });
});
