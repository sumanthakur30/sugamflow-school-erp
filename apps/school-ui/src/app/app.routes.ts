import { Routes } from '@angular/router';
import { ShellComponent } from './layout/shell.component';
import { authGuard } from './core/auth.guard';
import { featureGuard } from './core/feature.guard';
import { UnknownRouteComponent } from './core/unknown-route.component';
import { unknownRouteGuard } from './core/unknown-route.guard';
import { LEGACY_REDIRECTS, financeWorkspaceRedirect } from './core/legacy-redirects';
import { LoginComponent } from './features/login/login.component';
import { settingsDirtyGuard } from './features/settings-centre/settings-dirty.guard';
import {
  CAMPUS_ADMIN_ROLES,
  CONFIG_ADMIN_ROLES,
  PLATFORM_ADMIN_ROLES,
  SETTINGS_VIEW_ROLES,
  STAFF_DASHBOARD_ROLES,
} from './core/route-roles';

/** Guard-only finance aliases; the redirect runs before this shell is shown. */
const financeAlias = (tab: string) => ({
  canActivate: [featureGuard, financeWorkspaceRedirect(tab)],
  data: { feature: 'FEATURE_FEE' },
  component: UnknownRouteComponent,
});

function portalPage(path: string, title: string, mode: string, feature?: string) {
  return {
    path,
    canActivate: feature ? [featureGuard] : [],
    data: { title, mode, ...(feature ? { feature } : {}) },
    loadComponent: () =>
      import('./features/portals/portal-extra.component').then((m) => m.PortalExtraComponent),
  };
}

