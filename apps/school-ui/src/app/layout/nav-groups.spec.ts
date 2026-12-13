import { buildNavSections, findActiveNav } from './nav-groups';
import { NavGroup, NavItem, SIDE_NAV, TOP_NAV, navHref } from './nav-catalog';
import { applySavedMenu, catalogAsMenu } from './menu-drive';
import { roleKey, roleLabel } from '../core/role-label';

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
    expect(adminLabels.slice(0, 5)).toEqual([
      'Reports & Analytics',
      'ID Card Management',
      'Certificate Management',
      'User & Role Management',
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
