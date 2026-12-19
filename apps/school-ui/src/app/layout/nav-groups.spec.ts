import { buildNavSections, findActiveNav } from './nav-groups';
import { NavGroup, NavItem, SIDE_NAV, TOP_NAV, navHref } from './nav-catalog';
import { applySavedMenu, catalogAsMenu, keepStudentImportLink } from './menu-drive';
import { roleKey, roleLabel } from '../core/role-label';
import { applyHybridSidebar } from './hybrid-sidebar';

const catalog: NavGroup[] = [...TOP_NAV, ...SIDE_NAV];
const all = () => true;

function labels(sections: ReturnType<typeof buildNavSections>): string[] {
  return sections.flatMap((section) => section.items.map((item) => item.label));
}

describe('15-group navigation', () => {
  it('places every catalog route in exactly one group', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    const hrefs = sections.flatMap((section) => section.items.map((item) => navHref(item)));
    const expected = [...new Set(catalog.flatMap((group) => group.items.map((item) => navHref(item))))];
    expect(hrefs.length).toBe(expected.length);
    for (const href of expected) {
      expect(hrefs).toContain(href);
    }
    expect(sections.length <= 16).toBeTrue();
  });

  it('keeps the labels staff already use', () => {
    const shown = labels(buildNavSections('small', catalog, catalog, all));
    for (const label of [
      'Home',
      'Directory',
      'Finance Workspace',
      'Attendance',
      'Exams',
      'Report cards',
      'Result approvals',
      'Staff',
      'Messages',
      'WhatsApp',
      'Reports & Analytics',
      'Configuration/Settings',
      'Board export',
      'Add student',
      'Staff attendance',
      'Attendance percentage',
      'Attendance register',
      'Attendance devices',
      'Attendance settings',
      'Biometric attendance',
      'Enquiries',
      'Applications',
      'Form Settings',
      'Merit & seats',
      'Promotion',
      'Notices',
      'Report designer',
      'Certificate Management',
      'All Certificates',
      'Certificate Types',
      'Designer',
      'Offline attendance',
      'Student privacy',
      'Board Compliance',
      'ID Card Management',
      'User & Role Management',
      'Import students',
      'Admit Cards',
      'Transfer Certificate',
      'Campuses',
      'Payroll',
      'Transport',
      'Library',
    ]) {
      expect(shown).toContain(label);
    }
  });

  it('places Admin umbrella desks without duplicating hrefs (SPA-401)', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    const admin = sections.find((s) => s.id === 'admin');
    expect(admin?.label).toBe('Admin');
    const adminLabels = admin?.items.map((item) => item.label) ?? [];
    expect(adminLabels.slice(0, 6)).toEqual([
      'Reports & Analytics',
      'ID Card Management',
      'Certificate Management',
      'User & Role Management',
      'Import students',
      'Configuration/Settings',
    ]);
    expect(sections.some((s) => s.id === 'settings')).toBeFalse();
    expect(sections.find((s) => s.id === 'students')?.items.map((i) => i.path)).not.toContain(
      '/admin/id-cards',
    );
    expect(sections.find((s) => s.id === 'hr')?.items.map((i) => i.path)).not.toContain(
      '/admin/staff-access',
    );
    expect(sections.find((s) => s.id === 'certificates')?.items.map((i) => i.path)).not.toContain(
      '/admin/certificates/dashboard',
    );
    expect(sections.find((s) => s.id === 'reports')?.items.map((i) => i.path)).not.toContain(
      '/admin/reports-hub',
    );
    const hrefs = sections.flatMap((section) => section.items.map((item) => navHref(item)));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('places report cards and result approvals under Examinations (FP-3)', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    const exams = sections.find((s) => s.id === 'exams');
    const examLabels = exams?.items.map((item) => item.label) ?? [];
    expect(examLabels).toContain('Exams');
    expect(examLabels).toContain('Report cards');
    expect(examLabels).toContain('Result approvals');
    expect(examLabels).toContain('Admit Cards');
    expect(findActiveNav(sections, '/admin/exam/report-cards')?.item.label).toBe('Report cards');
    expect(findActiveNav(sections, '/admin/exam?tab=student')?.item.label).toBe('Result approvals');
    expect(labels(buildNavSections('college', catalog, catalog, all))).toContain('Transcripts');
  });

  it('places Merit & seats under Admissions (FP-3)', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    const admissions = sections.find((s) => s.id === 'admissions');
    const admissionLabels = admissions?.items.map((item) => item.label) ?? [];
    expect(admissionLabels).toContain('Enquiries');
    expect(admissionLabels).toContain('Applications');
    expect(admissionLabels).toContain('Form Settings');
    expect(admissionLabels).toContain('Merit & seats');
    expect(findActiveNav(sections, '/admin/admission/merit-seats')?.item.label).toBe('Merit & seats');
  });

  it('places Health & discipline under Students (FP-3)', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    const students = sections.find((s) => s.id === 'students');
    const studentLabels = students?.items.map((item) => item.label) ?? [];
    expect(studentLabels).toContain('Directory');
    expect(studentLabels).toContain('Health & discipline');
    expect(findActiveNav(sections, '/admin/students/wellness')?.item.label).toBe(
      'Health & discipline',
    );
  });

  it('places WhatsApp under Communication (FP-3)', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    const comms = sections.find((s) => s.id === 'comms');
    const commsLabels = comms?.items.map((item) => item.label) ?? [];
    expect(commsLabels).toContain('Messages');
    expect(commsLabels).toContain('WhatsApp');
    expect(commsLabels).toContain('Notices');
    expect(findActiveNav(sections, '/admin/whatsapp')?.item.label).toBe('WhatsApp');
  });

  it('hides portal previews, Student master alias, and Finance tab deep-links from the sidebar (FP-2a)', () => {
    const shown = labels(buildNavSections('small', catalog, catalog, all));
    for (const label of [
      'Parent app',
      'Parent App',
      'Student',
      'Teacher app',
      'Teacher App',
      'Student master',
      'Fees',
      'Fee Collection',
      'Fee desk',
      'Fee dues',
      'Finance / Payments',
      'Income & Expense',
      'Data Readiness',
      'Documents Vault',
      'Campaign Workspace',
      'Import Center',
      'Disclosure Preview',
      'Platform Templates',
    ]) {
      expect(shown).not.toContain(label);
    }
    const finance = buildNavSections('small', catalog, catalog, all).find((s) => s.id === 'finance');
    expect(finance?.items.map((item) => item.label)).toEqual(['Finance Workspace']);
    const reports = buildNavSections('small', catalog, catalog, all).find((s) => s.id === 'reports');
    const complianceRows = reports?.items.filter((item) => item.path.startsWith('/admin/compliance')) ?? [];
    expect(complianceRows.map((item) => item.label)).toEqual(['Board Compliance']);
  });

  it('places certificate register screens under the Certificates group', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    const certs = sections.find((s) => s.id === 'certificates');
    const certLabels = certs?.items.map((item) => item.label) ?? [];
    expect(certLabels).not.toContain('Dashboard');
    expect(certLabels).toContain('All Certificates');
    expect(certLabels).toContain('Certificate Types');
    expect(certLabels).toContain('Designer');
  });

  it('lists the builder tools under Admin instead of hiding them', () => {
    const admin = buildNavSections('small', catalog, catalog, all).find((s) => s.id === 'admin');
    const adminLabels = admin?.items.map((item) => item.label) ?? [];
    expect(adminLabels).toContain('Form Builder');
    expect(adminLabels).toContain('Workflows');
    expect(adminLabels).toContain('Menu Builder');
    expect(adminLabels).toContain('Import students');
  });

  it('respects role, feature and permission filtering done by keep()', () => {
    const keep = (item: NavItem) => item.feature !== 'FEATURE_TRANSPORT' && !item.roles?.length;
    const groups = applySavedMenu(catalog, [], keep);
    const sections = buildNavSections('small', groups, catalog, keep);
    expect(sections.some((section) => section.id === 'transport')).toBeFalse();
    expect(labels(sections)).not.toContain('Form Builder');
    expect(labels(sections)).toContain('Finance Workspace');
  });

  it('uses college and coaching wording', () => {
    const college = labels(buildNavSections('college', catalog, catalog, all));
    expect(college).toContain('Results');
    expect(college).toContain('Faculty');
    expect(college).toContain('College');
    expect(labels(buildNavSections('coaching', catalog, catalog, all))).toContain('Tests');
    expect(labels(buildNavSections('small', catalog, catalog, all))).not.toContain('College');
  });

  it('keeps a label renamed in Menu Builder and hides items switched off there', () => {
    const saved = catalogAsMenu(catalog);
    const students = saved.find((node) => node.id === 'students')!;
    students.children.find((child) => child.route === '/admin/student-directory')!.label = 'Find a student';
    students.children.find((child) => child.route === '/admin/gate-pass')!.visible = false;
    const groups = applySavedMenu(catalog, saved, all);
    const shown = labels(buildNavSections('small', groups, catalog, all));
    expect(shown).toContain('Find a student');
    expect(shown).not.toContain('Gate pass');
  });

  it('calls notifications Messages when the comms hub is not available', () => {
    const keep = (item: NavItem) => item.path !== '/admin/comms';
    const comms = buildNavSections('small', applySavedMenu(catalog, [], keep), catalog, keep).find(
      (s) => s.id === 'comms',
    );
    expect(comms?.items.map((item) => item.label)).toContain('Messages');
  });
});

