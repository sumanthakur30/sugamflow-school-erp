import { Component, inject } from '@angular/core';
import { TerminologyService } from '../../core/terminology.service';
import { AttendanceRosterComponent } from '../../shared/attendance-roster';

@Component({
  selector: 'sf-teacher-attendance',
  standalone: true,
  imports: [AttendanceRosterComponent],
  template: `
    <sf-attendance-roster [title]="classAttendanceTitle" [subtitle]="classAttendanceSubtitle" />
  `,
})
export class TeacherAttendanceComponent {
  private readonly terminology = inject(TerminologyService);

  get classAttendanceTitle(): string {
    return `${this.terminology.term('class')} attendance`;
  }

  get classAttendanceSubtitle(): string {
    return `Mark the ${this.terminology.term('section').toLowerCase()} roster for a day (optional period). Submit when the roll is final.`;
  }
}
