import {
  ADMIT_CARD_DESIGNER_ROUTE,
  CERTIFICATE_TYPES_ROUTE,
  ID_CARD_FIELDS_ROUTE,
  MANAGE_INSTITUTION_SETTINGS,
  SETTINGS_CATEGORIES,
  canEditSettings,
  canViewCategory,
  categoryUrl,
  findCategory,
  linksOnPlan,
  searchSettings,
  shortcutsOnPlan,
  settingsPaletteEntries,
  visibleCategories,
} from './settings-categories';

const OWNER_ADMIN_ONLY = ['forms_fields', 'workflows_rules', 'printing_branding', 'localization', 'security_audit', 'subscription'];

describe('settings categories', () => {
  it('defines all 25 categories with unique keys and a route each', () => {
    expect(SETTINGS_CATEGORIES.length).toBe(25);
    expect(new Set(SETTINGS_CATEGORIES.map((c) => c.key)).size).toBe(25);
    for (const c of SETTINGS_CATEGORIES) {
      expect(categoryUrl(c.key)).toBe('/admin/settings/' + c.key);
    }
  });

  it('never reuses a key that is already a static settings route', () => {
    expect(findCategory('fees')).toBe(undefined);
    expect(findCategory('setup')).toBe(undefined);
  });

  it('CSM-2/CSM-5: Academic settings deep-link to Class & Section Management desk', () => {
    const academic = findCategory('academic')!;
    expect(academic.title).toBe('Academic');
    expect(academic.description).toContain('Class & Section Management');
    expect(
      academic.links.some(
        (l) => l.label === 'Class & Section Management' && l.route === '/admin/academic',
      ),
    ).toBe(true);
    expect(searchSettings('class & section', SETTINGS_CATEGORIES, {}).some((h) => h.route === '/admin/academic')).toBe(
      true,
    );
  });
});

describe('settings RBAC', () => {
  it('shows every category to owners and admins', () => {
    for (const role of ['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN']) {
      expect(visibleCategories(role, []).length).toBe(25);
    }
  });

  it('hides the owner and admin only categories from the principal', () => {
    const keys = visibleCategories('PRINCIPAL', []).map((c) => c.key);
    for (const k of OWNER_ADMIN_ONLY) {
      expect(keys).not.toContain(k);
    }
    expect(keys).toContain('fee');
    expect(keys).toContain('list_tables');
    expect(keys).toContain('form_layouts');
  });

  it('limits a teacher, an accountant and reception to their own areas', () => {
    const teacher = visibleCategories('TEACHER', []).map((c) => c.key);
    expect(teacher).toContain('attendance');
    expect(teacher).not.toContain('fee');
    expect(teacher).not.toContain('subscription');

    const accountant = visibleCategories('ACCOUNTANT', []).map((c) => c.key);
    expect(accountant).toContain('fee');
    expect(accountant).not.toContain('attendance');

    const reception = visibleCategories('RECEPTION', []).map((c) => c.key);
    expect(reception).toContain('admission');
    expect(reception).not.toContain('fee');
  });

  it('shows nothing to a role with no matching role or permission', () => {
    expect(visibleCategories('PARENT', [])).toEqual([]);
  });

  it('opens a category from a matching permission even for another role', () => {
    const keys = visibleCategories('CUSTOM', ['COLLECT_FEE']).map((c) => c.key);
    expect(keys).toContain('fee');
    expect(keys).not.toContain('attendance');
  });

  it('gives MANAGE_INSTITUTION_SETTINGS everything except the owner and admin only set', () => {
    const keys = visibleCategories('CUSTOM', [MANAGE_INSTITUTION_SETTINGS]).map((c) => c.key);
    expect(keys.length).toBe(SETTINGS_CATEGORIES.length - OWNER_ADMIN_ONLY.length);
    for (const k of OWNER_ADMIN_ONLY) {
      expect(canViewCategory(findCategory(k)!, 'CUSTOM', [MANAGE_INSTITUTION_SETTINGS])).toBe(false);
    }
  });

  it('separates viewing from editing', () => {
    expect(canEditSettings('ADMIN', [])).toBe(true);
    expect(canEditSettings('PRINCIPAL', [])).toBe(true);
    expect(canEditSettings('TEACHER', [])).toBe(false);
    expect(canEditSettings('ACCOUNTANT', ['COLLECT_FEE'])).toBe(false);
    expect(canEditSettings('CUSTOM', [MANAGE_INSTITUTION_SETTINGS])).toBe(true);
  });
});