describe('Admin student import link', () => {
  const owner = (item: NavItem) =>
    !item.roles?.length || item.roles.map(roleKey).includes('SHOP_OWNER');
  const sidebar = (
    saved: ReturnType<typeof catalogAsMenu> | [],
    keep: (item: NavItem) => boolean = owner,
  ) => {
    const groups = keepStudentImportLink(
      [...applySavedMenu(TOP_NAV, saved, keep), ...applySavedMenu(SIDE_NAV, saved, keep)],
      catalog,
      saved,
      keep,
    );
    return applyHybridSidebar(buildNavSections('small', groups, catalog, keep));
  };

  it('lists Import students under Admin after the Students sidebar collapse', () => {
    const sections = sidebar([]);
    const admin = sections.find((s) => s.id === 'admin');
    expect(admin?.items.map((item) => item.label)).toContain('Import students');
    expect(admin?.items.map((item) => navHref(item))).toContain('/admin/import');
    expect(sections.find((s) => s.id === 'students')?.items.map((item) => item.path)).toEqual([
      '/admin/student-directory',
    ]);
    expect(findActiveNav(sections, '/admin/import')?.section.id).toBe('admin');
    expect(findActiveNav(sections, '/admin/import')?.item.label).toBe('Import students');
  });

  it('adds Import students to a menu saved before the Admin link existed', () => {
    const saved = catalogAsMenu(catalog);
    const admin = saved.find((node) => node.id === 'admin')!;
    admin.children = admin.children.filter((child) => child.route !== '/admin/import');
    const students = saved.find((node) => node.id === 'students')!;
    students.children = students.children.filter((child) => child.route !== '/admin/import');
    const sections = sidebar(saved);
    expect(sections.find((s) => s.id === 'admin')?.items.map((item) => navHref(item))).toContain(
      '/admin/import',
    );
  });

  it('does not bring back Import students after the school switched it off', () => {
    const saved = catalogAsMenu(catalog);
    const admin = saved.find((node) => node.id === 'admin')!;
    admin.children.find((child) => child.route === '/admin/import')!.visible = false;
    const sections = sidebar(saved);
    expect(sections.find((s) => s.id === 'admin')?.items.map((item) => navHref(item))).not.toContain(
      '/admin/import',
    );
  });

  it('hides Import students without student master or an import role', () => {
    const noFlag = (item: NavItem) => item.feature !== 'FEATURE_STUDENT_MASTER';
    expect(
      sidebar([], noFlag)
        .find((s) => s.id === 'admin')
        ?.items.map((item) => navHref(item)),
    ).not.toContain('/admin/import');
    const teacher = (item: NavItem) => !item.roles?.length || item.roles.map(roleKey).includes('TEACHER');
    expect(
      sidebar([], teacher)
        .find((s) => s.id === 'admin')
        ?.items.map((item) => navHref(item)),
    ).not.toContain('/admin/import');
  });
});