export const routes: Routes = [
  {
    path: 'login',
    // Eager: logout → /login must never hang on a lazy chunk after deploy.
    component: LoginComponent,
  },
  {
    path: 'modules-unavailable',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/entitlements/modules-unavailable.component').then(
        (m) => m.ModulesUnavailableComponent,
      ),
  },
  {
    path: 'onboarding/set-password',
    loadComponent: () =>
      import('./features/onboarding/set-password.component').then((m) => m.SetPasswordComponent),
  },
  {
    path: 'verify/document/:token',
    loadComponent: () =>
      import('./features/verify/document-verify.component').then((m) => m.DocumentVerifyComponent),
  },
  {
    path: 'public/forms/:slug',
    loadComponent: () =>
      import('./features/public-forms/public-form.component').then((m) => m.PublicFormComponent),
  },
  {
    path: 'parent',
    canActivate: [authGuard, featureGuard],
    loadComponent: () =>
      import('./features/portals/portal-shell.component').then((m) => m.PortalShellComponent),
    data: {
      portalKey: 'parent',
      feature: 'FEATURE_PARENT_APP',
      roles: ['PARENT', 'GUARDIAN', 'STUDENT', ...CAMPUS_ADMIN_ROLES],
    },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/portals/portal-home.component').then((m) => m.PortalHomeComponent),
      },
      {
        path: 'attendance',
        loadComponent: () =>
          import('./features/portals/portal-section.component').then(
            (m) => m.PortalSectionComponent,
          ),
        data: { sectionKey: 'attendance' },
      },
      {
        path: 'fees',
        loadComponent: () =>
          import('./features/portals/portal-section.component').then(
            (m) => m.PortalSectionComponent,
          ),
        data: { sectionKey: 'fees' },
      },
      {
        path: 'exams',
        loadComponent: () =>
          import('./features/portals/portal-section.component').then(
            (m) => m.PortalSectionComponent,
          ),
        data: { sectionKey: 'exams' },
      },
      {
        path: 'report-cards',
        loadComponent: () =>
          import('./features/portals/parent-report-cards.component').then(
            (m) => m.ParentReportCardsComponent,
          ),
      },
      {
        path: 'homework',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_LMS' },
        loadComponent: () =>
          import('./features/portals/parent-homework.component').then(
            (m) => m.ParentHomeworkComponent,
          ),
      },
      portalPage('study', 'Study', 'study', 'FEATURE_LMS'),
      portalPage('quiz', 'Quiz', 'quiz', 'FEATURE_LMS'),
      portalPage('calendar', 'Calendar', 'calendar', 'FEATURE_LMS'),
      portalPage('gallery', 'Gallery', 'gallery', 'FEATURE_LMS'),
      portalPage('timetable', 'Timetable', 'timetable'),
      portalPage('notices', 'Notices', 'notices'),
      portalPage('documents', 'Documents', 'documents', 'FEATURE_EXAM'),
      portalPage('leave', 'Leave', 'leave', 'FEATURE_STUDENT_MASTER'),
      portalPage('siblings', 'Siblings', 'siblings', 'FEATURE_STUDENT_MASTER'),
    ],
  },
  {
    path: 'student',
    canActivate: [authGuard, featureGuard],
    loadComponent: () =>
      import('./features/portals/portal-shell.component').then((m) => m.PortalShellComponent),
    data: {
      portalKey: 'student',
      feature: 'FEATURE_PARENT_APP',
      roles: ['STUDENT', ...CAMPUS_ADMIN_ROLES],
    },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/portals/portal-home.component').then((m) => m.PortalHomeComponent),
      },
      {
        path: 'attendance',
        loadComponent: () =>
          import('./features/portals/portal-section.component').then(
            (m) => m.PortalSectionComponent,
          ),
        data: { sectionKey: 'attendance' },
      },
      {
        path: 'exams',
        loadComponent: () =>
          import('./features/portals/portal-section.component').then(
            (m) => m.PortalSectionComponent,
          ),
        data: { sectionKey: 'exams' },
      },
      {
        path: 'report-cards',
        loadComponent: () =>
          import('./features/portals/parent-report-cards.component').then(
            (m) => m.ParentReportCardsComponent,
          ),
      },
      {
        path: 'homework',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_LMS' },
        loadComponent: () =>
          import('./features/portals/parent-homework.component').then(
            (m) => m.ParentHomeworkComponent,
          ),
      },
      portalPage('study', 'Study', 'study', 'FEATURE_LMS'),
      portalPage('quiz', 'Quiz', 'quiz', 'FEATURE_LMS'),
      portalPage('calendar', 'Calendar', 'calendar', 'FEATURE_LMS'),
      portalPage('gallery', 'Gallery', 'gallery', 'FEATURE_LMS'),
      portalPage('timetable', 'Timetable', 'timetable'),
      portalPage('notices', 'Notices', 'notices'),
    ],
  },
  {
    path: 'teacher',
    canActivate: [authGuard, featureGuard],
    loadComponent: () =>
      import('./features/portals/portal-shell.component').then((m) => m.PortalShellComponent),
    data: {
      portalKey: 'teacher',
      feature: 'FEATURE_TEACHER_APP',
      roles: ['TEACHER', ...CAMPUS_ADMIN_ROLES],
    },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/portals/portal-home.component').then((m) => m.PortalHomeComponent),
      },
      {
        path: 'students',
        loadComponent: () =>
          import('./features/portals/portal-section.component').then(
            (m) => m.PortalSectionComponent,
          ),
        data: { sectionKey: 'students' },
      },
      {
        path: 'attendance',
        loadComponent: () =>
          import('./features/portals/teacher-attendance.component').then(
            (m) => m.TeacherAttendanceComponent,
          ),
      },
      {
        path: 'gradebook',
        loadComponent: () =>
          import('./features/portals/teacher-gradebook.component').then(
            (m) => m.TeacherGradebookComponent,
          ),
      },
      {
        path: 'report-cards',
        loadComponent: () =>
          import('./features/portals/teacher-report-cards.component').then(
            (m) => m.TeacherReportCardsComponent,
          ),
      },
      {
        path: 'homework',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_LMS' },
        loadComponent: () =>
          import('./features/portals/teacher-homework.component').then(
            (m) => m.TeacherHomeworkComponent,
          ),
      },
      portalPage('study', 'Study material', 'study', 'FEATURE_LMS'),
      portalPage('quiz', 'Quiz', 'quiz', 'FEATURE_LMS'),
      portalPage('lessons', 'Lesson plans', 'lessons', 'FEATURE_LMS'),
      portalPage('calendar', 'Calendar', 'calendar', 'FEATURE_LMS'),
      portalPage('gallery', 'Gallery', 'gallery', 'FEATURE_LMS'),
      portalPage('timetable', 'Timetable', 'timetable'),
      portalPage('notices', 'Notices', 'notices'),
    ],
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'admin/dashboard' },
      {
        path: 'admin/dashboard',
        canActivate: [featureGuard],
        data: { roles: STAFF_DASHBOARD_ROLES },
        loadComponent: () =>
          import('./features/dashboard/role-dashboard.component').then(
            (m) => m.RoleDashboardComponent,
          ),
      },
      {
        path: 'admin/approvals',
        canActivate: [featureGuard],
        data: { roles: STAFF_DASHBOARD_ROLES },
        loadComponent: () =>
          import('./features/approvals/approval-inbox.component').then(
            (m) => m.ApprovalInboxComponent,
          ),
      },
      {
        path: 'admin/leads',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ADMISSION' },
        loadComponent: () =>
          import('./features/leads/leads.component').then((m) => m.LeadsComponent),
      },
      {
        path: 'admin/admission/form-settings',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ADMISSION', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/admission/admission-form-settings.component').then(
            (m) => m.AdmissionFormSettingsComponent,
          ),
      },
      {
        path: 'admin/admission/merit-seats',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ADMISSION' },
        loadComponent: () =>
          import('./features/admission/merit-seat.component').then((m) => m.MeritSeatComponent),
      },
      {
        path: 'admin/admission',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ADMISSION' },
        loadComponent: () =>
          import('./features/admission/admission.component').then((m) => m.AdmissionComponent),
      },
      {
        path: 'admin/privacy',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: {
          feature: 'FEATURE_STUDENT_MASTER',
          roles: ['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN', 'PRINCIPAL', 'OWNER'],
        },
        loadComponent: () =>
          import('./features/privacy/school-privacy.component').then((m) => m.SchoolPrivacyComponent),
      },
      { path: 'admin/fee', ...financeAlias('collection') },
      /** FF-6 / D7 — legacy plural bookmark; was silently falling through to dashboard. */
      { path: 'admin/fees', ...financeAlias('collection') },
      { path: 'admin/fee-desk', ...financeAlias('dues') },
      {
        path: 'admin/leave',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER', kind: 'LEAVE', title: 'Leave' },
        loadComponent: () =>
          import('./features/desk/campus-desk.component').then((m) => m.CampusDeskComponent),
      },
      {
        path: 'admin/gate-pass',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER', kind: 'GATE_PASS', title: 'Gate pass' },
        loadComponent: () =>
          import('./features/gate-pass/gate-pass.component').then((m) => m.GatePassComponent),
      },
      { path: 'admin/finance', ...financeAlias('payments') },
      {
        path: 'admin/finance-workspace',
        canDeactivate: [settingsDirtyGuard],
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_FEE' },
        loadComponent: () =>
          import('./features/finance-workspace/finance-workspace.component').then(
            (m) => m.FinanceWorkspaceComponent,
          ),
      },
      { path: 'admin/income-expense', ...financeAlias('income-expense') },
      {
        path: 'admin/attendance',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ATTENDANCE' },
        loadComponent: () =>
          import('./features/attendance/attendance.component').then((m) => m.AttendanceComponent),
      },
      {
        path: 'admin/attendance/pending',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ATTENDANCE' },
        loadComponent: () =>
          import('./features/attendance/pending-attendance.component').then(
            (m) => m.PendingAttendanceComponent,
          ),
      },
      {
        path: 'admin/attendance/settings',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_ATTENDANCE', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/attendance/attendance-settings.component').then(
            (m) => m.AttendanceSettingsComponent,
          ),
      },
      {
        path: 'admin/attendance/percentage',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ATTENDANCE' },
        loadComponent: () =>
          import('./features/attendance/attendance-percentage-report.component').then(
            (m) => m.AttendancePercentageReportComponent,
          ),
      },
      {
        path: 'admin/attendance/register',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ATTENDANCE' },
        loadComponent: () =>
          import('./features/attendance/attendance-register-report.component').then(
            (m) => m.AttendanceRegisterReportComponent,
          ),
      },
      {
        path: 'admin/attendance/staff',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ATTENDANCE' },
        loadComponent: () =>
          import('./features/attendance/staff-attendance-page.component').then(
            (m) => m.StaffAttendancePageComponent,
          ),
      },
      {
        path: 'admin/devices',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ATTENDANCE', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/device-adapters/device-adapters.component').then(
            (m) => m.DeviceAdaptersComponent,
          ),
      },
      {
        path: 'admin/biometric',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ATTENDANCE', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/biometric/biometric.component').then((m) => m.BiometricComponent),
      },
      {
        path: 'admin/offline',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_OFFLINE_MODE', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/offline/offline.component').then((m) => m.OfflineComponent),
      },
      {
        path: 'admin/exam/report-cards',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_EXAM' },
        loadComponent: () =>
          import('./features/portals/teacher-report-cards.component').then(
            (m) => m.TeacherReportCardsComponent,
          ),
      },
      {
        path: 'admin/exam',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_EXAM' },
        loadComponent: () =>
          import('./features/exam/exam.component').then((m) => m.ExamComponent),
      },
      {
        path: 'admin/lms',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_LMS' },
        loadComponent: () => import('./features/lms/lms.component').then((m) => m.LmsComponent),
      },
      {
        path: 'admin/classroom',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_LMS' },
        loadComponent: () =>
          import('./features/classroom/classroom.component').then((m) => m.ClassroomComponent),
      },
      {
        path: 'admin/online-classes',
        canActivate: [featureGuard],
        data: { roles: [...CAMPUS_ADMIN_ROLES, 'TEACHER', 'STAFF'] },
        loadComponent: () =>
          import('./features/online-classes/online-classes.component').then(
            (m) => m.OnlineClassesComponent,
          ),
      },
      {
        path: 'admin/app-users',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/classroom/app-users.component').then((m) => m.AppUsersComponent),
      },
      {
        path: 'admin/library',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_LIBRARY' },
        loadComponent: () =>
          import('./features/library/library.component').then((m) => m.LibraryComponent),
      },
      {
        path: 'admin/hostel',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_HOSTEL' },
        loadComponent: () =>
          import('./features/hostel/hostel.component').then((m) => m.HostelComponent),
      },
      {
        path: 'admin/transport',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_TRANSPORT' },
        loadComponent: () =>
          import('./features/transport/transport.component').then((m) => m.TransportComponent),
      },
      {
        path: 'admin/inventory',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_INVENTORY' },
        loadComponent: () =>
          import('./features/inventory/inventory.component').then((m) => m.InventoryComponent),
      },
      {
        path: 'admin/addons',
        loadComponent: () =>
          import('./features/addons/addons.component').then((m) => m.AddonsComponent),
      },
      {
        path: 'admin/payroll',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_PAYROLL' },
        loadComponent: () =>
          import('./features/payroll/payroll.component').then((m) => m.PayrollComponent),
      },
      {
        path: 'admin/student-directory',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/directory/student-directory.component').then(
            (m) => m.StudentDirectoryComponent,
          ),
      },
      {
        path: 'admin/parents',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/parents/parents.component').then((m) => m.ParentsComponent),
      },
      {
        path: 'admin/udise-export',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/directory/udise-export.component').then((m) => m.UdiseExportComponent),
      },
      {
        path: 'admin/reports/class-gender',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/directory/class-gender-report.component').then(
            (m) => m.ClassGenderReportComponent,
          ),
      },
      {
        path: 'admin/students/wellness',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/students/wellness.component').then((m) => m.WellnessComponent),
      },
      {
        path: 'admin/students/:id/360',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/students/student-360.component').then((m) => m.Student360Component),
      },
      {
        path: 'admin/students',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER' },
        loadComponent: () =>
          import('./features/students/students.component').then((m) => m.StudentsComponent),
      },
      {
        path: 'admin/import',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STUDENT_MASTER', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/import/import-workbench.component').then(
            (m) => m.ImportWorkbenchComponent,
          ),
      },
      {
        path: 'admin/comms',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_COMMS_HUB', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/comms/comms-hub.component').then((m) => m.CommsHubComponent),
      },
      {
        path: 'admin/whatsapp',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_COMMS_HUB', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/comms/whatsapp-console.component').then(
            (m) => m.WhatsAppConsoleComponent,
          ),
      },
      {
        path: 'admin/staff-directory/add',
        canActivate: [featureGuard],
        data: {
          feature: 'FEATURE_STAFF_MASTER',
          roles: CAMPUS_ADMIN_ROLES,
          permissions: ['MANAGE_STAFF'],
        },
        loadComponent: () =>
          import('./features/directory/staff-directory.component').then(
            (m) => m.StaffDirectoryComponent,
          ),
      },
      {
        path: 'admin/staff-directory/invite',
        canActivate: [featureGuard],
        data: {
          feature: 'FEATURE_STAFF_MASTER',
          roles: CAMPUS_ADMIN_ROLES,
          permissions: ['MANAGE_STAFF'],
        },
        loadComponent: () =>
          import('./features/directory/staff-directory.component').then(
            (m) => m.StaffDirectoryComponent,
          ),
      },
      {
        path: 'admin/staff-access',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: {
          feature: 'FEATURE_STAFF_MASTER',
          roles: CAMPUS_ADMIN_ROLES,
          permissions: ['MANAGE_STAFF'],
        },
        loadComponent: () =>
          import('./features/directory/staff-access.component').then(
            (m) => m.StaffAccessComponent,
          ),
      },
      {
        path: 'admin/staff-directory',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_STAFF_MASTER' },
        loadComponent: () =>
          import('./features/directory/staff-directory.component').then(
            (m) => m.StaffDirectoryComponent,
          ),
      },
      {
        path: 'admin/lifecycle',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ACADEMIC_LIFECYCLE' },
        loadComponent: () =>
          import('./features/lifecycle/lifecycle.component').then((m) => m.LifecycleComponent),
      },
      {
        path: 'admin/lifecycle/promote',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_ACADEMIC_LIFECYCLE' },
        loadComponent: () =>
          import('./features/lifecycle/lifecycle.component').then((m) => m.LifecycleComponent),
      },
      {
        path: 'admin/academic',
        canActivate: [featureGuard],
        data: {
          roles: CONFIG_ADMIN_ROLES,
          permissions: ['MANAGE_ACADEMIC_STRUCTURE'],
          access: 'any',
        },
        loadComponent: () =>
          import('./features/academic/academic.component').then((m) => m.AcademicComponent),
      },
      {
        path: 'admin/timetable',
        canActivate: [featureGuard],
        data: { roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/timetable/timetable.component').then((m) => m.TimetableComponent),
      },
      {
        path: 'admin/school-calendar',
        canActivate: [featureGuard],
        data: { roles: [...CAMPUS_ADMIN_ROLES, 'TEACHER', 'STAFF'] },
        loadComponent: () =>
          import('./features/school-calendar/school-calendar.component').then(
            (m) => m.SchoolCalendarComponent,
          ),
      },
      {
        path: 'admin/ops',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_OPS_DEPTH' },
        loadComponent: () => import('./features/ops/ops.component').then((m) => m.OpsComponent),
      },
      {
        path: 'admin/branches',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_MULTI_BRANCH', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/branches/branches.component').then((m) => m.BranchesComponent),
      },
      {
        path: 'admin/design-studio',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_WHITE_LABEL', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/design-studio/design-studio.component').then(
            (m) => m.DesignStudioComponent,
          ),
      },
      {
        path: 'admin/website-cms',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_WEBSITE_CMS', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/website-cms/website-cms.component').then((m) => m.WebsiteCmsComponent),
      },
      {
        path: 'admin/subscription',
        canActivate: [featureGuard],
        data: { roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/subscription/subscription.component').then(
            (m) => m.SubscriptionComponent,
          ),
      },
      {
        path: 'admin/ask',
        canActivate: [featureGuard],
        data: { roles: [...PLATFORM_ADMIN_ROLES, 'PRINCIPAL', 'ACCOUNTANT'] },
        loadComponent: () =>
          import('./features/ask/ask-school.component').then((m) => m.AskSchoolComponent),
      },
      {
        path: 'admin/college',
        canActivate: [featureGuard],
        data: { roles: [...PLATFORM_ADMIN_ROLES, 'PRINCIPAL'] },
        loadComponent: () =>
          import('./features/college/college-mode.component').then((m) => m.CollegeModeComponent),
      },
      { path: 'admin/settings/fees', ...financeAlias('structure') },
      {
        path: 'admin/settings/setup',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { roles: [...PLATFORM_ADMIN_ROLES, 'PRINCIPAL'] },
        loadComponent: () =>
          import('./features/settings-hub/school-setup.component').then(
            (m) => m.SchoolSetupComponent,
          ),
      },
      {
        path: 'admin/settings/school-profile',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { roles: [...PLATFORM_ADMIN_ROLES, 'PRINCIPAL'] },
        loadComponent: () =>
          import('./features/settings-hub/school-profile.component').then(
            (m) => m.SchoolProfileComponent,
          ),
      },
      {
        path: 'admin/settings/areas/:area',
        canActivate: [featureGuard],
        data: { roles: SETTINGS_VIEW_ROLES },
        loadComponent: () =>
          import('./features/settings-centre/settings-area.component').then(
            (m) => m.SettingsAreaComponent,
          ),
      },
      {
        path: 'admin/settings/:category',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { roles: SETTINGS_VIEW_ROLES },
        loadComponent: () =>
          import('./features/settings-centre/settings-category-host.component').then(
            (m) => m.SettingsCategoryHostComponent,
          ),
      },
      {
        path: 'admin/settings',
        canActivate: [featureGuard],
        data: { roles: SETTINGS_VIEW_ROLES },
        loadComponent: () =>
          import('./features/settings-centre/settings-home.component').then(
            (m) => m.SettingsHomeComponent,
          ),
      },
      {
        path: 'admin/modules',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_ADMIN_CONFIG', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/module-settings/module-settings.component').then(
            (m) => m.ModuleSettingsComponent,
          ),
      },
      {
        path: 'admin/forms',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_FORM_BUILDER', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/form-builder/form-builder.component').then(
            (m) => m.FormBuilderComponent,
          ),
      },
      {
        path: 'admin/forms/custom-fields',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_FORM_BUILDER', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/custom-fields/custom-field-builder.component').then(
            (m) => m.CustomFieldBuilderComponent,
          ),
      },
      {
        path: 'admin/workflows',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_WORKFLOW_BUILDER', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/workflow-builder/workflow-builder.component').then(
            (m) => m.WorkflowBuilderComponent,
          ),
      },
      {
        path: 'admin/rules',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_RULE_ENGINE', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/rule-engine/rule-engine.component').then((m) => m.RuleEngineComponent),
      },
      {
        path: 'admin/reports-hub',
        loadComponent: () =>
          import('./features/reports-hub/reports-hub.component').then(
            (m) => m.ReportsHubComponent,
          ),
      },
      {
        path: 'admin/reports',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_REPORT_BUILDER', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/report-builder/report-builder.component').then(
            (m) => m.ReportBuilderComponent,
          ),
      },
      {
        path: 'admin/certificates/dashboard',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_REPORT_BUILDER', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/certificates/certificates-dashboard.component').then(
            (m) => m.CertificatesDashboardComponent,
          ),
      },
      {
        path: 'admin/certificates',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_REPORT_BUILDER', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/certificates/all-certificates.component').then(
            (m) => m.AllCertificatesComponent,
          ),
      },
      {
        path: 'admin/certificate-types',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_REPORT_BUILDER', roles: CAMPUS_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/certificates/certificate-types.component').then(
            (m) => m.CertificateTypesComponent,
          ),
      },
      {
        path: 'admin/id-cards',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_REPORT_BUILDER', roles: CONFIG_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/id-cards/id-cards.component').then((m) => m.IdCardsComponent),
      },
      {
        path: 'admin/notifications',
        canDeactivate: [settingsDirtyGuard],
        loadComponent: () =>
          import('./features/notifications/notifications.component').then(
            (m) => m.NotificationsComponent,
          ),
      },
      {
        path: 'admin/menus',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_ADMIN_CONFIG', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/menu-builder/menu-builder.component').then(
            (m) => m.MenuBuilderComponent,
          ),
      },
      {
        path: 'admin/localization',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/localization/localization.component').then(
            (m) => m.LocalizationComponent,
          ),
      },
      {
        path: 'admin/ai',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_AI', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/ai-config/ai-config.component').then((m) => m.AiConfigComponent),
      },
      {
        path: 'admin/audit',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_AUDIT_LOGS', roles: PLATFORM_ADMIN_ROLES },
        loadComponent: () =>
          import('./features/audit/audit.component').then((m) => m.AuditComponent),
      },
      {
        path: 'admin/compliance',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-dashboard.component').then(
            (m) => m.ComplianceDashboardComponent,
          ),
      },
      {
        path: 'admin/compliance/readiness',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-readiness.component').then(
            (m) => m.ComplianceReadinessComponent,
          ),
      },
      {
        path: 'admin/compliance/infrastructure',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-infrastructure.component').then(
            (m) => m.ComplianceInfrastructureComponent,
          ),
      },
      {
        path: 'admin/compliance/documents',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-documents.component').then(
            (m) => m.ComplianceDocumentsComponent,
          ),
      },
      {
        path: 'admin/compliance/campaigns',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-campaigns.component').then(
            (m) => m.ComplianceCampaignsComponent,
          ),
      },
      {
        path: 'admin/compliance/import',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-import.component').then(
            (m) => m.ComplianceImportComponent,
          ),
      },
      {
        path: 'admin/compliance/disclosure',
        canActivate: [featureGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-disclosure.component').then(
            (m) => m.ComplianceDisclosureComponent,
          ),
      },
      {
        path: 'admin/compliance/profile',
        canActivate: [featureGuard],
        canDeactivate: [settingsDirtyGuard],
        data: { feature: 'FEATURE_CBSE_COMPLIANCE' },
        loadComponent: () =>
          import('./features/compliance/compliance-profile.component').then(
            (m) => m.ComplianceProfileComponent,
          ),
      },
      {
        path: 'admin/compliance/platform-templates',
        canActivate: [featureGuard],
        data: {
          feature: 'FEATURE_CBSE_COMPLIANCE',
          roles: PLATFORM_ADMIN_ROLES,
        },
        loadComponent: () =>
          import('./features/compliance/compliance-platform-templates.component').then(
            (m) => m.CompliancePlatformTemplatesComponent,
          ),
      },
      {
        path: 'admin/support/new',
        canActivate: [featureGuard],
        data: { roles: STAFF_DASHBOARD_ROLES },
        loadComponent: () =>
          import('./features/support/support-ticket-form.component').then(
            (m) => m.SupportTicketFormComponent,
          ),
      },
      {
        path: 'admin/support/tickets',
        canActivate: [featureGuard],
        data: { roles: STAFF_DASHBOARD_ROLES },
        loadComponent: () =>
          import('./features/support/support-ticket-list.component').then(
            (m) => m.SupportTicketListComponent,
          ),
      },
      {
        path: 'admin/support/tickets/:id',
        canActivate: [featureGuard],
        data: { roles: STAFF_DASHBOARD_ROLES },
        loadComponent: () =>
          import('./features/support/support-ticket-detail.component').then(
            (m) => m.SupportTicketDetailComponent,
          ),
      },
    ],
  },
  ...LEGACY_REDIRECTS,
  {
    path: '**',
    canActivate: [unknownRouteGuard],
    component: UnknownRouteComponent,
  },
];
