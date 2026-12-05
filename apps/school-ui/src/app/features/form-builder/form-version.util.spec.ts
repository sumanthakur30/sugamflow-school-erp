import {
  canArchive,
  canPublish,
  draftSaveBody,
  isDraftVersion,
  normalizeLayoutMode,
  pickOpenVersion,
  versionLabel,
} from './form-version.util';

describe('form-version.util', () => {
  it('normalizes layout modes', () => {
    expect(normalizeLayoutMode('tabs')).toBe('TABS');
    expect(normalizeLayoutMode('wizard-steps')).toBe('WIZARD_STEPS');
    expect(normalizeLayoutMode('nope')).toBe('SINGLE');
  });

  it('gates publish and archive by status', () => {
    expect(canPublish({ formKey: 'a', version: 1, status: 'DRAFT' })).toBe(true);
    expect(canPublish({ formKey: 'a', version: 1, status: 'PUBLISHED' })).toBe(false);
    expect(canArchive({ formKey: 'a', version: 1, status: 'DRAFT' })).toBe(true);
    expect(canArchive({ formKey: 'a', version: 1, status: 'PUBLISHED', live: true })).toBe(false);
    expect(canArchive({ formKey: 'a', version: 1, status: 'PUBLISHED', live: false })).toBe(true);
    expect(isDraftVersion({ formKey: 'a', version: 1, status: 'draft' })).toBe(true);
  });

  it('picks the newest draft first', () => {
    expect(
      pickOpenVersion([
        { formKey: 'a', version: 3, status: 'ARCHIVED' },
        { formKey: 'a', version: 2, status: 'PUBLISHED', live: true },
        { formKey: 'a', version: 1, status: 'DRAFT' },
      ])?.version,
    ).toBe(1);
    expect(pickOpenVersion([])).toBe(null);
  });

  it('builds a draft save body with payload + layout', () => {
    const body = draftSaveBody({
      formKey: 'student_master',
      title: 'Student',
      layoutMode: 'wizard_steps',
      changeNote: 'step layout',
      sections: [{ id: 'main', title: 'Main', fields: [] }],
    });
    expect(body.layoutMode).toBe('WIZARD_STEPS');
    expect(body.changeNote).toBe('step layout');
    expect((body.payload as { layoutMode: string }).layoutMode).toBe('WIZARD_STEPS');
    expect(versionLabel({ formKey: 'a', version: 2, status: 'PUBLISHED', live: true, layoutMode: 'TABS' })).toContain(
      'live',
    );
  });
});