describe('Website CMS and Mandatory Disclosure links', () => {
  const owner = (item: NavItem) =>
    (!item.roles?.length || item.roles.map(roleKey).includes('SHOP_OWNER')) && item.feature !== 'FEATURE_OFF';
  const adminHrefs = (sections: ReturnType<typeof buildNavSections>) =>
    (sections.find((s) => s.id === 'admin')?.items ?? []).map((item) => navHref(item));

  it('lists both under Admin after the hybrid sidebar collapse', () => {
    const groups = applySavedMenu(catalog, [], owner);
    const sections = applyHybridSidebar(buildNavSections('small', groups, catalog, owner));
    const admin = sections.find((s) => s.id === 'admin')!;
    expect(admin.items.map((i) => i.label)).toContain('Website CMS');
    expect(admin.items.map((i) => i.label)).toContain('Mandatory Disclosure');
    expect(adminHrefs(sections)).toContain('/admin/website-cms');
    expect(adminHrefs(sections)).toContain('/admin/website-cms?tab=disclosure');
    expect(sections.find((s) => s.id === 'comms')?.items.map((i) => i.path)).not.toContain(
      '/admin/website-cms',
    );
  });

  it('hides both without FEATURE_WEBSITE_CMS or an owner/admin role', () => {
    const noFlag = (item: NavItem) => item.feature !== 'FEATURE_WEBSITE_CMS';
    expect(adminHrefs(buildNavSections('small', applySavedMenu(catalog, [], noFlag), catalog, noFlag))).not.toContain(
      '/admin/website-cms',
    );
    const principal = (item: NavItem) => !item.roles?.length || item.roles.map(roleKey).includes('PRINCIPAL');
    const sections = buildNavSections('small', applySavedMenu(catalog, [], principal), catalog, principal);
    expect(adminHrefs(sections)).not.toContain('/admin/website-cms?tab=disclosure');
  });

  it('keeps Website CMS and adds Mandatory Disclosure to a menu saved before the link existed', () => {
    const saved = catalogAsMenu(catalog);
    const design = saved.find((node) => node.id === 'design')!;
    design.children = design.children.filter((child) => child.route !== '/admin/website-cms?tab=disclosure');
    const sections = applyHybridSidebar(buildNavSections('small', applySavedMenu(catalog, saved, owner), catalog, owner));
    expect(adminHrefs(sections)).toContain('/admin/website-cms');
    expect(adminHrefs(sections)).toContain('/admin/website-cms?tab=disclosure');
  });

  it('does not bring back a link the school switched off in Menu Builder', () => {
    const saved = catalogAsMenu(catalog);
    const design = saved.find((node) => node.id === 'design')!;
    design.children.find((child) => child.route === '/admin/website-cms?tab=disclosure')!.visible = false;
    const sections = buildNavSections('small', applySavedMenu(catalog, saved, owner), catalog, owner);
    expect(adminHrefs(sections)).toContain('/admin/website-cms');
    expect(adminHrefs(sections)).not.toContain('/admin/website-cms?tab=disclosure');
  });

  it('highlights the matching link for the Disclosure deep link', () => {
    const sections = buildNavSections('small', catalog, catalog, all);
    expect(findActiveNav(sections, '/admin/website-cms?tab=disclosure')?.item.label).toBe('Mandatory Disclosure');
    expect(findActiveNav(sections, '/admin/website-cms')?.item.label).toBe('Website CMS');
  });
});

