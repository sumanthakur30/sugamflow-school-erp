import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildCommsWorkspaceSlots } from './comms-workspace.slots';

describe('buildCommsWorkspaceSlots (PRE-HR+ Comm)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
  };

  it('builds Messages as List primary with WhatsApp · CMS · tickets; Report issue in Add; Notices in Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildCommsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list', 'add', 'settings']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/comms');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'messages',
      'whatsapp',
      'website-cms',
      'my-tickets',
    ]);
    expect(visible.find((s) => s.id === 'add')?.items.map((i) => i.id)).toEqual([
      'report-issue',
    ]);
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'notices',
    ]);
  });

  it('omits Overview / Reports (D6c / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildCommsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('reports');
  });

  it('preserves FEATURE_COMMS_HUB + campus-admin roles for Messages / WhatsApp', () => {
    const teacher = visibleModuleWorkspaceSlots(
      buildCommsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_COMMS_HUB' || f === 'FEATURE_WEBSITE_CMS',
        role: 'TEACHER',
      }),
    );
    expect(teacher.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'my-tickets',
    ]);

    const principal = visibleModuleWorkspaceSlots(
      buildCommsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_COMMS_HUB',
        role: 'PRINCIPAL',
      }),
    );
    expect(principal.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'messages',
      'whatsapp',
      'my-tickets',
    ]);
  });

  it('gates Website CMS on FEATURE_WEBSITE_CMS + platform-admin roles (no PRINCIPAL)', () => {
    const principal = visibleModuleWorkspaceSlots(
      buildCommsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_WEBSITE_CMS',
        role: 'PRINCIPAL',
      }),
    );
    expect(principal.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'my-tickets',
    ]);

    const admin = visibleModuleWorkspaceSlots(
      buildCommsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_WEBSITE_CMS',
        role: 'ADMIN',
      }),
    );
    expect(admin.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'website-cms',
      'my-tickets',
    ]);
  });

  it('keeps ungated Notices + support when comms features are off', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildCommsWorkspaceSlots({
        isEnabled: () => false,
        role: 'TEACHER',
      }),
    );
    expect(visible.map((s) => s.id)).toEqual(['list', 'add', 'settings']);
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'my-tickets',
    ]);
    expect(visible.find((s) => s.id === 'add')?.items.map((i) => i.id)).toEqual([
      'report-issue',
    ]);
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'notices',
    ]);
  });
});
