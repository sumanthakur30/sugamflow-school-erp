import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SfPageHeaderComponent } from '../../shared/ui';
import { StaffAttendanceComponent } from './staff-attendance.component';
import { AttendanceWorkspaceComponent } from './attendance-workspace.component';

/** First-class Staff Attendance route alias (also available as a tab on /admin/attendance). */
@Component({
  selector: 'sf-staff-attendance-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    SfPageHeaderComponent,
    StaffAttendanceComponent,
    AttendanceWorkspaceComponent,
  ],
  templateUrl: './staff-attendance-page.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class StaffAttendancePageComponent {
  /** Shell Module › Slot crumbs come from sf-attendance-workspace (PRE-ATT). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];
}
