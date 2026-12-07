import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildCertificatesWorkspaceSlots } from './certificates-workspace.slots';

describe('buildCertificatesWorkspaceSlots (PRE-HR+ Crt)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
  };

  it('builds Dashboard Overview, All Certificates List, Designer Reports, Types Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildCertificatesWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['overview', 'list', 'reports', 'settings']);
    expect(visible.find((s) => s.id === 'overview')?.primary.path).toBe(
      '/admin/certificates/dashboard',
    );
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/certificates');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'all-certificates',
    ]);
    expect(visible.find((s) => s.id === 'reports')?.items.map((i) => i.id)).toEqual(['designer']);
    expect(visible.find((s) => s.id === 'reports')?.items[0].queryParams).toEqual({
      from: 'certificates',
    });
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'certificate-types',
    ]);
  });

  it('omits empty Add (no separate Add route)', () => {
    const visible = visibleModuleWorkspaceSlots(buildCertificatesWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('add');
  });

  it('preserves FEATURE_REPORT_BUILDER + campus-admin roles', () => {
    const teacher = visibleModuleWorkspaceSlots(
      buildCertificatesWorkspaceSlots({
        isEnabled: () => true,
        role: 'TEACHER',
      }),
    );
    expect(teacher).toEqual([]);

    const noFeature = visibleModuleWorkspaceSlots(
      buildCertificatesWorkspaceSlots({
        isEnabled: () => false,
        role: 'ADMIN',
      }),
    );
    expect(noFeature).toEqual([]);

    const principal = visibleModuleWorkspaceSlots(
      buildCertificatesWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_REPORT_BUILDER',
        role: 'PRINCIPAL',
      }),
    );
    expect(principal.map((s) => s.id)).toEqual(['overview', 'list', 'reports', 'settings']);
  });
});
