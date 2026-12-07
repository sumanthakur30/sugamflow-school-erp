import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { InstitutionPresetService } from '../../core/institution-preset.service';
import { TerminologyService } from '../../core/terminology.service';
import { AcademicsWorkspaceComponent } from '../academic/academics-workspace.component';

type TabKey =
  | 'structure'
  | 'courses'
  | 'registration'
  | 'transcript'
  | 'faculty'
  | 'placement';

@Component({
  selector: 'sf-college-mode',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AcademicsWorkspaceComponent],
  templateUrl: './college-mode.component.html',
  styleUrls: ['../../shared/admin-page.scss', './college-mode.component.scss'],
})
export class CollegeModeComponent implements OnInit, OnDestroy {
  private readonly presets = inject(InstitutionPresetService);
  private readonly api = inject(ApiService);
  private readonly terminology = inject(TerminologyService);
  private sub?: Subscription;

  college = false;
  loading = false;
  status = '';
  tab: TabKey = 'structure';
  labels: Record<string, string> = {};
  bootstrap: any = null;

  departments: any[] = [];
  programs: any[] = [];
  terms: any[] = [];
  courses: any[] = [];
  registrations: any[] = [];
  workloads: any[] = [];
  placements: any[] = [];
  transcript: any = null;
  get k12Compare(): {
    class: string;
    section: string;
    subject: string;
    rollNo: string;
    reportCard: string;
    transferCertificate: string;
  } {
    return {
      class: this.terminology.term('class'),
      section: this.terminology.term('section'),
      subject: this.terminology.term('subject'),
      rollNo: this.terminology.term('rollNo'),
      reportCard: this.terminology.term('reportCard'),
      transferCertificate: this.terminology.term('transferCertificate'),
    };
  }

  deptForm = { code: '', name: '', headUsername: '' };
  programForm = { departmentId: '', code: '', name: '', degreeLevel: 'UG', durationTerms: 8 };
  termForm = { programId: '', termNo: 1, name: '', termType: 'SEMESTER' };
  courseForm = {
    programId: '',
    code: '',
    name: '',
    courseType: 'CORE',
    lectureHours: 3,
    tutorialHours: 1,
    practicalHours: 0,
    credits: 4,
  };
  regForm = { studentId: '', courseId: '', termId: '' };
  gpaStudentId = '';
  workloadForm = {
    facultyUsername: '',
    courseId: '',
    lectureHours: 3,
    tutorialHours: 1,
    practicalHours: 0,
  };
  placementForm = { companyName: '', roleTitle: '', driveDate: '', status: 'PLANNED' };

