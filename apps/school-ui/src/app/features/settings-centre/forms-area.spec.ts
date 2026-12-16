import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AreaSection, FormListItem, areaLinks, buildFormsArea } from './forms-area';
import { AccessContext, canOpenPage } from './settings-access';
import { SETTINGS_CATEGORIES } from './settings-categories';
import { findPage } from './settings-registry';

const ROUTES_SRC = readFileSync(join(process.cwd(), 'src/app/app.routes.ts'), 'utf8');

const SERVER_FORMS: FormListItem[] = [
  { formKey: 'student_master', title: 'Student master' },
  { formKey: 'admission_form', title: 'Admission' },
  { formKey: 'employee_master' },
  { formKey: 'visitor_form', title: 'Visitor' },
  { formKey: 'library', title: 'Library' },
];

const allowAll = () => true;
const rows = (sections: AreaSection[], id: string) => sections.find((s) => s.id === id)?.rows ?? [];

function ctxFor(role: string, flags: Record<string, boolean> | null = null): AccessContext {
  return {
    role,
    tokenPermissions: [],
    hasAnyPermission: () => false,
    flags,
    serverCategoryKeys: new Set(SETTINGS_CATEGORIES.map((c) => c.key)),
  };
}

describe('forms area: form rows', () => {
  it('lists only forms the server returned, core forms first and in a fixed order', () => {
    const forms = rows(buildFormsArea(SERVER_FORMS, allowAll), 'forms');
    expect(forms.map((r) => r.id)).toEqual(['form-admission_form', 'form-student_master', 'form-employee_master']);
  });

  it('does not invent forms a school does not have', () => {
    const forms = rows(buildFormsArea([{ formKey: 'student_master' }], allowAll), 'forms');
    expect(forms.map((r) => r.id)).toEqual(['form-student_master']);
    expect(rows(buildFormsArea([], allowAll), 'forms').length).toBe(0);
  });

  it('puts every other form in a collapsed section with its own title', () => {
    const section = buildFormsArea(SERVER_FORMS, allowAll).find((s) => s.id === 'other-forms');
    expect(section?.collapsed).toBeTrue();
    expect(section?.rows.map((r) => r.title)).toEqual(['Visitor', 'Library']);
  });

  it('opens each form in the Form Builder with its own ?form= key', () => {
    for (const r of rows(buildFormsArea(SERVER_FORMS, allowAll), 'forms')) {
      expect(r.open.path).toBe('/admin/forms');
      expect(r.open.queryParams['form']).toBe(r.id.replace('form-', ''));
    }
  });

  it('offers the related screens of a form only when they can be opened', () => {
    const student = rows(buildFormsArea(SERVER_FORMS, allowAll), 'forms').find((r) => r.id === 'form-student_master');
    expect(student?.also.map((l) => l.pageId)).toEqual(['custom-fields', 'id-card-fields', 'form-layouts']);
    const noCustom = buildFormsArea(SERVER_FORMS, (id) => id !== 'custom-fields');
    expect(rows(noCustom, 'forms').find((r) => r.id === 'form-student_master')?.also.map((l) => l.pageId)).toEqual(['id-card-fields', 'form-layouts']);
  });

  it('shows no form rows when the form list could not be loaded, but keeps the other cards', () => {
    const sections = buildFormsArea(null, allowAll);
    expect(sections.some((s) => s.id === 'forms' || s.id === 'other-forms')).toBeFalse();
    expect(sections.map((s) => s.id)).toEqual(['custom-fields', 'cards', 'layout', 'menus']);
  });
});

describe('forms area: customisation cards', () => {
  it('has a card for Custom fields, which has no navigation entry of its own', () => {
    const r = rows(buildFormsArea(SERVER_FORMS, allowAll), 'custom-fields')[0];
    expect(r.open.path).toBe('/admin/forms/custom-fields');
  });

  it('covers ID card fields, layouts, list columns, Menu Builder and the sidebar toggle', () => {
    const sections = buildFormsArea(SERVER_FORMS, allowAll);
    expect(rows(sections, 'cards')[0].open.queryParams).toEqual({ configure: 'fields' });
    expect(rows(sections, 'layout').map((r) => r.open.path)).toEqual(['/admin/settings/form_layouts', '/admin/settings/list_tables']);
    expect(rows(sections, 'menus').map((r) => r.open.path)).toEqual(['/admin/menus', '/admin/settings/institution']);
  });

  it('states what each entry controls and its scope', () => {
    for (const s of buildFormsArea(SERVER_FORMS, allowAll)) {
      for (const r of s.rows) {
        expect(r.controls.length).toBeGreaterThan(10);
        expect(r.scope.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('forms area: access', () => {
  const sectionsFor = (ctx: AccessContext) =>
    buildFormsArea(SERVER_FORMS, (id) => {
      const page = findPage(id);
      return !!page && canOpenPage(page, ctx);
    });

  it('shows everything to an owner on a plan that includes the screens', () => {
    const flags = { FEATURE_FORM_BUILDER: true, FEATURE_REPORT_BUILDER: true, FEATURE_ADMIN_CONFIG: true, FEATURE_ADMISSION: true };
    const ids = sectionsFor(ctxFor('SHOP_OWNER', flags)).map((s) => s.id);
    expect(ids).toEqual(['forms', 'other-forms', 'custom-fields', 'cards', 'layout', 'menus']);
  });

  it('hides screens the plan does not include', () => {
    const sections = sectionsFor(ctxFor('SHOP_OWNER', { FEATURE_FORM_BUILDER: false, FEATURE_REPORT_BUILDER: false, FEATURE_ADMIN_CONFIG: true }));
    const ids = sections.map((s) => s.id);
    expect(ids.includes('forms')).toBeFalse();
    expect(ids.includes('custom-fields')).toBeFalse();
    expect(ids.includes('cards')).toBeFalse();
    expect(ids.includes('menus')).toBeTrue();
  });

  it('shows nothing to a role that cannot open any of these screens', () => {
    expect(sectionsFor(ctxFor('TEACHER', {})).length).toBe(0);
  });
});

describe('forms area: links go to routes that exist', () => {
  const links = areaLinks(buildFormsArea(SERVER_FORMS, allowAll));

  it('opens only registered routes', () => {
    expect(links.length).toBeGreaterThan(10);
    for (const l of links) {
      const settingsCategory = l.path.match(/^\/admin\/settings\/([a-z_]+)$/)?.[1];
      if (settingsCategory) {
        expect(SETTINGS_CATEGORIES.some((c) => c.key === settingsCategory)).toBeTrue();
      } else {
        expect(ROUTES_SRC.includes(`path: '${l.path.replace(/^\//, '')}'`)).toBeTrue();
      }
    }
  });
});
