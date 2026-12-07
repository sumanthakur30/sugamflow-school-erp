import { visibleModuleWorkspaceSlots } from './module-workspace.util';
import { buildStudentsWorkspaceSlots } from '../../features/students/students-workspace.slots';
import { buildAdmissionsWorkspaceSlots } from '../../features/admission/admissions-workspace.slots';
import { buildAttendanceWorkspaceSlots } from '../../features/attendance/attendance-workspace.slots';
import { buildAcademicsWorkspaceSlots } from '../../features/academic/academics-workspace.slots';
import { buildExaminationsWorkspaceSlots } from '../../features/exam/examinations-workspace.slots';
import { buildFinanceWorkspaceSlots } from '../../features/finance-workspace/finance-workspace.slots';
import { buildHrWorkspaceSlots } from '../../features/directory/hr-workspace.slots';
import { buildCommsWorkspaceSlots } from '../../features/comms/comms-workspace.slots';
import { buildLibraryWorkspaceSlots } from '../../features/library/library-workspace.slots';
import { buildTransportWorkspaceSlots } from '../../features/transport/transport-workspace.slots';
import { buildHostelWorkspaceSlots } from '../../features/hostel/hostel-workspace.slots';
import { buildInventoryWorkspaceSlots } from '../../features/inventory/inventory-workspace.slots';
import { buildCertificatesWorkspaceSlots } from '../../features/certificates/certificates-workspace.slots';

describe('Module Workspace RBAC smoke (PRE-POLISH / D11a admin)', () => {
  const adminOn = {
    isEnabled: () => true,
    hasAnyPermission: () => true,
    role: 'ADMIN',
    permissions: ['MANAGE_ACADEMIC_STRUCTURE', 'MANAGE_FINANCE', 'MANAGE_STAFF'],
    preset: 'school',
  };

  it('exposes List (or Overview) for every domain when features/roles are on', () => {
    const visibleByDomain = {
      Students: visibleModuleWorkspaceSlots(buildStudentsWorkspaceSlots(adminOn)),
      Admissions: visibleModuleWorkspaceSlots(buildAdmissionsWorkspaceSlots(adminOn)),
      Attendance: visibleModuleWorkspaceSlots(buildAttendanceWorkspaceSlots(adminOn)),
      Academics: visibleModuleWorkspaceSlots(buildAcademicsWorkspaceSlots(adminOn)),
      Examinations: visibleModuleWorkspaceSlots(buildExaminationsWorkspaceSlots(adminOn)),
      Finance: visibleModuleWorkspaceSlots(buildFinanceWorkspaceSlots(adminOn)),
      HR: visibleModuleWorkspaceSlots(buildHrWorkspaceSlots(adminOn)),
      Communication: visibleModuleWorkspaceSlots(buildCommsWorkspaceSlots(adminOn)),
      Library: visibleModuleWorkspaceSlots(buildLibraryWorkspaceSlots(adminOn)),
      Transport: visibleModuleWorkspaceSlots(buildTransportWorkspaceSlots(adminOn)),
      Hostel: visibleModuleWorkspaceSlots(buildHostelWorkspaceSlots(adminOn)),
      Inventory: visibleModuleWorkspaceSlots(buildInventoryWorkspaceSlots(adminOn)),
      Certificates: visibleModuleWorkspaceSlots(buildCertificatesWorkspaceSlots(adminOn)),
    };

    for (const [label, visible] of Object.entries(visibleByDomain)) {
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.every((slot) => slot.items.every((item) => Boolean(item.path)))).toBe(true);
      void label;
    }
  });

  it('hides feature-gated domains when flags/roles are off (preserve FEATURE_* / RBAC)', () => {
    const gatedOff = {
      isEnabled: () => false,
      hasAnyPermission: () => false,
      role: 'PARENT',
      permissions: [] as string[],
      preset: 'school',
    };

    expect(visibleModuleWorkspaceSlots(buildStudentsWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildAdmissionsWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildAttendanceWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildExaminationsWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildFinanceWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildHrWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildLibraryWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildTransportWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildHostelWorkspaceSlots(gatedOff))).toEqual([]);
    expect(visibleModuleWorkspaceSlots(buildCertificatesWorkspaceSlots(gatedOff))).toEqual([]);

    // Inventory keeps ungated Add-ons List sibling even when FEATURE_INVENTORY is off.
    const inventory = visibleModuleWorkspaceSlots(buildInventoryWorkspaceSlots(gatedOff));
    expect(inventory.map((s) => s.id)).toEqual(['list']);
    expect(inventory[0].items.map((i) => i.id)).toEqual(['addons']);

    // Communication keeps ungated support + Notices destinations (nav-catalog parity).
    const comms = visibleModuleWorkspaceSlots(buildCommsWorkspaceSlots(gatedOff));
    expect(comms.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['my-tickets']);
    expect(comms.find((s) => s.id === 'add')?.items.map((i) => i.id)).toEqual(['report-issue']);
    expect(comms.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual(['notices']);
  });

  it('omits empty Overview / Reports / Settings slots (no fake destinations)', () => {
    const samples = [
      buildStudentsWorkspaceSlots(adminOn),
      buildFinanceWorkspaceSlots(adminOn),
      buildAcademicsWorkspaceSlots(adminOn),
      buildCertificatesWorkspaceSlots(adminOn),
    ];
    for (const slots of samples) {
      expect(visibleModuleWorkspaceSlots(slots).every((s) => s.items.length > 0)).toBe(true);
      for (const slot of slots) {
        if (!slot.items.length) {
          expect(['overview', 'add', 'reports', 'settings']).toContain(slot.id);
        }
      }
    }
  });
});
