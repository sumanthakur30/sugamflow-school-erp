import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SfPageHeaderComponent } from '../../shared/ui';
import { StaffAttendanceComponent } from './staff-attendance.component';

/** First-class Staff Attendance route alias (also available as a tab on /admin/attendance). */
@Component({
  selector: 'sf-staff-attendance-page',
  standalone: true,
  imports: [CommonModule, RouterLink, SfPageHeaderComponent, StaffAttendanceComponent],
  templateUrl: './staff-attendance-page.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class StaffAttendancePageComponent {
  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Attendance', link: '/admin/attendance' },
    { label: 'Staff attendance' },
  ];
}