describe('searchSettings', () => {
  const all = SETTINGS_CATEGORIES;
  const fields = {
    fee: [
      {
        moduleKey: 'fee',
        key: 'lateFeePercent',
        label: 'Late fee percentage',
        type: 'NUMBER' as const,
        description: 'Charged on overdue instalments',
      },
    ],
  };

  it('returns nothing for a blank query', () => {
    expect(searchSettings('  ', all, fields)).toEqual([]);
  });

  it('finds a category by name and ranks it above weaker matches', () => {
    const hits = searchSettings('fees', all, fields);
    expect(hits[0].kind).toBe('category');
    expect(hits[0].categoryKey).toBe('fee');
  });

  it('finds a single setting by its label and points at its category', () => {
    const hits = searchSettings('late fee', all, fields);
    const hit = hits.find((h) => h.kind === 'setting');
    expect(hit?.label).toBe('Late fee percentage');
    expect(hit?.route).toBe('/admin/settings/fee');
  });

  it('finds a linked screen and routes to the screen itself', () => {
    const hit = searchSettings('standard fee', all, {}).find((h) => h.kind === 'screen');
    expect(hit?.route).toBe('/admin/finance-workspace?tab=structure');
  });

  it('finds List & Table Configuration by keywords and includes Applications link', () => {
    const hits = searchSettings('list table', all, {});
    expect(hits.some((h) => h.categoryKey === 'list_tables')).toBe(true);
    expect(searchSettings('density', all, {}).some((h) => h.categoryKey === 'list_tables')).toBe(true);
    expect(searchSettings('form layout', all, {}).some((h) => h.categoryKey === 'form_layouts')).toBe(true);
    expect(searchSettings('students.admit', all, {}).some((h) => h.categoryKey === 'form_layouts')).toBe(true);
    expect(searchSettings('admission_form', all, {}).some((h) => h.categoryKey === 'form_layouts')).toBe(true);
    expect(searchSettings('student_master', all, {}).some((h) => h.categoryKey === 'form_layouts')).toBe(true);
    expect(searchSettings('fee_structure', all, {}).some((h) => h.categoryKey === 'form_layouts')).toBe(true);
    expect(searchSettings('employee_master', all, {}).some((h) => h.categoryKey === 'form_layouts')).toBe(true);
    const cat = findCategory('list_tables')!;
    expect(findCategory('form_layouts')!.title).toContain('Form Layout');
    expect(cat.links.some((l) => l.route === '/admin/admission')).toBe(true);
    expect(canViewCategory(cat, 'PRINCIPAL', [])).toBe(true);
    expect(canEditSettings('TEACHER', [])).toBe(false);
  });

  it('IC-CFG-5 finds ID Card fields under printing_branding and forms_fields (D11)', () => {
    const hits = searchSettings('id card fields', all, {});
    const screens = hits.filter((h) => h.kind === 'screen' && h.label.toLowerCase() === 'id card fields');
    expect(screens.length >= 2).toBe(true);
    expect(screens.every((h) => h.route === ID_CARD_FIELDS_ROUTE)).toBe(true);
    expect(screens.some((h) => h.categoryKey === 'printing_branding')).toBe(true);
    expect(screens.some((h) => h.categoryKey === 'forms_fields')).toBe(true);

    const byKeyword = searchSettings('showOnIdCard', all, {});
    expect(byKeyword.some((h) => h.categoryKey === 'printing_branding')).toBe(true);
    expect(byKeyword.some((h) => h.categoryKey === 'forms_fields')).toBe(true);
  });

  it('only searches the categories it is given', () => {
    const teacherOnly = visibleCategories('TEACHER', []);
    expect(searchSettings('subscription', teacherOnly, {}).some((h) => h.categoryKey === 'subscription')).toBe(false);
  });
});

describe('IC-CFG-5 ID Card fields deep-links', () => {
  it('wires printing_branding and forms_fields to the Configure fields desk route', () => {
    const printing = findCategory('printing_branding')!;
    const forms = findCategory('forms_fields')!;
    expect(printing.links.some((l) => l.route === ID_CARD_FIELDS_ROUTE && l.label.toLowerCase() === 'id card fields')).toBe(
      true,
    );
    expect(forms.links.some((l) => l.route === ID_CARD_FIELDS_ROUTE && l.label.toLowerCase() === 'id card fields')).toBe(true);
    expect(forms.usedBy).toContain('ID Cards');
    expect(ID_CARD_FIELDS_ROUTE).toBe('/admin/id-cards?configure=fields');
  });
});

