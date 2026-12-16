import { SettingsPageDef, findPage, queryOf, scopeLabel } from './settings-registry';

/** The part of an item from `GET /api/forms` this view needs. */
export interface FormListItem {
  formKey: string;
  title?: string;
}

export interface AreaLink {
  label: string;
  /** Registry page this link opens; its route and access rule come from the registry. */
  pageId: string;
  path: string;
  queryParams: Record<string, string>;
}

export interface AreaRow {
  id: string;
  title: string;
  /** What this entry controls, in one line. */
  controls: string;
  /** Screens that use it. Empty when not established. */
  usedBy: string[];
  scope: string;
  open: AreaLink;
  /** Other screens that change the same thing. */
  also: AreaLink[];
}

export interface AreaSection {
  id: string;
  title: string;
  description: string;
  rows: AreaRow[];
  /** A long, low-priority list that starts collapsed. */
  collapsed?: boolean;
}

interface KnownForm {
  title: string;
  controls: string;
  usedBy: string[];
  also: { pageId: string; label: string }[];
}

/** Wording for the core forms. A form that is not listed here still appears, with its own title. */
const KNOWN_FORMS: Record<string, KnownForm> = {
  admission_form: {
    title: 'Admission form',
    controls: 'Sections and fields on the admission application.',
    usedBy: ['Applications'],
    also: [
      { pageId: 'admission-form-settings', label: 'Admission form settings' },
      { pageId: 'form-layouts', label: 'Form layouts' },
    ],
  },
  student_master: {
    title: 'Student form',
    controls: 'Sections and fields on the student profile.',
    usedBy: ['Student Master'],
    also: [
      { pageId: 'custom-fields', label: 'Custom fields' },
      { pageId: 'id-card-fields', label: 'ID card fields' },
      { pageId: 'form-layouts', label: 'Form layouts' },
    ],
  },
  employee_master: {
    title: 'Staff form',
    controls: 'Sections and fields on the staff record.',
    usedBy: ['Staff directory'],
    also: [{ pageId: 'form-layouts', label: 'Form layouts' }],
  },
  parent_master: {
    title: 'Parent form',
    controls: 'Fields on the parent and guardian record.',
    usedBy: [],
    also: [],
  },
  fee_collection: {
    title: 'Fee collection form',
    controls: 'Fields captured when a fee is collected.',
    usedBy: [],
    also: [],
  },
};

/** Display order of the core forms. Other forms follow, in the order the server returned them. */
const CORE_ORDER = ['admission_form', 'student_master', 'employee_master', 'parent_master', 'fee_collection'];

const FORM_BUILDER = 'form-builder';

function linkFor(pageId: string, label: string, extraQuery: Record<string, string> = {}): AreaLink | null {
  const page = findPage(pageId);
  if (!page) {
    return null;
  }
  const { path, queryParams } = queryOf(page.route);
  return { label, pageId, path, queryParams: { ...queryParams, ...extraQuery } };
}

function pageRow(
  id: string,
  pageId: string,
  opts: { title?: string; controls?: string; openLabel?: string } = {},
): { row: AreaRow; page: SettingsPageDef } | null {
  const page = findPage(pageId);
  const open = linkFor(pageId, opts.openLabel ?? 'Open');
  if (!page || !open) {
    return null;
  }
  return {
    page,
    row: {
      id,
      title: opts.title ?? page.title,
      controls: opts.controls ?? page.description,
      usedBy: [],
      scope: scopeLabel(page.scope),
      open,
      also: [],
    },
  };
}

