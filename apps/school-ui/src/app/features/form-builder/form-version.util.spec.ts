import {
  draftChanged,
  draftSnapshot,
  DEFAULT_PUBLIC_CONFIG,
  LAYOUT_MODES,
  PAYMENT_GATEWAYS,
  canArchive,
  canPublish,
  draftSaveBody,
  isDraftVersion,
  normalizeLayoutMode,
  normalizePaymentGateway,
  normalizePublicConfig,
  pickOpenVersion,
  versionLabel,
} from './form-version.util';

describe('form-version.util', () => {
  it('normalizes layout modes', () => {
    expect(normalizeLayoutMode('tabs')).toBe('TABS');
    expect(normalizeLayoutMode('wizard-steps')).toBe('WIZARD_STEPS');
    expect(normalizeLayoutMode('nope')).toBe('SINGLE');
  });

  it('exposes Layout and Gateway option catalogs', () => {
    expect(LAYOUT_MODES.map((l) => l.mode)).toEqual(['SINGLE', 'TABS', 'WIZARD_STEPS']);
    expect(PAYMENT_GATEWAYS.map((g) => g.value)).toEqual(['SIMULATED', 'RAZORPAY', 'EASEBUZZ']);
  });

  it('normalizes payment gateways', () => {
    expect(normalizePaymentGateway('razorpay')).toBe('RAZORPAY');
    expect(normalizePaymentGateway('EASEBUZZ')).toBe('EASEBUZZ');
    expect(normalizePaymentGateway('unknown')).toBe('SIMULATED');
    expect(normalizePaymentGateway(null)).toBe('SIMULATED');
  });

  it('normalizes missing publicConfig so enabled is always readable', () => {
    expect(normalizePublicConfig(undefined)).toEqual(DEFAULT_PUBLIC_CONFIG);
    expect(normalizePublicConfig(null).enabled).toBe(false);
    expect(normalizePublicConfig({ enabled: true, slug: 'open', paymentGateway: 'razorpay' })).toEqual({
      ...DEFAULT_PUBLIC_CONFIG,
      enabled: true,
      slug: 'open',
      paymentGateway: 'RAZORPAY',
    });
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
    expect((body.payload as { publicConfig: { enabled: boolean } }).publicConfig.enabled).toBe(false);
    expect(versionLabel({ formKey: 'a', version: 2, status: 'PUBLISHED', live: true, layoutMode: 'TABS' })).toContain(
      'live',
    );
  });

  it('preserves admission_form publicConfig when saving drafts', () => {
    const body = draftSaveBody({
      formKey: 'admission_form',
      title: 'Admission Application',
      layoutMode: 'SINGLE',
      publicConfig: {
        enabled: true,
        slug: 'grade-1-open',
        leadSync: true,
        createApplication: true,
        paymentEnabled: true,
        paymentGateway: 'RAZORPAY',
        paymentAmount: 500,
        paymentLabel: 'Registration fee',
      },
      sections: [],
    });
    expect((body.payload as { publicConfig: Record<string, unknown> }).publicConfig).toEqual({
      enabled: true,
      slug: 'grade-1-open',
      leadSync: true,
      createApplication: true,
      paymentEnabled: true,
      paymentGateway: 'RAZORPAY',
      paymentAmount: 500,
      paymentLabel: 'Registration fee',
    });
  });
});

describe('draft change detection', () => {
  it('a draft equal to its snapshot is unchanged', () => {
    const draft = { title: 'A', sections: [{ id: 'main', fields: [{ key: 'k' }] }] };
    expect(draftChanged(draft, draftSnapshot(draft))).toBe(false);
  });

  it('editing a nested field marks the draft changed', () => {
    const draft = { title: 'A', sections: [{ id: 'main', fields: [{ key: 'k', label: 'L' }] }] };
    const snap = draftSnapshot(draft);
    draft.sections[0].fields[0].label = 'M';
    expect(draftChanged(draft, snap)).toBe(true);
  });

  it('no draft is never a change', () => {
    expect(draftChanged(null, '')).toBe(false);
  });
});