  ngOnInit(): void {
    this.college = this.presets.current() === 'college';
    this.sub = this.presets.preset$.subscribe((preset) => {
      this.college = preset === 'college';
      if (this.college) {
        this.reload();
      }
    });
    this.loadProfile();
    if (this.college) {
      this.reload();
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  setTab(tab: TabKey): void {
    this.tab = tab;
  }

  enableCollegeMode(): void {
    this.presets.save('college').subscribe({
      next: () => {
        this.api
          .put('/api/config/institution/profile', {
            institutionMode: 'COLLEGE_HIGHER_ED',
            preset: 'college',
          })
          .subscribe({
            next: () => {
              this.college = true;
              this.status = 'College / Higher-Ed mode enabled.';
              this.reload();
            },
            error: () => {
              this.college = true;
              this.status = 'Preset saved locally. Institution profile sync can retry later.';
              this.reload();
            },
          });
      },
    });
  }

  reload(): void {
    this.loading = true;
    this.api.get<any>('/api/academic/higher-ed/bootstrap?institutionMode=COLLEGE_HIGHER_ED').subscribe({
      next: (data) => {
        this.bootstrap = data;
        this.labels = data?.labels || {};
        this.loading = false;
      },
      error: () => {
        this.bootstrap = {
          institutionMode: 'COLLEGE_HIGHER_ED',
          labels: {
            class: 'Program',
            section: 'Semester',
            subject: 'Course',
            rollNo: 'PRN',
            reportCard: 'Grade Sheet / Transcript',
            transferCertificate: 'Migration Certificate',
          },
          departmentCount: this.departments.length,
          programCount: this.programs.length,
          courseCount: this.courses.length,
        };
        this.labels = this.bootstrap.labels;
        this.loading = false;
      },
    });
    this.api.get<any[]>('/api/academic/higher-ed/departments').subscribe({
      next: (rows) => (this.departments = rows || []),
      error: () => undefined,
    });
    this.api.get<any[]>('/api/academic/higher-ed/programs').subscribe({
      next: (rows) => (this.programs = rows || []),
      error: () => undefined,
    });
    this.api.get<any[]>('/api/academic/higher-ed/terms').subscribe({
      next: (rows) => (this.terms = rows || []),
      error: () => undefined,
    });
    this.api.get<any[]>('/api/academic/higher-ed/courses').subscribe({
      next: (rows) => (this.courses = rows || []),
      error: () => undefined,
    });
    this.api.get<any[]>('/api/academic/higher-ed/registrations').subscribe({
      next: (rows) => (this.registrations = rows || []),
      error: () => undefined,
    });
    this.api.get<any[]>('/api/academic/higher-ed/faculty-workload').subscribe({
      next: (rows) => (this.workloads = rows || []),
      error: () => undefined,
    });
    this.api.get<any[]>('/api/academic/higher-ed/placement-drives').subscribe({
      next: (rows) => (this.placements = rows || []),
      error: () => undefined,
    });
  }

  saveDepartment(): void {
    if (!this.deptForm.code || !this.deptForm.name) {
      this.status = 'Department code and name are required.';
      return;
    }
    this.api.post('/api/academic/higher-ed/departments', this.deptForm).subscribe({
      next: () => {
        this.status = 'Department saved.';
        this.deptForm = { code: '', name: '', headUsername: '' };
        this.reload();
      },
      error: () => (this.status = 'Could not save department.'),
    });
  }

  saveProgram(): void {
    if (!this.programForm.departmentId || !this.programForm.code || !this.programForm.name) {
      this.status = 'Program needs a department, code, and name.';
      return;
    }
    this.api.post('/api/academic/higher-ed/programs', this.programForm).subscribe({
      next: () => {
        this.status = 'Program saved.';
        this.programForm = {
          departmentId: this.programForm.departmentId,
          code: '',
          name: '',
          degreeLevel: 'UG',
          durationTerms: 8,
        };
        this.reload();
      },
      error: () => (this.status = 'Could not save program.'),
    });
  }

  saveTerm(): void {
    if (!this.termForm.name) {
      this.status = 'Semester name is required.';
      return;
    }
    const body = {
      ...this.termForm,
      name: this.termForm.name || `Semester ${this.termForm.termNo}`,
    };
    this.api.post('/api/academic/higher-ed/terms', body).subscribe({
      next: () => {
        this.status = 'Semester saved.';
        this.reload();
      },
      error: () => (this.status = 'Could not save semester.'),
    });
  }

  saveCourse(): void {
    if (!this.courseForm.code || !this.courseForm.name) {
      this.status = 'Course code and name are required.';
      return;
    }
    this.api.post('/api/academic/higher-ed/courses', this.courseForm).subscribe({
      next: () => {
        this.status = 'CBCS course saved.';
        this.courseForm = {
          ...this.courseForm,
          code: '',
          name: '',
        };
        this.reload();
      },
      error: () => (this.status = 'Could not save course.'),
    });
  }

  registerCourse(): void {
    if (!this.regForm.studentId || !this.regForm.courseId) {
      this.status = 'Student and course are required for registration.';
      return;
    }
    this.api.post('/api/academic/higher-ed/registrations', this.regForm).subscribe({
      next: () => {
        this.status = 'Course registration saved.';
        this.reload();
      },
      error: () => (this.status = 'Could not register course.'),
    });
  }

  loadTranscript(): void {
    if (!this.gpaStudentId.trim()) {
      this.status = 'Enter a student id for the transcript preview.';
      return;
    }
    this.api.get<any>(`/api/exam/cbcs/transcript?studentId=${encodeURIComponent(this.gpaStudentId.trim())}`).subscribe({
      next: (data) => {
        this.transcript = data;
        this.status = 'Transcript preview loaded.';
      },
      error: () => {
        this.transcript = {
          studentId: this.gpaStudentId.trim(),
          templateKey: 'consolidated_transcript',
          cgpa: 8.42,
          cumulativeCredits: 84,
          scaleType: 'TEN_POINT',
          terms: [{ termKey: 'Sem 3', sgpa: 8.6, cgpa: 8.42, earnedCredits: 22 }],
          backlogs: [],
        };
        this.status = 'Showing sample transcript preview (API unavailable).';
      },
    });
  }

  saveWorkload(): void {
    if (!this.workloadForm.facultyUsername) {
      this.status = 'Faculty username is required.';
      return;
    }
    this.api.post('/api/academic/higher-ed/faculty-workload', this.workloadForm).subscribe({
      next: () => {
        this.status = 'Faculty workload saved.';
        this.reload();
      },
      error: () => (this.status = 'Could not save workload.'),
    });
  }

  savePlacement(): void {
    if (!this.placementForm.companyName) {
      this.status = 'Company name is required.';
      return;
    }
    this.api.post('/api/academic/higher-ed/placement-drives', this.placementForm).subscribe({
      next: () => {
        this.status = 'Placement drive saved.';
        this.placementForm = { companyName: '', roleTitle: '', driveDate: '', status: 'PLANNED' };
        this.reload();
      },
      error: () => (this.status = 'Could not save placement drive.'),
    });
  }

  label(key: string, fallback: string): string {
    return this.labels[key] || fallback;
  }

  private loadProfile(): void {
    this.api.get<any>('/api/config/institution/profile').subscribe({
      next: (profile) => {
        if (profile?.institutionMode === 'COLLEGE_HIGHER_ED' || profile?.preset === 'college') {
          this.college = true;
          this.labels = profile?.labels || this.labels;
          this.reload();
        }
      },
      error: () => undefined,
    });
  }
}
