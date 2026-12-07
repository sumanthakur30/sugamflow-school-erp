import { applyHybridSidebar, HybridSidebarRule } from './hybrid-sidebar';
import { NavSection } from './nav-groups';

function section(id: NavSection['id'], labels: Array<[path: string, label: string]>): NavSection {
  return {
    id,
    label: id,
    icon: id,
    items: labels.map(([path, label]) => ({ path, label })),
  };
}

describe('hybrid sidebar (PRE-SHELL / D3c)', () => {
  it('keeps primary List child and hides siblings when a module opts in', () => {
    const students = section('students', [
      ['/admin/student-directory', 'Directory'],
      ['/admin/parents', 'Parents'],
      ['/admin/privacy', 'Student privacy'],
    ]);
    const admissions = section('admissions', [
      ['/admin/admission', 'Applications'],
      ['/admin/leads', 'Enquiries'],
    ]);
    const rules: HybridSidebarRule[] = [
      {
        sectionId: 'students',
        primaryHref: '/admin/student-directory',
        enabled: true,
      },
    ];
    const next = applyHybridSidebar([students, admissions], rules);
    expect(next.find((s) => s.id === 'students')?.items.map((i) => i.label)).toEqual(['Directory']);
    expect(next.find((s) => s.id === 'admissions')?.items.map((i) => i.label)).toEqual([
      'Applications',
      'Enquiries',
    ]);
  });

  it('can add an optional More-in-module row', () => {
    const students = section('students', [
      ['/admin/student-directory', 'Directory'],
      ['/admin/students?add=1', 'Add student'],
    ]);
    const rules: HybridSidebarRule[] = [
      {
        sectionId: 'students',
        primaryHref: '/admin/student-directory',
        enabled: true,
        moreHref: '/admin/student-directory',
        moreLabel: 'More in Students',
      },
    ];
    // moreHref matches primary → more row skipped
    expect(applyHybridSidebar([students], rules)[0].items.length).toBe(1);

    const withMore: HybridSidebarRule[] = [
      {
        sectionId: 'students',
        primaryHref: '/admin/student-directory',
        enabled: true,
        moreHref: '/admin/students/workspace',
        moreLabel: 'More in Students',
      },
    ];
    const items = applyHybridSidebar([students], withMore)[0].items;
    expect(items.map((i) => i.label)).toEqual(['Directory', 'More in Students']);
    expect(items[1].path).toBe('/admin/students/workspace');
  });

  it('leaves sections untouched when rules are disabled or empty', () => {
    const finance = section('finance', [
      ['/admin/finance-workspace', 'Finance Workspace'],
      ['/admin/fee', 'Fees'],
    ]);
    expect(
      applyHybridSidebar([finance], [
        { sectionId: 'finance', primaryHref: '/admin/finance-workspace', enabled: false },
      ])[0].items.length,
    ).toBe(2);
    expect(applyHybridSidebar([finance], [])[0].items.length).toBe(2);
  });

  it('ships Finance, Students, Admissions, Attendance, Academics, Examinations, HR, Communication, Library, Transport, Hostel, Inventory, and Certificates as enabled hybrid modules on the default registry', () => {
    const finance = section('finance', [
      ['/admin/finance-workspace', 'Finance Workspace'],
      ['/admin/fee', 'Fees'],
    ]);
    const students = section('students', [
      ['/admin/student-directory', 'Directory'],
      ['/admin/parents', 'Parents'],
    ]);
    const admissions = section('admissions', [
      ['/admin/leads', 'Enquiries'],
      ['/admin/admission', 'Applications'],
      ['/admin/admission/form-settings', 'Form Settings'],
      ['/admin/admission/merit-seats', 'Merit & seats'],
    ]);
    const attendance = section('attendance', [
      ['/admin/attendance', 'Attendance'],
      ['/admin/attendance/staff', 'Staff attendance'],
      ['/admin/attendance/pending', 'Pending attendance'],
      ['/admin/attendance/percentage', 'Attendance percentage'],
      ['/admin/attendance/register', 'Attendance register'],
      ['/admin/attendance/settings', 'Attendance settings'],
    ]);
    const academics = section('academics', [
      ['/admin/academic', 'Academic Structure'],
      ['/admin/timetable', 'Timetable'],
      ['/admin/school-calendar', 'Calendar'],
      ['/admin/lms', 'LMS'],
      ['/admin/classroom', 'Classroom'],
      ['/admin/online-classes', 'Online Classes'],
    ]);
    const exams = section('exams', [
      ['/admin/exam', 'Exams'],
      ['/admin/exam/report-cards', 'Report cards'],
      ['/admin/exam?tab=student', 'Result approvals'],
      ['/admin/reports?template=admit_card', 'Admit Cards'],
    ]);
    const hr = section('hr', [
      ['/admin/staff-directory', 'Staff'],
      ['/admin/staff-directory/add', 'Add Staff'],
      ['/admin/staff-directory/invite', 'Invite login'],
      ['/admin/staff-access', 'Staff access'],
      ['/admin/payroll', 'Payroll'],
      ['/admin/app-users', 'App users'],
    ]);
    const comms = section('comms', [
      ['/admin/comms', 'Messages'],
      ['/admin/whatsapp', 'WhatsApp'],
      ['/admin/notifications', 'Notices'],
      ['/admin/website-cms', 'Website CMS'],
      ['/admin/support/new', 'Report issue'],
      ['/admin/support/tickets', 'My tickets'],
    ]);
    const library = section('library', [['/admin/library', 'Library']]);
    const transport = section('transport', [['/admin/transport', 'Transport']]);
    const hostel = section('hostel', [['/admin/hostel', 'Hostel']]);
    const inventory = section('inventory', [
      ['/admin/inventory', 'Inventory & Assets'],
      ['/admin/addons', 'Add-ons'],
      ['/admin/ops', 'Ops Depth'],
    ]);
    const certificates = section('certificates', [
      ['/admin/certificates/dashboard', 'Dashboard'],
      ['/admin/certificates', 'All Certificates'],
      ['/admin/certificate-types', 'Certificate Types'],
      ['/admin/reports?from=certificates', 'Designer'],
    ]);
    const next = applyHybridSidebar([
      finance,
      students,
      admissions,
      attendance,
      academics,
      exams,
      hr,
      comms,
      library,
      transport,
      hostel,
      inventory,
      certificates,
    ]);
    expect(next.find((s) => s.id === 'finance')?.items.map((i) => i.path)).toEqual([
      '/admin/finance-workspace',
    ]);
    // PRE-STU — Directory is the sole Students sidebar child (D3c / D4a).
    expect(next.find((s) => s.id === 'students')?.items.map((i) => i.label)).toEqual([
      'Directory',
    ]);
    // PRE-ADM — Applications is the sole Admissions sidebar child (D3c).
    expect(next.find((s) => s.id === 'admissions')?.items.map((i) => i.label)).toEqual([
      'Applications',
    ]);
    // PRE-ATT — roster is the sole Attendance sidebar child (D3c).
    expect(next.find((s) => s.id === 'attendance')?.items.map((i) => i.label)).toEqual([
      'Attendance',
    ]);
    // PRE-ACAD — CSR Academic Structure is the sole Academics sidebar child (D3c).
    expect(next.find((s) => s.id === 'academics')?.items.map((i) => i.label)).toEqual([
      'Academic Structure',
    ]);
    // PRE-EXAM — Exams desk is the sole Examinations sidebar child (D3c).
    expect(next.find((s) => s.id === 'exams')?.items.map((i) => i.label)).toEqual(['Exams']);
    // PRE-HR — Staff directory is the sole HR & Staff sidebar child (D3c).
    expect(next.find((s) => s.id === 'hr')?.items.map((i) => i.label)).toEqual(['Staff']);
    // PRE-HR+ Comm — Messages is the sole Communication sidebar child (D3c).
    expect(next.find((s) => s.id === 'comms')?.items.map((i) => i.label)).toEqual(['Messages']);
    // PRE-HR+ Lib — Library desk is the sole Library sidebar child (D3c).
    expect(next.find((s) => s.id === 'library')?.items.map((i) => i.label)).toEqual(['Library']);
    // PRE-HR+ Trn — Transport desk is the sole Transport sidebar child (D3c).
    expect(next.find((s) => s.id === 'transport')?.items.map((i) => i.label)).toEqual([
      'Transport',
    ]);
    // PRE-HR+ Hst — Hostel desk is the sole Hostel sidebar child (D3c).
    expect(next.find((s) => s.id === 'hostel')?.items.map((i) => i.label)).toEqual(['Hostel']);
    // PRE-HR+ Inv — Inventory desk is the sole Inventory & Assets sidebar child (D3c).
    expect(next.find((s) => s.id === 'inventory')?.items.map((i) => i.label)).toEqual([
      'Inventory & Assets',
    ]);
    // PRE-HR+ Crt — All Certificates is the sole Certificates sidebar child (D3c).
    expect(next.find((s) => s.id === 'certificates')?.items.map((i) => i.label)).toEqual([
      'All Certificates',
    ]);
  });
});