describe('DOC-5 document template ops (D10 — no new Document Design nav)', () => {
  it('finds certificate theme / PDF preview / admit card via printing_branding keywords', () => {
    const all = visibleCategories('ADMIN', []);
    expect(searchSettings('certificate theme', all, {}).some((h) => h.categoryKey === 'printing_branding')).toBe(
      true,
    );
    expect(searchSettings('pdf preview', all, {}).some((h) => h.categoryKey === 'printing_branding')).toBe(true);
    expect(searchSettings('classic formal', all, {}).some((h) => h.categoryKey === 'printing_branding')).toBe(
      true,
    );
    expect(searchSettings('admit card', all, {}).some((h) => h.categoryKey === 'printing_branding')).toBe(true);
  });

  it('links Certificate Types, Admit Card template, and All Certificates under printing_branding', () => {
    const printing = findCategory('printing_branding')!;
    expect(
      printing.links.some(
        (l) => l.route === CERTIFICATE_TYPES_ROUTE && l.label === 'Certificate Types & themes',
      ),
    ).toBe(true);
    expect(
      printing.links.some((l) => l.route === ADMIT_CARD_DESIGNER_ROUTE && l.label === 'Admit Card template'),
    ).toBe(true);
    expect(printing.links.some((l) => l.route === '/admin/certificates' && l.label === 'All Certificates')).toBe(
      true,
    );
    expect(printing.usedBy).toContain('Admit cards');
    expect(printing.usedBy).toContain('Report Builder');
    expect(CERTIFICATE_TYPES_ROUTE).toBe('/admin/certificate-types');
    expect(ADMIT_CARD_DESIGNER_ROUTE).toBe('/admin/reports?template=admit_card');
  });
});

describe('settingsPaletteEntries', () => {
  it('adds one Settings entry per category with a stable id and a url', () => {
    const entries = settingsPaletteEntries(visibleCategories('ADMIN', []));
    expect(entries.length).toBe(25);
    expect(entries[0].group).toBe('Settings');
    expect(entries[0].label.startsWith('Settings: ')).toBe(true);
    expect(new Set(entries.map((e) => e.id)).size).toBe(25);
  });
});

describe('linksOnPlan', () => {
  const fee = findCategory('fee')!;

  it('hides links whose module is not on the plan', () => {
    const shown = linksOnPlan(fee, { FEATURE_FEE: false });
    expect(shown.some((l) => l.route === '/admin/fee')).toBe(false);
  });

  it('hides nothing when the plan could not be read', () => {
    expect(linksOnPlan(fee, null).length).toBe(fee.links.length);
  });
});

describe('Forms and fields overview', () => {
  const cat = () => findCategory('forms_fields')!;

  it('keeps the heading and uses the new description and wording', () => {
    expect(cat().title).toBe('Forms and fields');
    expect(cat().description).toBe(
      'Manage custom fields and form configurations used across different modules of your school management system.',
    );
    expect(cat().overview?.linkedStatusLabel).toBe('Configured separately in each module');
    expect(cat().overview?.scopeLabel).toBe('Configuration scope');
    expect(cat().overview?.usedByLabel).toBe('Used in');
    expect(cat().overview?.shortcutsHeading).toBe('Where to manage forms and fields');
    expect(cat().overview?.relatedHeading).toBe('Related configuration screens');
    expect(cat().overview?.emptyMessage).toBe(
      'This section provides an overview of form and field configurations across the school management system. These settings are maintained within their respective modules rather than on one central screen.',
    );
  });

  it('describes Form Builder and ID Card Fields and links to their existing screens', () => {
    const builder = cat().links.find((l) => l.label === 'Form Builder')!;
    const idCards = cat().links.find((l) => l.route === ID_CARD_FIELDS_ROUTE)!;
    expect(builder.route).toBe('/admin/forms');
    expect(builder.description).toBe('Create, customize and manage dynamic forms for different school requirements.');
    expect(idCards.label).toBe('ID Card Fields');
    expect(idCards.description).toBe('Configure the information and fields displayed on student and staff ID cards.');
    expect(builder.actionLabel).toBeTruthy();
    expect(idCards.actionLabel).toBeTruthy();
  });

  it('offers Admission, Student and Staff form shortcuts into the Form Builder deep link', () => {
    const shortcuts = cat().overview!.shortcuts;
    expect(shortcuts.map((s) => [s.label, s.route, s.description])).toEqual([
      ['Admission Form', '/admin/forms?form=admission_form', 'Manage admission fields'],
      ['Student Form', '/admin/forms?form=student_master', 'Manage student profile fields'],
      ['Staff Form', '/admin/forms?form=employee_master', 'Manage staff information fields'],
    ]);
  });

  it('hides shortcuts and related links the plan does not include', () => {
    const off = { FEATURE_FORM_BUILDER: false, FEATURE_REPORT_BUILDER: true };
    expect(shortcutsOnPlan(cat(), off).length).toBe(0);
    expect(linksOnPlan(cat(), off).map((l) => l.label)).toEqual(['ID Card Fields']);
    expect(shortcutsOnPlan(cat(), null).length).toBe(3);
    expect(linksOnPlan(cat(), { FEATURE_FORM_BUILDER: true, FEATURE_REPORT_BUILDER: true }).length).toBe(2);
  });

  it('finds the shortcut cards in settings search and leaves other categories on the shared wording', () => {
    const hits = searchSettings('student form', SETTINGS_CATEGORIES, {});
    expect(hits.some((h) => h.kind === 'screen' && h.route === '/admin/forms?form=student_master')).toBe(true);
    for (const other of SETTINGS_CATEGORIES.filter((c) => c.key !== 'forms_fields')) {
      expect(other.overview).toBe(undefined);
    }
  });
});