function formRow(form: FormListItem, canOpen: (pageId: string) => boolean): AreaRow | null {
  const known = KNOWN_FORMS[form.formKey];
  const open = linkFor(FORM_BUILDER, 'Open in Form Builder', { form: form.formKey });
  const builder = findPage(FORM_BUILDER);
  if (!open || !builder) {
    return null;
  }
  const also: AreaLink[] = [];
  for (const a of known?.also ?? []) {
    const link = canOpen(a.pageId) ? linkFor(a.pageId, a.label) : null;
    if (link) {
      also.push(link);
    }
  }
  return {
    id: `form-${form.formKey}`,
    title: known?.title ?? (form.title?.trim() || form.formKey),
    controls: known?.controls ?? 'Sections and fields of this form.',
    usedBy: known?.usedBy ?? [],
    scope: scopeLabel(builder.scope),
    open,
    also,
  };
}

/**
 * The sections of the Forms & Customisation page. Pure: the caller passes the forms the server
 * returned (`null` when that call failed) and a predicate for the registry's access rules.
 * Form rows exist only for forms that were returned, so a school without a form never sees it.
 */
export function buildFormsArea(
  forms: readonly FormListItem[] | null,
  canOpen: (pageId: string) => boolean,
): AreaSection[] {
  const sections: AreaSection[] = [];

  if (forms && canOpen(FORM_BUILDER)) {
    const byKey = new Map(forms.filter((f) => f?.formKey).map((f) => [f.formKey, f]));
    const core = CORE_ORDER.map((k) => byKey.get(k)).filter((f): f is FormListItem => !!f);
    const others = forms.filter((f) => f?.formKey && !CORE_ORDER.includes(f.formKey));
    const coreRows = core.map((f) => formRow(f, canOpen)).filter((r): r is AreaRow => !!r);
    const otherRows = others.map((f) => formRow(f, canOpen)).filter((r): r is AreaRow => !!r);
    if (coreRows.length) {
      sections.push({
        id: 'forms',
        title: 'Form definitions',
        description: 'Sections and fields of each form. Only forms your school has are listed.',
        rows: coreRows,
      });
    }
    if (otherRows.length) {
      sections.push({
        id: 'other-forms',
        title: `Other forms (${otherRows.length})`,
        description: 'Forms used by other modules.',
        rows: otherRows,
        collapsed: true,
      });
    }
  }

  const single = (
    sectionId: string,
    title: string,
    description: string,
    entries: ({ row: AreaRow; page: SettingsPageDef } | null)[],
  ): void => {
    const rows = entries.filter((e): e is { row: AreaRow; page: SettingsPageDef } => !!e && canOpen(e.page.id)).map((e) => e.row);
    if (rows.length) {
      sections.push({ id: sectionId, title, description, rows });
    }
  };

  single('custom-fields', 'Add your own fields', 'Extra fields that are not part of the standard forms.', [
    pageRow('custom-fields', 'custom-fields', { title: 'Custom fields (student)', controls: 'Extra fields on the student record. Field keys are not shown by default.' }),
  ]);
  single('cards', 'Cards and printing', 'What prints on cards.', [
    pageRow('id-card-fields', 'id-card-fields', { title: 'ID card fields', controls: 'Which fields print on student ID cards, and in what order.' }),
  ]);
  single('layout', 'Screen layout', 'How long forms and lists look.', [
    pageRow('form-layouts', 'form-layouts', { title: 'Form layouts', controls: 'Tab order, labels and visibility of long forms.' }),
    pageRow('list-tables', 'list-tables', { title: 'List and table columns', controls: 'Column visibility, order, labels, density and page size.' }),
  ]);
  single('menus', 'Menus and navigation', 'What people see in the sidebar.', [
    pageRow('menu-builder', 'menu-builder', { title: 'Menu Builder', controls: 'Rename, reorder or hide sidebar menu items.' }),
    pageRow('sidebar-recent', 'institution', { title: 'Sidebar: Recently visited', controls: 'Show or hide the Recently visited block in the sidebar.', openLabel: 'Open Institution settings' }),
  ]);

  return sections;
}

/** Every route the page can link to. Used by tests to prove each one exists. */
export function areaLinks(sections: readonly AreaSection[]): AreaLink[] {
  return sections.flatMap((s) => s.rows.flatMap((r) => [r.open, ...r.also]));
}