describe('active navigation lookup', () => {
  const sections = buildNavSections('small', catalog, catalog, all);

  it('matches query-param links and nested paths', () => {
    expect(findActiveNav(sections, '/admin/id-cards')?.item.label).toBe('ID Card Management');
    expect(findActiveNav(sections, '/admin/id-cards')?.section.id).toBe('admin');
    expect(findActiveNav(sections, '/admin/reports')?.item.label).toBe('Report designer');
    expect(findActiveNav(sections, '/admin/staff-directory/add')?.item.label).toBe('Add Staff');
    expect(findActiveNav(sections, '/admin/students/abc/360')?.section.id).toBe('students');
    expect(findActiveNav(sections, '/admin/finance-workspace?tab=collection')?.item.label).toBe(
      'Finance Workspace',
    );
    expect(findActiveNav(sections, '/admin/compliance/readiness')?.item.label).toBe('Board Compliance');
    expect(findActiveNav(sections, '/admin/staff-access')?.section.id).toBe('admin');
    expect(findActiveNav(sections, '/admin/unknown')).toBe(null);
  });
});

describe('role labels', () => {
  it('shows Owner without changing the role code', () => {
    expect(roleKey('SHOP OWNER')).toBe('SHOP_OWNER');
    expect(roleLabel('SHOP OWNER')).toBe('Owner');
    expect(roleLabel('SHOP_OWNER')).toBe('Owner');
  });
});
