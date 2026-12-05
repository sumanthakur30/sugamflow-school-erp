import {
  RUNTIME_NAV_BOOTSTRAP,
  bootstrapPathForNav,
  isNavPathUnhealthyIn,
} from './module-runtime-health.util';

describe('module-runtime-health.util (FP-2b D7)', () => {
  it('maps Library and Hostel desks to bootstrap probes', () => {
    expect(RUNTIME_NAV_BOOTSTRAP['/admin/library']).toBe('/api/library/bootstrap');
    expect(RUNTIME_NAV_BOOTSTRAP['/admin/hostel']).toBe('/api/hostel/bootstrap');
    expect(bootstrapPathForNav('/admin/library')).toBe('/api/library/bootstrap');
    expect(bootstrapPathForNav('/admin/hostel?tab=beds')).toBe('/api/hostel/bootstrap');
    expect(bootstrapPathForNav('/admin/dashboard')).toBe(undefined);
  });

  it('hides gated desks only when their bootstrap URL is unhealthy', () => {
    const unhealthy = new Set(['/api/library/bootstrap']);
    expect(isNavPathUnhealthyIn('/admin/library', unhealthy)).toBe(true);
    expect(isNavPathUnhealthyIn('/admin/library?x=1', unhealthy)).toBe(true);
    expect(isNavPathUnhealthyIn('/admin/hostel', unhealthy)).toBe(false);
    expect(isNavPathUnhealthyIn('/admin/dashboard', unhealthy)).toBe(false);
    expect(isNavPathUnhealthyIn('/admin/library', new Set())).toBe(false);
  });
});
