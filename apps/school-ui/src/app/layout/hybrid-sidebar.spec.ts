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
  it('keeps sibling links so direct URLs stay reachable from the menu', () => {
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
    expect(next.find((s) => s.id === 'students')?.items.map((i) => i.label)).toEqual([
      'Directory',
      'Parents',
      'Student privacy',
    ]);
    expect(next.find((s) => s.id === 'admissions')?.items.map((i) => i.label)).toEqual([
      'Applications',
      'Enquiries',
    ]);
  });

  it('does not drop a section that still has catalog links', () => {
    const finance = section('finance', [
      ['/admin/finance-workspace', 'Finance Workspace'],
      ['/admin/fee', 'Fees'],
    ]);
    expect(applyHybridSidebar([finance], [])[0].items.length).toBe(2);
  });

  it('keeps Leads, Support, and the other module desks on the default registry', () => {
    const admissions = section('admissions', [
      ['/admin/leads', 'Enquiries'],
      ['/admin/admission', 'Applications'],
      ['/admin/admission/form-settings', 'Form Settings'],
      ['/admin/admission/merit-seats', 'Merit & seats'],
    ]);
    const comms = section('comms', [
      ['/admin/comms', 'Messages'],
      ['/admin/whatsapp', 'WhatsApp'],
      ['/admin/notifications', 'Notices'],
    ]);
    const support = section('support', [
      ['/admin/support/tickets', 'My Ticket'],
      ['/admin/support/new', 'Report issue'],
    ]);
    const next = applyHybridSidebar([admissions, comms, support]);
    expect(next.find((s) => s.id === 'admissions')?.items.map((i) => i.path)).toEqual([
      '/admin/leads',
      '/admin/admission',
      '/admin/admission/form-settings',
      '/admin/admission/merit-seats',
    ]);
    expect(next.find((s) => s.id === 'comms')?.items.map((i) => i.label)).toEqual([
      'Messages',
      'WhatsApp',
      'Notices',
    ]);
    expect(next.find((s) => s.id === 'support')?.items.map((i) => i.label)).toEqual([
      'My Ticket',
      'Report issue',
    ]);
  });
});
