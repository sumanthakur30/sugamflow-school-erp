import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { DailyLanguageService } from '../../core/daily-language.service';
import { TerminologyService } from '../../core/terminology.service';
import { ExaminationsWorkspaceComponent } from '../exam/examinations-workspace.component';
import { ReportCardInsightsComponent } from '../../shared/report-card-insights/report-card-insights.component';
import { TermPipe } from '../../shared/terminology/term.pipe';

@Component({
  selector: 'sf-teacher-report-cards',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    NgTemplateOutlet,
    ReportCardInsightsComponent,
    TermPipe,
    ExaminationsWorkspaceComponent,
  ],
  templateUrl: './teacher-report-cards.component.html',
  styleUrls: ['../../shared/admin-page.scss', './teacher-report-cards.component.scss'],
})
export class TeacherReportCardsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly language = inject(DailyLanguageService);
  readonly terminology = inject(TerminologyService);

  /** True when opened from Examinations › Report cards (not teacher portal). */
  readonly adminDesk = this.router.url.includes('/admin/exam/report-cards');

  /** Shell Module › Slot crumbs come from sf-examinations-workspace (PRE-EXAM) on admin desk only. */

  loading = true;
  busy = false;
  error = '';
  status = '';

  sections: any[] = [];
  sectionId = '';
  termKey = 'TERM1';
  publishedOnly = true;

  report: any = null;
  insights: Record<string, any> = {};
  insightLoading = new Set<string>();
  expandedInsightKey = '';
  missingPhotos = 0;

  ngOnInit(): void {
    this.api.get<any[]>('/api/academic/sections').subscribe({
      next: (items) => {
        this.sections = items ?? [];
        if (this.sections.length) {
          this.sectionId = this.sections[0].id;
        }
        this.loading = false;
        if (this.sectionId) {
          this.load();
        }
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message ?? 'Failed to load sections';
      },
    });
  }

  load(): void {
    if (!this.sectionId || !this.termKey.trim()) {
      return;
    }
    this.busy = true;
    this.error = '';
    this.status = '';
    const path =
      `/api/exam/report-cards?sectionId=${encodeURIComponent(this.sectionId)}` +
      `&termKey=${encodeURIComponent(this.termKey.trim())}` +
      `&publishedOnly=${this.publishedOnly}`;
    this.api.get<any>(path).subscribe({
      next: (data) => {
        this.report = data;
        this.insights = {};
        this.expandedInsightKey = '';
        this.busy = false;
      },
      error: (err) => {
        this.busy = false;
        this.report = null;
        this.error = err?.error?.message ?? 'Failed to load report cards';
      },
    });
  }

  subjectCell(student: any, subjectId: string): string {
    const s = (student?.subjects ?? []).find((x: any) => x.subjectId === subjectId);
    if (!s || s.marksObtained == null) {
      return '–';
    }
    return `${s.marksObtained}/${s.maxMarks ?? '?'}`;
  }

  insightKey(student: any): string {
    return String(student?.studentId || student?.admissionNo || '');
  }

  insightFor(student: any): any {
    return this.insights[this.insightKey(student)];
  }

  isInsightLoading(student: any): boolean {
    return this.insightLoading.has(this.insightKey(student));
  }

  toggleInsights(student: any): void {
    const key = this.insightKey(student);
    if (this.expandedInsightKey === key) {
      this.expandedInsightKey = '';
      return;
    }
    this.expandedInsightKey = key;
    if (this.insights[key] || this.insightLoading.has(key)) return;

    this.insightLoading.add(key);
    const studentParam = student.studentId
      ? `studentId=${encodeURIComponent(student.studentId)}`
      : `admissionNo=${encodeURIComponent(student.admissionNo)}`;
    const path =
      `/api/exam/report-cards/student/insights?sectionId=${encodeURIComponent(this.sectionId)}` +
      `&termKey=${encodeURIComponent(this.termKey.trim())}&${studentParam}` +
      `&publishedOnly=${this.publishedOnly}`;
    this.api.get<any>(path).subscribe({
      next: (insight) => {
        this.insights[key] = insight;
        this.insightLoading.delete(key);
      },
      error: (err) => {
        this.insightLoading.delete(key);
        this.expandedInsightKey = '';
        this.error = err?.error?.message ?? 'Could not generate report-card insights';
      },
    });
  }

  attendanceCell(student: any): string {
    if (student?.attendancePercent == null) return '–';
    return `${student.attendancePercent}%`;
  }

  downloadDateSheet(): void {
    if (!this.sectionId) return;
    const term = this.termKey.trim();
    const path =
      `/api/exam/date-sheets/pdf?sectionId=${encodeURIComponent(this.sectionId)}` +
      (term ? `&termKey=${encodeURIComponent(term)}` : '');
    this.busy = true;
    this.error = '';
    this.api.getBlob(path).subscribe({
      next: (blob) => {
        this.busy = false;
        this.saveBlob(blob, `date-sheet-${term || 'class'}.pdf`);
      },
      error: () => {
        this.busy = false;
        this.error = 'Could not download the date sheet';
      },
    });
  }

  downloadAdmitCards(): void {
    if (!this.sectionId) return;
    const term = this.termKey.trim();
    const query =
      `sectionId=${encodeURIComponent(this.sectionId)}` +
      (term ? `&termKey=${encodeURIComponent(term)}` : '');
    this.busy = true;
    this.error = '';
    this.missingPhotos = 0;
    this.api.get<any>(`/api/exam/admit-cards?${query}`).subscribe({
      next: (pack) => {
        this.missingPhotos = Number(pack?.missingPhotoCount || 0);
        this.fetchAdmitPdf(query, term);
      },
      error: () => this.fetchAdmitPdf(query, term),
    });
  }

  private fetchAdmitPdf(query: string, term: string): void {
    this.api.getBlob(`/api/exam/admit-cards/pdf?${query}`).subscribe({
      next: (blob) => {
        this.busy = false;
        this.saveBlob(blob, `admit-cards-${term || 'class'}.pdf`);
      },
      error: () => {
        this.busy = false;
        this.error = 'Could not download admit cards';
      },
    });
  }

  get completeCount(): number {
    return (this.report?.students || []).filter((student: any) => this.studentComplete(student)).length;
  }

  private studentComplete(student: any): boolean {
    if (student?.complete === false) {
      return false;
    }
    const subjects = student?.subjects || [];
    if (!subjects.length) {
      return student?.complete === true;
    }
    return subjects.every(
      (subject: any) => subject?.marksObtained !== null && subject?.marksObtained !== undefined,
    );
  }

  downloadClass(): void {
    if (!this.sectionId || !this.completeCount) {
      return;
    }
    const path =
      `/api/exam/report-cards/section.pdf?sectionId=${encodeURIComponent(this.sectionId)}` +
      `&termKey=${encodeURIComponent(this.termKey.trim())}` +
      `&publishedOnly=${this.publishedOnly}`;
    this.busy = true;
    this.error = '';
    this.api.getBlob(path).subscribe({
      next: (blob) => {
        this.busy = false;
        const label = String(this.report?.sectionLabel || 'class').replace(/\s+/g, '-');
        this.saveBlob(blob, `report-cards-${label}-${this.termKey.trim()}.pdf`);
      },
      error: () => {
        this.busy = false;
        this.error = 'Could not download the class report cards. Complete the missing marks first.';
      },
    });
  }

  downloadPdf(student: any): void {
    const key = student.studentId
      ? `studentId=${encodeURIComponent(student.studentId)}`
      : `admissionNo=${encodeURIComponent(student.admissionNo)}`;
    const path =
      `/api/exam/report-cards/student.pdf?sectionId=${encodeURIComponent(this.sectionId)}` +
      `&termKey=${encodeURIComponent(this.termKey.trim())}&${key}` +
      `&publishedOnly=${this.publishedOnly}`;
    const fileName = `report-card-${student.admissionNo || 'student'}-${this.termKey.trim()}.pdf`;
    this.busy = true;
    this.error = '';
    this.api.getBlob(path).subscribe({
      next: (blob) => {
        this.busy = false;
        this.saveBlob(blob, fileName);
      },
      error: () => {
        this.busy = false;
        this.error = 'Could not download report card PDF';
      },
    });
  }

  private saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
