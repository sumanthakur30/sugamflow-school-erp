import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildExaminationsWorkspaceSlots } from './examinations-workspace.slots';

describe('buildExaminationsWorkspaceSlots (PRE-EXAM)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
    preset: 'small',
  };

  it('builds Exams as List primary and places Report cards + Admit Cards in Reports (D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildExaminationsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list', 'reports']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/exam');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'exams',
      'result-approvals',
    ]);
    expect(visible.find((s) => s.id === 'reports')?.items.map((i) => i.id)).toEqual([
      'report-cards',
      'admit-cards',
    ]);
    expect(visible.find((s) => s.id === 'reports')?.items.map((i) => i.path)).toEqual([
      '/admin/exam/report-cards',
      '/admin/reports',
    ]);
  });

  it('omits Overview / Add / Settings (D6c / D7a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildExaminationsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('add');
    expect(visible.map((s) => s.id)).not.toContain('settings');
  });

  it('preserves FEATURE_EXAM for List + Report cards and gates Admit Cards on REPORT_BUILDER + admin', () => {
    const teacher = visibleModuleWorkspaceSlots(
      buildExaminationsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_EXAM',
        role: 'TEACHER',
        preset: 'small',
      }),
    );
    expect(teacher.map((s) => s.id)).toEqual(['list', 'reports']);
    expect(teacher.find((s) => s.id === 'reports')?.items.map((i) => i.id)).toEqual([
      'report-cards',
    ]);

    const adminNoBuilder = visibleModuleWorkspaceSlots(
      buildExaminationsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_EXAM',
        role: 'ADMIN',
        preset: 'small',
      }),
    );
    expect(adminNoBuilder.find((s) => s.id === 'reports')?.items.map((i) => i.id)).toEqual([
      'report-cards',
    ]);
  });

  it('uses preset-sensitive Exams / Report cards labels', () => {
    const coaching = visibleModuleWorkspaceSlots(
      buildExaminationsWorkspaceSlots({
        isEnabled: () => true,
        role: 'ADMIN',
        preset: 'coaching',
      }),
    );
    expect(coaching.find((s) => s.id === 'list')?.items[0].label).toBe('Tests');
    expect(coaching.find((s) => s.id === 'reports')?.items[0].label).toBe('Report cards');

    const college = visibleModuleWorkspaceSlots(
      buildExaminationsWorkspaceSlots({
        isEnabled: () => true,
        role: 'ADMIN',
        preset: 'college',
      }),
    );
    expect(college.find((s) => s.id === 'list')?.items[0].label).toBe('Results');
    expect(college.find((s) => s.id === 'reports')?.items[0].label).toBe('Transcripts');
  });

  it('omits Examinations slots when FEATURE_EXAM is off and Admit Cards unreachable', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildExaminationsWorkspaceSlots({
        isEnabled: () => false,
        role: 'ADMIN',
        preset: 'small',
      }),
    );
    expect(visible).toEqual([]);
  });

  it('keeps Admit Cards under Reports when only FEATURE_REPORT_BUILDER is on for admins', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildExaminationsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_REPORT_BUILDER',
        role: 'ADMIN',
        preset: 'small',
      }),
    );
    expect(visible.map((s) => s.id)).toEqual(['reports']);
    expect(visible.find((s) => s.id === 'reports')?.items.map((i) => i.id)).toEqual([
      'admit-cards',
    ]);
  });
});
