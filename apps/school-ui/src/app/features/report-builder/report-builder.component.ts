import { Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, catchError, firstValueFrom, forkJoin, of, timeout } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { TenantContextService } from '../../core/tenant-context.service';
import { ModuleBootstrapService } from '../../core/module-bootstrap.service';
import { TerminologyService } from '../../core/terminology.service';
import { TermPipe } from '../../shared/terminology/term.pipe';
import { PdfPreviewService } from '../../shared/ui/pdf-preview.service';
import { fetchIdCardPreviewLines } from '../id-cards/id-card-preview.api';
import { SettingsContextBarComponent } from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { DialogService } from '../../shared/ui/dialog.service';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { screenScopeHint } from '../settings-centre/settings-screen';

export interface ReportElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  bind?: string;
  fontSize?: number;
  align?: string;
  bold?: boolean;
  objectFit?: 'cover' | 'contain' | string;
  fallbackSrc?: string;
  borderWidth?: number;
  borderColor?: string;
  borderRadius?: number;
  fillColor?: string;
  color?: string;
  quietZone?: number;
  /** Linear barcode symbology (IC-3); renderer currently draws CODE_128. */
  format?: string;
  z?: number;
  /** Repeating table / marksheet grid */
  rowsBind?: string;
  columns?: Array<{ key: string; label: string; width?: number }>;
  header?: boolean;
}

const SAMPLE_PHOTO_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAABACAYAAABcIPRGAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAFQSURBVGhD7dQxDsIwDEZhDssRuAVHZGXmCqAMldBrVduJG6eNh29Bavy/hdvr/fme2Y0/nE0GRMuAaBkQLQPo/niK+E0LtwCO1OAbNVwCOMyCb1k1B3BQDb5p0RTAIS34tlZ1AAd44A2NOQN42BNvSTLAG29J5gvgQW+8JzEHFDzqibckGeCNtyRzBhQ87IE3NOYNKDigBd/WagooOKQG37RoDig4yIJvWbkEFBymwTdquAUsOHILv2nhHtBbBkTLgGgZEM0lgP/zFnzLqjqAQzzwhoY5gEePwJt71AE80gM3bFEF8OGeuIXEAD4YgZvUAXwoEreJAXxgBNx43QB+OBJuzYDeuHUVwA9Gw72rgNEjuDUDeuPWzYBRI7jx2gGjRXCbKmCUCG4yBURHcAupAgo+3AM3bFEHLHjkCLy5xxyw4FEPvKFRHfCPQyz4ltUP8fzWUNoQNcsAAAAASUVORK5CYII=';

export interface ReportTemplate {
  templateKey: string;
  name?: string;
  organizationId?: string;
  layout?: { width: number; height: number; units?: string; paper?: string };
  elements: ReportElement[];
  charts?: unknown[];
  filters?: unknown[];
  calculatedFields?: unknown[];
  schedule?: unknown;
}

export interface IdCardField {
  key: string;
  label: string;
  type: string;
  showOnIdCard: boolean;
  showInReports?: boolean;
  /** IC-CFG-2 / D4 — integer print order when set. */
  idCardOrder?: number | null;
}

export interface FieldToken {
  path: string;
  label: string;
  group: string;
  kind?: string;
  sample?: string;
  source?: 'catalog' | 'form';
}

export interface IdCardLine {
  key: string;
  label: string;
  value: string;
}

export interface IdCardStudent {
  name: string;
  grade: string;
  section: string;
  admissionNo: string;
  dob: string;
  bloodGroup: string;
  mobileNo: string;
  emergencyNo: string;
  apaarId: string;
  pen: string;
}

interface PersonHit {
  id: string;
  fullName?: string;
  admissionNo?: string;
  classSection?: string;
  fatherName?: string;
  parentName?: string;
  penNumber?: string;
  photoUrl?: string;
  employeeNo?: string;
  designation?: string;
  department?: string;
}

interface ClassOption {
  id: string;
  name: string;
  matchLike: string;
  sequenceNo?: number;
}

interface SectionOption {
  id: string;
  classId: string;
  name: string;
  studentLabel: string;
  matchLike: string;
}

interface StudentClassGroup {
  name: string;
  sections?: Array<{ name?: string; label?: string }>;
}

interface SessionOption {
  id: string;
  label: string;
}

interface BulkStudent {
  id: string;
  name: string;
  admissionNo: string;
  classSection: string;
  penNumber: string;
  photoUrl: string;
  selected: boolean;
  missingPhoto: boolean;
  missingAdmission: boolean;
  missingPen: boolean;
}

@Component({
  selector: 'sf-report-builder',
  standalone: true,
  imports: [CommonModule, FormsModule, TermPipe, SfPageHeaderComponent, SettingsContextBarComponent],
  templateUrl: './report-builder.component.html',
  styleUrls: ['../../shared/admin-page.scss', './report-builder.component.scss'],
})
export class ReportBuilderComponent implements OnInit, OnDestroy, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(DialogService);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'Document designer' },
  ];
  bootstrapFailed = false;
  private draftBaseline = '';
  private readonly terminology = inject(TerminologyService);
  private readonly tenantContext = inject(TenantContextService);
  private readonly modules = inject(ModuleBootstrapService);
  private readonly route = inject(ActivatedRoute);
  private readonly pdfPreview = inject(PdfPreviewService);
  private campusReadySub?: Subscription;
  private templateQuerySub?: Subscription;

  loading = true;
  featureEnabled = false;
  error = '';
  status = '';
  busy = false;

  templates: ReportTemplate[] = [];
  elementTypes: Array<{
    type: string;
    label: string;
    defaultWidth: number;
    defaultHeight: number;
    hasText: boolean;
  }> = [];
  samplePreviewData: Record<string, unknown> = {};
  fieldTokens: FieldToken[] = [];
  tokenFilter = '';
  idCardFormFields: IdCardField[] = [];
  formats: string[] = [];

  selectedKey = '';
  draft: ReportTemplate | null = null;
  selectedId: string | null = null;
  canvasScale = 0.72;

  /** Runtime preview only. Never written back onto template elements. */
  previewContext: Record<string, unknown> | null = null;
  previewLabel = '';
  /** IC-CFG-3 — student id for server line composer (issue fidelity). */
  previewStudentId: string | null = null;
  serverIdCardLines: IdCardLine[] | null = null;
  private idCardPreviewSub: Subscription | null = null;
  photoWarning = '';
  personQuery = '';
  searchHits: PersonHit[] = [];
  searchOpen = false;
  searchBusy = false;
  searchError = '';
  searchActive = 0;
  searchHasNext = false;
  searchTotal = 0;
  filterClassId = '';
  filterSectionId = '';
  classes: ClassOption[] = [];
  sections: SectionOption[] = [];
  sessions: SessionOption[] = [];
  catalogsBusy = false;
  catalogError = '';
  catalogNote = '';

  bulkOpen = false;
  bulkSessionId = '';
  bulkClassId = '';
  bulkSectionId = '';
  bulkStudents: BulkStudent[] = [];
  bulkMissingOnly = false;
  bulkAllowIncomplete = false;
  bulkNote = '';
  /** CM-7: last bulk issue result summary (issued + per-student failures). */
  bulkIssueSummary = '';
  bulkIssueFailures: Array<{ studentId?: string; admissionNo?: string; studentName?: string; code?: string; message?: string }> =
    [];

  private dragPaletteType: string | null = null;
  private moveState: {
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null = null;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchSub?: Subscription;
  private searchTerm = '';
  private searchPage = 0;
  private confirmedQuery = '';

  unsavedTemplate(): boolean {
    return !!this.draft && JSON.stringify(this.draft) !== this.draftBaseline;
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedTemplate();
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('document-designer', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  async chooseTemplate(key: string): Promise<void> {
    if (key === this.selectedKey) {
      return;
    }
    if (this.unsavedTemplate()) {
      const ok = await this.dialog.confirm(
        `You have unsaved changes to ${this.selectedKey}. Discard them and open ${key}?`,
        { title: 'Unsaved changes', confirmLabel: 'Discard', cancelLabel: 'Keep editing', tone: 'danger' },
      );
      if (!ok) {
        return;
      }
    }
    this.selectTemplate(key);
  }

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.campusReadySub = this.tenantContext.whenCampusReady().subscribe(() => this.bootstrap());
    this.templateQuerySub = this.route.queryParamMap.subscribe((params) => {
      const requested = params.get('template');
      if (!requested || requested === this.selectedKey || !this.templates.length) {
        return;
      }
      if (this.templates.some((template) => template.templateKey === requested)) {
        void this.chooseTemplate(requested);
      }
    });
  }

  ngOnDestroy(): void {
    this.campusReadySub?.unsubscribe();
    this.templateQuerySub?.unsubscribe();
    this.searchSub?.unsubscribe();
    this.idCardPreviewSub?.unsubscribe();
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  bootstrap(): void {
    this.loading = true;
    this.error = '';
    this.bootstrapFailed = false;
    const path = '/api/reports/bootstrap';
    const apply = (boot: any) => {
      this.featureEnabled = !!boot.featureEnabled;
      this.elementTypes = boot.elementTypes ?? [];
      this.samplePreviewData = boot.samplePreviewData ?? {};
      this.fieldTokens = this.normalizeCatalogTokens(boot.fieldTokens ?? []);
      this.ensureSamplePhoto();
      this.formats = boot.exportFormats ?? [];
      this.templates = boot.templates ?? [];
      this.loading = false;
      if (this.featureEnabled) {
        this.loadCatalogs();
        this.loadIdCardForms();
      }
      if (this.featureEnabled && this.templates.length) {
        const requested = this.route.snapshot.queryParamMap.get('template');
        const match = this.templates.find((t) => t.templateKey === requested);
        this.selectTemplate(match?.templateKey || this.templates[0].templateKey);
      }
    };
    const peeked = this.modules.peek(path);
    if (peeked) {
      apply(peeked);
      return;
    }
    this.modules.load(path).subscribe({
      next: apply,
      error: (err) => {
        this.loading = false;
        this.bootstrapFailed = true;
        this.error = ModuleBootstrapService.errorMessage(err, 'Report bootstrap failed');
        if (ModuleBootstrapService.isFeatureDisabled(err)) {
          this.featureEnabled = false;
        } else {
          // Do NOT imply plan feature is off on workflow/form/network errors
          this.featureEnabled = true;
        }
      },
    });
  }

  selectTemplate(key: string): void {
    this.selectedKey = key;
    this.selectedId = null;
    this.status = '';
    this.clearPreviewPerson();
    this.api.get<ReportTemplate>(`/api/reports/templates/${key}`).subscribe({
      next: (t) => {
        this.draft = this.cloneTemplate(t);
        this.draftBaseline = JSON.stringify(this.draft);
      },
      error: (err) => (this.error = err?.error?.message ?? 'Failed to load template'),
    });
  }

  get selected(): ReportElement | null {
    if (!this.draft || !this.selectedId) {
      return null;
    }
    return this.draft.elements.find((e) => e.id === this.selectedId) ?? null;
  }

  get canvasWidth(): number {
    return this.draft?.layout?.width ?? 794;
  }

  get canvasHeight(): number {
    return this.draft?.layout?.height ?? 1123;
  }

  onPaletteDragStart(type: string, ev: DragEvent): void {
    this.dragPaletteType = type;
    ev.dataTransfer?.setData('text/plain', type);
    if (ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = 'copy';
    }
  }

  onCanvasDragOver(ev: DragEvent): void {
    ev.preventDefault();
    if (ev.dataTransfer) {
      ev.dataTransfer.dropEffect = 'copy';
    }
  }

  onCanvasDrop(ev: DragEvent): void {
    ev.preventDefault();
    if (!this.draft) {
      return;
    }
    const type = this.dragPaletteType || ev.dataTransfer?.getData('text/plain');
    this.dragPaletteType = null;
    if (!type) {
      return;
    }
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.max(0, Math.round((ev.clientX - rect.left) / this.canvasScale));
    const y = Math.max(0, Math.round((ev.clientY - rect.top) / this.canvasScale));
    const def = this.elementTypes.find((t) => t.type === type);
    const el: ReportElement = {
      id: crypto.randomUUID(),
      type,
      x,
      y,
      width: def?.defaultWidth ?? 280,
      height: def?.defaultHeight ?? 24,
      fontSize: type === 'heading' ? 18 : type === 'table' || type === 'grid' ? 9 : 11,
      align: 'left',
      bold: type === 'heading',
      text:
        type === 'heading'
          ? 'Heading'
          : type === 'text'
            ? 'Sample text {{student.name}}'
            : type === 'field'
              ? '{{student.name}}'
              : type === 'image'
                ? '{{student.photoDirectUrl}}'
                : '',
      bind:
        type === 'field'
          ? 'student.name'
          : type === 'image'
            ? 'student.photoDirectUrl'
            : undefined,
      objectFit: type === 'image' ? 'cover' : undefined,
      rowsBind: type === 'table' || type === 'grid' ? 'marks.rows' : undefined,
      columns:
        type === 'table' || type === 'grid'
          ? [
              { key: 'subject', label: 'Subject', width: 180 },
              { key: 'maxMarks', label: 'Max', width: 70 },
              { key: 'marks', label: 'Marks', width: 70 },
              { key: 'grade', label: 'Grade', width: 70 },
            ]
          : undefined,
      header: type === 'table' || type === 'grid' ? true : undefined,
    };
    this.draft.elements = [...this.draft.elements, el];
    this.selectedId = el.id;
  }

  selectElement(el: ReportElement, ev: MouseEvent): void {
    ev.stopPropagation();
    this.selectedId = el.id;
  }

  clearSelection(): void {
    this.selectedId = null;
  }

  onElementPointerDown(el: ReportElement, ev: PointerEvent): void {
    if (!this.draft) {
      return;
    }
    ev.stopPropagation();
    ev.preventDefault();
    this.selectedId = el.id;
    (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId);
    this.moveState = {
      id: el.id,
      startX: ev.clientX,
      startY: ev.clientY,
      origX: el.x,
      origY: el.y,
    };
  }

  onCanvasPointerMove(ev: PointerEvent): void {
    if (!this.moveState || !this.draft) {
      return;
    }
    const el = this.draft.elements.find((e) => e.id === this.moveState!.id);
    if (!el) {
      return;
    }
    const dx = (ev.clientX - this.moveState.startX) / this.canvasScale;
    const dy = (ev.clientY - this.moveState.startY) / this.canvasScale;
    el.x = Math.max(0, Math.round(this.moveState.origX + dx));
    el.y = Math.max(0, Math.round(this.moveState.origY + dy));
  }

  onCanvasPointerUp(): void {
    this.moveState = null;
  }

  deleteSelected(): void {
    if (!this.draft || !this.selectedId) {
      return;
    }
    this.draft.elements = this.draft.elements.filter((e) => e.id !== this.selectedId);
    this.selectedId = null;
  }

  bringForward(): void {
    if (!this.draft || !this.selectedId) {
      return;
    }
    const idx = this.draft.elements.findIndex((e) => e.id === this.selectedId);
    if (idx < 0 || idx >= this.draft.elements.length - 1) {
      return;
    }
    const copy = [...this.draft.elements];
    const [item] = copy.splice(idx, 1);
    copy.splice(idx + 1, 0, item);
    this.draft.elements = copy;
  }

  sendBackward(): void {
    if (!this.draft || !this.selectedId) {
      return;
    }
    const idx = this.draft.elements.findIndex((e) => e.id === this.selectedId);
    if (idx <= 0) {
      return;
    }
    const copy = [...this.draft.elements];
    const [item] = copy.splice(idx, 1);
    copy.splice(idx - 1, 0, item);
    this.draft.elements = copy;
  }

  save(): void {
    if (!this.draft || !this.selectedKey) {
      return;
    }
    this.busy = true;
    this.error = '';
    this.api.put<ReportTemplate>(`/api/reports/templates/${this.selectedKey}`, this.draft).subscribe({
      next: (saved) => {
        this.busy = false;
        this.draft = this.cloneTemplate(saved);
        this.draftBaseline = JSON.stringify(this.draft);
        this.status = `Saved ${this.selectedKey}`;
        this.templates = this.templates.map((t) =>
          t.templateKey === this.selectedKey ? { ...t, name: saved.name } : t,
        );
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Save failed';
      },
    });
  }

  previewPdf(): void {
    if (!this.draft) {
      return;
    }
    const data = this.runtimeData();
    if (!data) {
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>('/api/reports/preview', {
        ...this.draft,
        data,
        format: 'PDF',
      })
      .subscribe({
        next: (res) => {
          this.busy = false;
          this.openPdf(res);
          this.status = this.previewLabel
            ? `Preview ready for ${this.previewLabel}`
            : 'Preview ready';
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Preview failed';
        },
      });
  }

  renderSaved(): void {
    if (!this.selectedKey) {
      return;
    }
    const data = this.runtimeData();
    if (!data) {
      return;
    }
    this.busy = true;
    this.api
      .post<any>(`/api/reports/templates/${this.selectedKey}/render`, {
        format: 'PDF',
        data,
      })
      .subscribe({
        next: (res) => {
          this.busy = false;
          this.openPdf(res);
          this.status = this.previewLabel
            ? `Rendered preview for ${this.previewLabel}`
            : 'Rendered preview ready';
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Render failed';
        },
      });
  }

  displayLabel(el: ReportElement): string {
    if (el.type === 'line' || el.type === 'box' || el.type === 'image') {
      return '';
    }
    if (el.type === 'qr') {
      return 'QR';
    }
    if (el.type === 'barcode') {
      return '▮▮▮';
    }
    const raw = el.text || (el.bind ? `{{${el.bind}}}` : el.type);
    if (!this.previewContext) {
      return raw;
    }
    return this.resolvePlaceholders(raw);
  }

  imageSrc(el: ReportElement): string {
    const raw = el.text?.trim() || (el.bind ? `{{${el.bind}}}` : '');
    const resolved = this.resolvePlaceholders(raw);
    if (this.isDrawableImage(resolved)) {
      return resolved;
    }
    if (el.fallbackSrc && this.isDrawableImage(el.fallbackSrc)) {
      return el.fallbackSrc;
    }
    if (this.previewContext || (el.bind ?? '').includes('logo')) {
      return '';
    }
    return SAMPLE_PHOTO_DATA_URL;
  }

  onFallbackSelected(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    const selected = this.selected;
    if (!file || !selected) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.error = 'Fallback must be an image file';
      input.value = '';
      return;
    }
    if (file.size > 200_000) {
      this.error = 'Fallback image must be under 200 KB';
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      selected.fallbackSrc = String(reader.result || '');
      this.error = '';
    };
    reader.readAsDataURL(file);
  }

  clearFallback(): void {
    if (this.selected) {
      this.selected.fallbackSrc = '';
    }
  }

  private openPdf(res: { contentBase64?: string; fileName?: string }): void {
    if (!res?.contentBase64) {
      this.error = 'PDF payload missing';
      return;
    }
    const fileName = res.fileName || `${this.selectedKey || 'report'}.pdf`;
    try {
      this.pdfPreview.openBase64(res.contentBase64, {
        fileName,
        title: this.previewLabel
          ? `Preview — ${this.previewLabel}`
          : fileName.replace(/\.pdf$/i, ''),
      });
    } catch {
      this.error = 'PDF payload missing';
    }
  }

  private cloneTemplate(t: ReportTemplate): ReportTemplate {
    return {
      ...t,
      layout: { ...(t.layout ?? { width: 794, height: 1123 }) },
      elements: (t.elements ?? []).map((e) => this.normalizeImageElement({ ...e })),
    };
  }

  private normalizeImageElement(el: ReportElement): ReportElement {
    if (el.type !== 'image') {
      return el;
    }
    const text = el.text ?? '';
    const bind = el.bind ?? '';
    if (text.includes('student.photoBase64') || bind === 'student.photoBase64') {
      el.text = '{{student.photoDirectUrl}}';
      el.bind = 'student.photoDirectUrl';
    } else if (text.includes('student.photoDirectUrl') && !el.bind) {
      el.bind = 'student.photoDirectUrl';
    }
    el.objectFit = el.objectFit || 'cover';
    if (el.borderWidth == null) {
      el.borderWidth = 1;
    }
    if (!el.borderColor) {
      el.borderColor = '#94a3b8';
    }
    if (el.borderRadius == null) {
      el.borderRadius = 0;
    }
    return el;
  }

  private ensureSamplePhoto(): void {
    const student = {
      ...((this.samplePreviewData['student'] as Record<string, unknown>) ?? {}),
    };
    const current = String(student['photoDirectUrl'] ?? '');
    if (!current || current.includes('{{')) {
      student['photoDirectUrl'] = SAMPLE_PHOTO_DATA_URL;
    }
    this.samplePreviewData = { ...this.samplePreviewData, student };
  }

  private resolvePlaceholders(template: string): string {
    return template.replace(/\{\{([^}]+)\}\}/g, (_match, path: string) => {
      const value = this.bindValue(path.trim());
      return value ?? '';
    });
  }

  private bindValue(path: string): string {
    let cur: unknown = this.previewContext ?? this.samplePreviewData;
    for (const part of path.split('.')) {
      if (!cur || typeof cur !== 'object') {
        return '';
      }
      cur = (cur as Record<string, unknown>)[part];
      if (cur == null) {
        return '';
      }
    }
    return this.formatBound(path, String(cur));
  }

  /** Match the PDF: issued/expiry as "16 Jul 2026", DOB as DD/MM/YYYY. */
  private formatBound(path: string, value: string): string {
    const key = path.toLowerCase();
    const dob = key.endsWith('dateofbirth') || key.endsWith('.dob');
    const cardDate = key.endsWith('issuedat') || key.endsWith('expiresat') || key.endsWith('validuntil');
    if (!dob && !cardDate) {
      return value;
    }
    if (!value.trim() || value.trim() === '—') {
      return '—';
    }
    const dmy = value.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (dob && dmy) {
      return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;
    }
    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T|$)/);
    if (!iso) {
      return value;
    }
    const day = iso[3];
    const month = iso[2];
    const year = iso[1];
    if (dob) {
      return `${day}/${month}/${year}`;
    }
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[Number(month) - 1]} ${year}`;
  }

  get idCardLines(): IdCardLine[] {
    if (this.serverIdCardLines?.length) {
      return this.serverIdCardLines;
    }
    const student = ((this.previewContext ?? this.samplePreviewData)['student'] ?? {}) as Record<string, unknown>;
    return this.composeIdCardLines(this.idCardFormFields, student);
  }

  private loadIdCardForms(): void {
    const load = (key: string) =>
      this.api.get<any>(`/api/forms/${encodeURIComponent(key)}`).pipe(catchError(() => of(null)));
    forkJoin([load('student_master'), load('admission_form')]).subscribe(([studentForm, admissionForm]) => {
      const fields = new Map<string, IdCardField>();
      this.absorbIdCardFields(fields, studentForm);
      this.absorbIdCardFields(fields, admissionForm);
      this.idCardFormFields = [...fields.values()];
      this.mergeShowInReportsTokens(studentForm);
      this.refreshServerIdCardLines();
    });
  }

  /** IC-CFG-3 — Identity canvas lines from the same server composer as issue. */
  private refreshServerIdCardLines(): void {
    this.idCardPreviewSub?.unsubscribe();
    const student = ((this.previewContext ?? this.samplePreviewData)['student'] ?? {}) as Record<
      string,
      unknown
    >;
    this.idCardPreviewSub = fetchIdCardPreviewLines(this.api, {
      studentId: this.previewStudentId,
      student: student && typeof student === 'object' ? student : undefined,
      fieldOverrides: this.idCardFormFields.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        showOnIdCard: f.showOnIdCard,
        idCardOrder: f.idCardOrder ?? null,
      })),
    }).subscribe((preview) => {
      this.serverIdCardLines = preview?.lines?.length ? preview.lines : null;
    });
  }

  private absorbIdCardFields(fields: Map<string, IdCardField>, form: any): void {
    const sections = form?.sections;
    if (!Array.isArray(sections)) {
      return;
    }
    for (const section of sections) {
      const sectionFields = section?.fields;
      if (!Array.isArray(sectionFields)) {
        continue;
      }
      for (const field of sectionFields) {
        if (!field || typeof field !== 'object') {
          continue;
        }
        const hasId = 'showOnIdCard' in field;
        const hasReports = 'showInReports' in field;
        if (!hasId && !hasReports) {
          continue;
        }
        const rawKey = this.text(field.key);
        if (!rawKey) {
          continue;
        }
        const key = this.canonicalIdCardKey(rawKey);
        const onId = field.showOnIdCard === true || String(field.showOnIdCard).toLowerCase() === 'true';
        const onReports =
          field.showInReports === true || String(field.showInReports).toLowerCase() === 'true';
        const order = this.parseIdCardOrder(field.idCardOrder);
        const existing = fields.get(key);
        if (!existing) {
          fields.set(key, {
            key,
            label: this.text(field.label) || key,
            type: this.text(field.type) || 'TEXTBOX',
            showOnIdCard: onId,
            showInReports: onReports,
            idCardOrder: order,
          });
        } else {
          if (onId) {
            existing.showOnIdCard = true;
          }
          if (onReports) {
            existing.showInReports = true;
          }
          existing.idCardOrder = this.mergeIdCardOrder(existing.idCardOrder ?? null, order);
          if (!existing.label || existing.label === existing.key) {
            const label = this.text(field.label);
            if (label) {
              existing.label = label;
            }
          }
        }
      }
    }
  }

  private parseIdCardOrder(raw: unknown): number | null {
    if (raw == null || raw === '') {
      return null;
    }
    const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (!Number.isFinite(n)) {
      return null;
    }
    return Math.trunc(n);
  }

  private mergeIdCardOrder(a: number | null, b: number | null): number | null {
    if (a == null) return b;
    if (b == null) return a;
    return Math.min(a, b);
  }

  private sortIdCardFields(fields: IdCardField[]): IdCardField[] {
    const anyOrder = fields.some((f) => f.idCardOrder != null);
    if (!anyOrder) {
      return fields;
    }
    return [...fields].sort((a, b) => {
      const ao = a.idCardOrder;
      const bo = b.idCardOrder;
      if (ao == null && bo == null) return a.key.localeCompare(b.key);
      if (ao == null) return 1;
      if (bo == null) return -1;
      if (ao !== bo) return ao - bo;
      return a.key.localeCompare(b.key);
    });
  }

  private normalizeCatalogTokens(raw: unknown[]): FieldToken[] {
    const out: FieldToken[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const row = item as Record<string, unknown>;
      const path = this.text(row['path']);
      if (!path) {
        continue;
      }
      out.push({
        path,
        label: this.text(row['label']) || path,
        group: this.text(row['group']) || path.split('.')[0] || 'field',
        kind: this.text(row['kind']) || 'field',
        sample: row['sample'] == null ? undefined : String(row['sample']),
        source: 'catalog',
      });
    }
    return out;
  }

  /** CM-5: merge student_master showInReports keys into the designer token picker. */
  private mergeShowInReportsTokens(form: any): void {
    const sections = form?.sections;
    if (!Array.isArray(sections)) {
      return;
    }
    const byPath = new Map(this.fieldTokens.map((t) => [t.path, t]));
    for (const section of sections) {
      const sectionFields = section?.fields;
      if (!Array.isArray(sectionFields)) {
        continue;
      }
      for (const field of sectionFields) {
        if (!field || typeof field !== 'object') {
          continue;
        }
        const on =
          field.showInReports === true || String(field.showInReports).toLowerCase() === 'true';
        if (!on) {
          continue;
        }
        const key = this.text(field.key);
        if (!key) {
          continue;
        }
        const path = key.includes('.') ? key : `student.${key}`;
        if (byPath.has(path)) {
          continue;
        }
        const token: FieldToken = {
          path,
          label: this.text(field.label) || key,
          group: 'student',
          kind: 'field',
          source: 'form',
        };
        byPath.set(path, token);
        this.fieldTokens = [...this.fieldTokens, token];
      }
    }
  }

  get filteredFieldTokens(): FieldToken[] {
    const q = this.tokenFilter.trim().toLowerCase();
    const list = this.fieldTokens.filter((t) => t.kind !== 'list');
    if (!q) {
      return list;
    }
    return list.filter(
      (t) =>
        t.path.toLowerCase().includes(q) ||
        t.label.toLowerCase().includes(q) ||
        t.group.toLowerCase().includes(q),
    );
  }

  applyFieldToken(token: FieldToken): void {
    if (!this.selected || !token?.path) {
      return;
    }
    this.selected.bind = token.path;
    if (this.selected.type === 'table' || this.selected.type === 'grid') {
      this.selected.rowsBind = token.path;
      return;
    }
    if (this.selected.type === 'image' || this.selected.type === 'qr' || this.selected.type === 'barcode') {
      this.selected.text = `{{${token.path}}}`;
      return;
    }
    const existing = (this.selected.text || '').trim();
    if (!existing || /^\{\{[^}]+\}\}$/.test(existing)) {
      this.selected.text = `{{${token.path}}}`;
    } else if (!existing.includes(`{{${token.path}}}`)) {
      this.selected.text = `${existing} {{${token.path}}}`;
    }
  }

  private composeIdCardLines(fields: IdCardField[], student: Record<string, unknown>): IdCardLine[] {
    // Offline fallback only — prefer server IdCardLineComposer via preview-lines (IC-CFG-3).
    // Mirror composer: alias collapse, omit empty, cap 8, D6 hardcoded defaults only when zero filled.
    const byCanon = new Map<string, IdCardField>();
    for (const field of fields) {
      if (!field.showOnIdCard) continue;
      const canon = this.canonicalIdCardKey(field.key);
      const existing = byCanon.get(canon);
      if (!existing) {
        byCanon.set(canon, { ...field, key: canon });
        continue;
      }
      existing.showOnIdCard = true;
      if (existing.idCardOrder == null) {
        existing.idCardOrder = field.idCardOrder ?? null;
      } else if (field.idCardOrder != null) {
        existing.idCardOrder = Math.min(existing.idCardOrder, field.idCardOrder);
      }
      if (!existing.label || existing.label === existing.key) {
        existing.label = field.label || existing.label;
      }
    }
    const shown = this.sortIdCardFields([...byCanon.values()]);
    const useCustomOrder = shown.some((f) => f.idCardOrder != null);
    const lines: IdCardLine[] = [];
    const pushPresent = (line: IdCardLine) => {
      if (this.blankDash(line.value)) {
        lines.push({ ...line, value: this.blankDash(line.value) });
      }
    };

    if (useCustomOrder) {
      let classLineEmitted = false;
      for (const field of shown) {
        if (this.skipIdCardLineChromeOnly(field)) {
          continue;
        }
        if (this.isClassIdCardKey(field.key)) {
          if (classLineEmitted) {
            continue;
          }
          const klass = this.classDisplay(student);
          const before = lines.length;
          pushPresent({
            key: field.key,
            label: this.fieldLabel(field, this.terminology.term('class')),
            value: klass.classSection,
          });
          if (lines.length > before) {
            classLineEmitted = true;
          }
          continue;
        }
        pushPresent({
          key: field.key,
          label: this.fieldLabel(field, field.key),
          value: this.idCardValue(field, student),
        });
      }
    } else {
      const classField =
        shown.find((field) => field.key === 'classApplied' || field.key === 'classSection') ??
        shown.find((field) => field.key === 'classGrade');
      if (classField) {
        const klass = this.classDisplay(student);
        pushPresent({
          key: classField.key,
          label: this.fieldLabel(classField, this.terminology.term('class')),
          value: klass.classSection,
        });
      }
      for (const field of shown) {
        if (this.skipIdCardLine(field)) {
          continue;
        }
        pushPresent({
          key: field.key,
          label: this.fieldLabel(field, field.key),
          value: this.idCardValue(field, student),
        });
      }
    }
    if (lines.length) {
      return lines.slice(0, 8);
    }
    // D6 — only when no enabled field produced a value.
    return this.defaultIdCardLines(student)
      .filter((line) => this.blankDash(line.value))
      .slice(0, 8)
      .map((line) => ({ ...line, value: this.blankDash(line.value) }));
  }

  private canonicalIdCardKey(key: string): string {
    const k = String(key ?? '').trim();
    switch (k) {
      case 'dob':
      case 'birthDate':
        return 'dateOfBirth';
      case 'mobileNo':
      case 'contactNo':
      case 'contactNumber':
      case 'phone':
      case 'studentMobile':
        return 'mobile';
      case 'pen':
        return 'penNumber';
      case 'name':
      case 'studentName':
        return 'fullName';
      case 'guardianName':
        return 'guardianFullName';
      default:
        return k;
    }
  }

  private isClassIdCardKey(key: string): boolean {
    return key === 'classApplied' || key === 'classSection' || key === 'classGrade';
  }

  /** Chrome / file skips only — class stays when custom idCardOrder is active (D4). */
  private skipIdCardLineChromeOnly(field: IdCardField): boolean {
    const type = field.type.toUpperCase();
    return (
      field.key === 'fullName' ||
      field.key === 'name' ||
      field.key === 'studentName' ||
      field.key === 'photo' ||
      field.key === 'studentPhoto' ||
      field.key === 'section' ||
      field.key === 'sectionLetter' ||
      type === 'IMAGE' ||
      type === 'FILE'
    );
  }

  /** Used when the student and admission forms have not marked any ID-card fields. */
  private defaultIdCardLines(student: Record<string, unknown>): IdCardLine[] {
    const klass = this.classDisplay(student);
    const father =
      this.text(student['fatherName'] || student['guardianName'] || student['parentName']) ||
      this.guardianName(student, 'Father') ||
      this.primaryGuardianName(student);
    return [
      { key: 'classApplied', label: this.terminology.term('class'), value: klass.classSection },
      {
        key: 'admissionNo',
        label: this.terminology.term('admissionNo'),
        value: this.dash(this.text(student['admissionNo'])),
      },
      {
        key: 'dateOfBirth',
        label: 'Date of birth',
        value: this.dash(this.text(student['dob'] || student['dateOfBirth'])),
      },
      { key: 'bloodGroup', label: 'Blood group', value: this.dash(this.text(student['bloodGroup'])) },
      {
        key: 'mobile',
        label: 'Mobile',
        value: this.dash(this.text(student['mobile'] || student['mobileNo'])),
      },
      { key: 'fatherName', label: 'Father', value: this.dash(father) },
    ];
  }

  private fieldLabel(field: IdCardField, fallback: string): string {
    const label = this.text(field.label);
    return label && label !== field.key ? label : fallback;
  }

  /** CR80 field column is 98px tall. Keep filled values, then date of birth and blood group. */
  private fitIdCardLines(lines: IdCardLine[]): IdCardLine[] {
    const filled = lines.filter((line) => this.blankDash(line.value));
    const blank = lines
      .filter((line) => !this.blankDash(line.value))
      .sort((a, b) => this.blankLinePriority(a.key) - this.blankLinePriority(b.key));
    return [...filled, ...blank].slice(0, 8);
  }

  private blankLinePriority(key: string): number {
    switch (key) {
      case 'dob':
      case 'dateOfBirth':
        return 0;
      case 'bloodGroup':
        return 1;
      case 'fatherName':
        return 2;
      case 'motherName':
        return 3;
      case 'mobile':
      case 'mobileNo':
        return 4;
      default:
        return 10;
    }
  }

  private skipIdCardLine(field: IdCardField): boolean {
    const type = field.type.toUpperCase();
    return (
      field.key === 'fullName' ||
      field.key === 'name' ||
      field.key === 'studentName' ||
      field.key === 'photo' ||
      field.key === 'studentPhoto' ||
      field.key === 'section' ||
      field.key === 'sectionLetter' ||
      field.key === 'classGrade' ||
      field.key === 'classApplied' ||
      field.key === 'classSection' ||
      type === 'IMAGE' ||
      type === 'FILE'
    );
  }

  private idCardValue(field: IdCardField, student: Record<string, unknown>): string {
    if (field.key === 'dob' || field.key === 'dateOfBirth') {
      return this.formatBound('student.dob', this.lookupText(student, ['dateOfBirth', 'dob', 'birthDate']));
    }
    if (field.type.toUpperCase() === 'CHECKBOX') {
      const raw = this.lookupText(student, [field.key]);
      if (!raw) {
        return '—';
      }
      const on = raw.toLowerCase() === 'true' || raw.toLowerCase() === 'yes' || raw === '1';
      return on ? 'Yes' : 'No';
    }
    let raw = this.lookupText(student, this.idCardAliases(field.key));
    if (!raw && field.key === 'fatherName') {
      raw = this.guardianName(student, 'Father') || this.primaryGuardianName(student);
    }
    if (!raw && (field.key === 'guardianName' || field.key === 'guardianFullName')) {
      raw =
        this.guardianName(student, 'Father') ||
        this.primaryGuardianName(student) ||
        this.lookupText(student, ['fatherName', 'parentName', 'guardianName']);
    }
    if (!raw && field.key === 'motherName') {
      raw = this.guardianName(student, 'Mother');
    }
    return this.dash(raw);
  }

  private idCardAliases(key: string): string[] {
    switch (key) {
      case 'mobile':
      case 'mobileNo':
        return ['mobile', 'mobileNo', 'contactNo', 'contactNumber', 'phone', 'studentMobile'];
      case 'bloodGroup':
        return ['bloodGroup', 'blood_group', 'bloodType'];
      case 'penNumber':
      case 'pen':
        return ['penNumber', 'pen'];
      case 'apaarId':
        return ['apaarId', 'apaarNumber'];
      case 'fatherName':
        return ['fatherName', 'parentName', 'guardianName'];
      case 'guardianName':
      case 'guardianFullName':
        return ['guardianFullName', 'guardianName', 'fatherName', 'parentName'];
      case 'motherName':
        return ['motherName'];
      default:
        return [key];
    }
  }

  private lookupText(answers: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
      const value = this.blankDash(this.text(answers[key]));
      if (value) {
        return value;
      }
    }
    return '';
  }

  private guardianName(answers: Record<string, unknown>, relation: string): string {
    const guardians = answers['guardians'];
    if (!Array.isArray(guardians)) {
      return '';
    }
    for (const row of guardians) {
      if (!row || typeof row !== 'object') {
        continue;
      }
      const guardian = row as Record<string, unknown>;
      if (this.text(guardian['relation']).toLowerCase() !== relation.toLowerCase()) {
        continue;
      }
      return this.text(guardian['fullName'] || guardian['name']);
    }
    return '';
  }

  /** Primary guardian row (isPrimary, else first named) — mirrors server IdCardLineComposer. */
  private primaryGuardianName(answers: Record<string, unknown>): string {
    const guardians = answers['guardians'];
    if (!Array.isArray(guardians)) {
      return '';
    }
    let fallback = '';
    for (const row of guardians) {
      if (!row || typeof row !== 'object') {
        continue;
      }
      const guardian = row as Record<string, unknown>;
      const name = this.text(guardian['fullName'] || guardian['name']);
      if (!name) {
        continue;
      }
      if (!fallback) {
        fallback = name;
      }
      const primary = guardian['isPrimary'];
      if (primary === true || String(primary).toLowerCase() === 'true') {
        return name;
      }
    }
    return fallback;
  }

  private dash(value: string): string {
    return value.trim() && value.trim() !== '—' ? value.trim() : '—';
  }

  private blankDash(value: string): string {
    return value.trim() === '—' ? '' : value.trim();
  }

  private idCardStudent(answers: Record<string, unknown>, admissionNo: string, name: string): IdCardStudent {
    const klass = this.classDisplay(answers);
    const mobileNo = this.dash(
      this.firstText(answers, ['mobileNo', 'mobile', 'contactNo', 'contactNumber', 'phone', 'studentMobile']),
    );
    return {
      name,
      grade: klass.grade,
      section: klass.section,
      admissionNo,
      dob: this.formatBound('student.dob', this.firstText(answers, ['dateOfBirth', 'dob', 'birthDate'])),
      bloodGroup: this.dash(this.firstText(answers, ['bloodGroup', 'blood_group', 'bloodType'])),
      mobileNo,
      emergencyNo: this.emergencyNo(answers, mobileNo),
      apaarId: this.dash(this.firstText(answers, ['apaarId', 'apaarNumber'])),
      pen: this.dash(this.firstText(answers, ['penNumber', 'pen'])),
    };
  }

  private classDisplay(answers: Record<string, unknown>): { grade: string; section: string; classSection: string } {
    let grade = this.blankDash(this.firstText(answers, ['classGrade', 'grade', 'className']));
    let section = this.blankDash(this.firstText(answers, ['sectionLetter', 'section']));
    const combined = this.blankDash(this.firstText(answers, ['classSection', 'classApplied']));
    if (!grade && combined) {
      const parts = this.splitGradeSection(combined);
      grade = parts[0];
      if (!section) {
        section = parts[1];
      }
    }
    if (/^\d{1,2}$/.test(grade) || /^[IVX]+$/i.test(grade)) {
      grade = `Grade ${grade}`;
    }
    if (section.length <= 3) {
      section = section.toUpperCase();
    }
    return {
      grade: grade || '—',
      section: section || '—',
      classSection: grade ? (section ? `${grade} - ${section}` : grade) : '—',
    };
  }

  private splitGradeSection(raw: string): [string, string] {
    const paren = raw.match(/^(.*?)\s*\(([A-Za-z0-9]+)\)\s*$/);
    if (paren) {
      return [paren[1].trim(), paren[2].trim()];
    }
    const spaced = raw.lastIndexOf(' - ');
    if (spaced > 0) {
      return [raw.slice(0, spaced).trim(), raw.slice(spaced + 3).trim()];
    }
    const dash = Math.max(raw.lastIndexOf('-'), raw.lastIndexOf('–'));
    if (dash > 0 && raw.length - dash <= 3) {
      return [raw.slice(0, dash).trim(), raw.slice(dash + 1).trim()];
    }
    return [raw.trim(), ''];
  }

  private firstText(answers: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
      const value = this.text(answers[key]);
      if (value) {
        return value;
      }
    }
    return '';
  }

  private emergencyNo(answers: Record<string, unknown>, mobileNo: string): string {
    const direct = this.firstText(answers, [
      'emergencyNo',
      'emergencyContact',
      'emergencyMobile',
      'emergencyPhone',
      'alternateMobile',
    ]);
    if (direct && !this.samePhone(direct, mobileNo)) {
      return direct;
    }
    const guardian = this.guardianPhone(answers);
    if (guardian && !this.samePhone(guardian, mobileNo)) {
      return guardian;
    }
    return this.dash(direct);
  }

  private guardianPhone(answers: Record<string, unknown>): string {
    const guardians = answers['guardians'];
    if (!Array.isArray(guardians)) {
      return '';
    }
    let fallback = '';
    for (const row of guardians) {
      if (!row || typeof row !== 'object') {
        continue;
      }
      const guardian = row as Record<string, unknown>;
      const mobile = this.text(guardian['mobile'] || guardian['phone']);
      if (!mobile) {
        continue;
      }
      if (guardian['isPrimary'] === true || String(guardian['isPrimary']).toLowerCase() === 'true') {
        return mobile;
      }
      if (!fallback) {
        fallback = mobile;
      }
    }
    return fallback;
  }

  private samePhone(left: string, right: string): boolean {
    const a = left.replace(/\D/g, '');
    const b = right.replace(/\D/g, '');
    return !!a && a === b;
  }

  private transportLabel(answers: Record<string, unknown>): string {
    const mode = this.text(answers['transportMode'] || answers['modeOfTransport'] || answers['conveyance']);
    if (mode) {
      return mode;
    }
    if (!('transport' in answers)) {
      return '—';
    }
    const flag = String(answers['transport']).toLowerCase();
    return flag === 'true' || flag === 'yes' || flag === '1' ? 'Bus' : 'Walker';
  }

  private isDrawableImage(value: string): boolean {
    const trimmed = value.trim();
    return (
      trimmed.startsWith('data:image/') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://')
    );
  }

  get documentSubject(): 'student' | 'employee' | 'none' {
    if (this.selectedKey === 'salary_slip' || this.selectedKey === 'offer_letter') {
      return 'employee';
    }
    const blob = (this.draft?.elements ?? []).map((el) => `${el.text || ''} ${el.bind || ''}`).join('\n');
    if (/\bstudent\./.test(blob)) {
      return 'student';
    }
    if (/\b(?:employee|staff)\./.test(blob)) {
      return 'employee';
    }
    return 'none';
  }

  get sectionChoices(): SectionOption[] {
    if (!this.filterClassId) {
      return this.sections;
    }
    return this.sections.filter((section) => section.classId === this.filterClassId);
  }

  get bulkSectionChoices(): SectionOption[] {
    if (!this.bulkClassId) {
      return this.sections;
    }
    return this.sections.filter((section) => section.classId === this.bulkClassId);
  }

  get visibleBulkStudents(): BulkStudent[] {
    if (!this.bulkMissingOnly) {
      return this.bulkStudents;
    }
    return this.bulkStudents.filter(
      (student) => student.missingPhoto || student.missingAdmission || student.missingPen,
    );
  }

  get bulkSelectedCount(): number {
    return this.bulkStudents.filter((student) => student.selected).length;
  }

  get bulkWarnings(): string[] {
    const selected = this.bulkStudents.filter((student) => student.selected);
    const notes: string[] = [];
    const photos = selected.filter((student) => student.missingPhoto).length;
    const admissions = selected.filter((student) => student.missingAdmission).length;
    const pens = selected.filter((student) => student.missingPen).length;
    if (photos) {
      notes.push(`${photos} student${photos === 1 ? '' : 's'} have no photo`);
    }
    if (admissions) {
      notes.push(`${admissions} student${admissions === 1 ? '' : 's'} have missing Admission Number`);
    }
    if (pens) {
      notes.push(`${pens} student${pens === 1 ? '' : 's'} have missing PEN`);
    }
    return notes;
  }

  onPersonQuery(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    const term = this.personQuery.trim();
    if (term !== this.confirmedQuery) {
      this.previewContext = null;
      this.previewLabel = '';
      this.photoWarning = '';
      this.confirmedQuery = '';
    }
    if (term.length < 2) {
      this.searchHits = [];
      this.searchOpen = false;
      this.searchError = '';
      this.searchBusy = false;
      this.searchHasNext = false;
      this.searchTotal = 0;
      return;
    }
    this.searchTimer = setTimeout(() => this.runPersonSearch(term, 0), 300);
  }

  onSearchFocus(): void {
    if (this.personQuery.trim().length >= 2 && (this.searchHits.length || this.searchError)) {
      this.searchOpen = true;
    }
  }

  onSearchKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.searchOpen = false;
      return;
    }
    if (!this.searchOpen || !this.searchHits.length) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.searchActive = Math.min(this.searchHits.length - 1, this.searchActive + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.searchActive = Math.max(0, this.searchActive - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const hit = this.searchHits[this.searchActive];
      if (hit) {
        void this.selectPerson(hit);
      }
    }
  }

  loadMoreSearch(): void {
    if (!this.searchHasNext || this.searchBusy || this.searchTerm.length < 2) {
      return;
    }
    this.runPersonSearch(this.searchTerm, this.searchPage + 1);
  }

  onClassFilterChange(): void {
    if (this.filterSectionId && !this.sectionChoices.some((section) => section.id === this.filterSectionId)) {
      this.filterSectionId = '';
    }
    this.releaseConfirmedStudent();
    this.onPersonQuery();
  }

  onSectionFilterChange(): void {
    this.releaseConfirmedStudent();
    this.onPersonQuery();
  }

  async selectPerson(hit: PersonHit): Promise<void> {
    this.searchOpen = false;
    this.searchHits = [];
    this.busy = true;
    this.error = '';
    this.photoWarning = '';
    try {
      if (this.documentSubject === 'employee') {
        const person = {
          id: hit.id,
          name: hit.fullName || '',
          fullName: hit.fullName || '',
          employeeNo: hit.employeeNo || hit.admissionNo || '',
          designation: hit.designation || '',
          department: hit.department || '',
        };
        this.previewStudentId = null;
        this.previewContext = {
          ...this.samplePreviewData,
          employee: person,
          staff: person,
          student: {
            ...person,
            admissionNo: person.employeeNo,
            classSection: person.designation,
          },
        };
        this.previewLabel = [person.fullName, person.employeeNo, person.designation].filter(Boolean).join(' · ');
        this.confirmedQuery = person.fullName;
        this.personQuery = person.fullName;
        this.photoWarning = '';
        this.refreshServerIdCardLines();
      } else {
        const loaded = await this.loadStudentContext(hit.id);
        this.previewStudentId = hit.id;
        this.previewContext = loaded.data;
        this.previewLabel = loaded.label;
        const name = this.text((loaded.data['student'] as Record<string, unknown>)?.['name']);
        this.confirmedQuery = name;
        this.personQuery = name;
        this.photoWarning = loaded.photoMissing ? 'Student photo is not available.' : '';
        this.refreshServerIdCardLines();
      }
    } catch (err: any) {
      this.previewContext = null;
      this.previewStudentId = null;
      this.serverIdCardLines = null;
      this.previewLabel = '';
      this.error = err?.error?.message ?? 'Could not load this record';
    } finally {
      this.busy = false;
    }
  }

  clearPreviewPerson(): void {
    this.previewContext = null;
    this.previewStudentId = null;
    this.serverIdCardLines = null;
    this.previewLabel = '';
    this.photoWarning = '';
    this.personQuery = '';
    this.confirmedQuery = '';
    this.searchHits = [];
    this.searchOpen = false;
    this.searchError = '';
    this.searchHasNext = false;
    this.searchTotal = 0;
    this.refreshServerIdCardLines();
  }

  openBulk(): void {
    this.bulkOpen = true;
    this.bulkNote = '';
    this.bulkIssueSummary = '';
    this.bulkIssueFailures = [];
    this.bulkAllowIncomplete = false;
    this.bulkMissingOnly = false;
    this.bulkClassId = this.filterClassId;
    this.bulkSectionId = this.filterSectionId;
    void this.loadBulkStudents();
  }

  closeBulk(): void {
    this.bulkOpen = false;
  }

  /** Maps designer template keys that can create student_document rows. */
  get bulkIssueDocumentType(): 'ID_CARD' | 'BONAFIDE' | 'CHARACTER_CERTIFICATE' | null {
    const key = (this.selectedKey || '').trim().toLowerCase();
    if (key === 'id_card') return 'ID_CARD';
    if (key === 'bonafide') return 'BONAFIDE';
    if (key === 'character_certificate') return 'CHARACTER_CERTIFICATE';
    return null;
  }

  get canBulkIssue(): boolean {
    return this.documentSubject === 'student' && !!this.bulkIssueDocumentType;
  }

  onBulkClassChange(): void {
    if (this.bulkSectionId && !this.bulkSectionChoices.some((section) => section.id === this.bulkSectionId)) {
      this.bulkSectionId = '';
    }
    this.bulkAllowIncomplete = false;
    void this.loadBulkStudents();
  }

  selectAllBulk(selected: boolean): void {
    for (const student of this.visibleBulkStudents) {
      student.selected = selected;
    }
    this.bulkAllowIncomplete = false;
  }

  toggleMissingView(): void {
    this.bulkMissingOnly = !this.bulkMissingOnly;
  }

  async generateBulk(): Promise<void> {
    const chosen = this.bulkStudents.filter((student) => student.selected);
    if (!this.selectedKey || !chosen.length) {
      this.bulkNote = 'Select at least one student.';
      return;
    }
    if (this.bulkWarnings.length && !this.bulkAllowIncomplete) {
      this.bulkNote = 'Review the missing data, then confirm to continue.';
      return;
    }
    if (chosen.length > 80) {
      this.bulkNote = `Generate at most 80 students at a time so the PDF stays one file. ${chosen.length} are selected. Narrow the section or clear some students.`;
      return;
    }
    this.busy = true;
    this.bulkNote = `Preparing ${chosen.length} pages…`;
    this.bulkIssueSummary = '';
    this.bulkIssueFailures = [];
    this.error = '';
    try {
      const records: Record<string, unknown>[] = [];
      for (const student of chosen) {
        const loaded = await this.loadStudentContext(student.id);
        records.push(this.withIdCardLines(loaded.data));
      }
      const res = await firstValueFrom(
        this.api.post<any>(`/api/reports/templates/${this.selectedKey}/render`, {
          format: 'PDF',
          records,
        }),
      );
      this.openPdf(res);
      this.status = `Generated ${records.length} pages from the saved template`;
      this.bulkNote = '';
      this.bulkOpen = false;
    } catch (err: any) {
      this.bulkNote = err?.error?.message ?? 'Bulk generation failed';
    } finally {
      this.busy = false;
    }
  }

  /**
   * CM-7: issue selected students into student_document + QR (≤80). Preview Generate PDF stays
   * separate and does not register rows.
   */
  async issueBulk(): Promise<void> {
    const type = this.bulkIssueDocumentType;
    const chosen = this.bulkStudents.filter((student) => student.selected);
    if (!type) {
      this.bulkNote =
        'Issue & register is available for ID card, Bonafide, and Character templates. Transfer uses Lifecycle.';
      return;
    }
    if (!chosen.length) {
      this.bulkNote = 'Select at least one student.';
      return;
    }
    if (this.bulkWarnings.length && !this.bulkAllowIncomplete) {
      this.bulkNote = 'Review the missing data, then confirm to continue.';
      return;
    }
    if (chosen.length > 80) {
      this.bulkNote = `Issue at most 80 students at a time. ${chosen.length} are selected. Narrow the section or clear some students.`;
      return;
    }
    this.busy = true;
    this.bulkNote = `Issuing ${chosen.length} certificates…`;
    this.bulkIssueSummary = '';
    this.bulkIssueFailures = [];
    this.error = '';
    try {
      const result = await firstValueFrom(
        this.api.post<{
          issuedCount?: number;
          failureCount?: number;
          requested?: number;
          failures?: Array<{
            studentId?: string;
            admissionNo?: string;
            studentName?: string;
            code?: string;
            message?: string;
          }>;
        }>('/api/student/documents/bulk-issue', {
          type,
          templateKey: this.selectedKey,
          studentIds: chosen.map((student) => student.id),
        }),
      );
      const issuedCount = result?.issuedCount ?? 0;
      const failureCount = result?.failureCount ?? 0;
      this.bulkIssueFailures = result?.failures ?? [];
      this.bulkIssueSummary = `Issued ${issuedCount} of ${result?.requested ?? chosen.length}. ${
        failureCount ? `${failureCount} failed — see list below.` : 'All succeeded.'
      }`;
      this.bulkNote = this.bulkIssueSummary;
      this.status = this.bulkIssueSummary;
      if (!failureCount) {
        this.bulkOpen = false;
      }
    } catch (err: any) {
      this.bulkNote = err?.error?.message ?? 'Bulk issue failed';
      this.bulkIssueSummary = '';
      this.bulkIssueFailures = [];
    } finally {
      this.busy = false;
    }
  }

  private runtimeData(): Record<string, unknown> | null {
    if (this.documentSubject === 'none') {
      return this.samplePreviewData;
    }
    if (!this.previewContext) {
      this.error =
        this.documentSubject === 'employee'
          ? 'Please select an employee to preview this document.'
          : 'Please select a student to preview this document.';
      return null;
    }
    return this.withIdCardLines(this.previewContext);
  }

  /**
   * PDF preview payload — prefer IC-CFG-3 server composer lines (same as issue); client
   * compose remains a fallback when the preview API is unavailable.
   */
  private withIdCardLines(data: Record<string, unknown>): Record<string, unknown> {
    const student = data['student'];
    if (!student || typeof student !== 'object' || Array.isArray(student)) {
      return data;
    }
    const record = student as Record<string, unknown>;
    const lines =
      this.serverIdCardLines?.length
        ? this.serverIdCardLines
        : this.composeIdCardLines(this.idCardFormFields, record);
    return {
      ...data,
      student: {
        ...record,
        idCardLines: lines,
      },
    };
  }

  private runPersonSearch(term: string, page: number): void {
    this.searchSub?.unsubscribe();
    this.searchBusy = true;
    this.searchOpen = true;
    this.searchError = '';
    this.searchTerm = term;
    const classLike =
      this.documentSubject === 'student' ? this.classLikeFor(this.filterClassId, this.filterSectionId) : '';
    const request =
      this.documentSubject === 'employee'
        ? this.api.getPage<PersonHit>('/api/staff/directory/staff', page, 25, { q: term })
        : this.api.getPage<PersonHit>('/api/student/directory/students', page, 25, {
            q: term,
            status: 'ACTIVE',
            classLike: classLike || undefined,
            includeDeleted: 'false',
          });
    this.searchSub = request.pipe(timeout(15000)).subscribe({
      next: (result) => this.applySearchPage(page, result),
      error: (err) => {
        if (page === 0 && this.documentSubject !== 'employee' && !classLike) {
          this.searchFallback(term);
          return;
        }
        this.failSearch(page, err);
      },
    });
  }

  private searchFallback(term: string): void {
    this.searchSub = this.api
      .getPage<PersonHit>('/api/student/students/search', 0, 25, { q: term })
      .pipe(timeout(15000))
      .subscribe({
        next: (result) => this.applySearchPage(0, result),
        error: (err) => this.failSearch(0, err),
      });
  }

  private applySearchPage(
    page: number,
    result: { items?: PersonHit[]; hasNext?: boolean; totalElements?: number },
  ): void {
    const incoming = result.items ?? [];
    const combined = page === 0 ? incoming : [...this.searchHits, ...incoming];
    const seen = new Set<string>();
    this.searchHits = combined.filter((item) => {
      if (!item.id || seen.has(item.id)) {
        return false;
      }
      seen.add(item.id);
      return true;
    });
    this.searchPage = page;
    this.searchHasNext = !!result.hasNext;
    this.searchTotal = result.totalElements ?? this.searchHits.length;
    this.searchActive = page === 0 ? 0 : Math.min(this.searchActive, Math.max(this.searchHits.length - 1, 0));
    this.searchBusy = false;
    this.searchError = '';
  }

  private failSearch(page: number, err: any): void {
    this.searchBusy = false;
    this.searchError = this.searchFailureMessage(err);
    if (page === 0) {
      this.searchHits = [];
      this.searchHasNext = false;
      this.searchTotal = 0;
    }
  }

  private searchFailureMessage(err: any): string {
    const body = err?.error;
    if (typeof body === 'string' && body.trim()) {
      return body;
    }
    if (body?.message) {
      return String(body.message);
    }
    if (err?.name === 'TimeoutError') {
      return 'Student search timed out. Try again.';
    }
    return 'Student search failed. Try again.';
  }

  async loadBulkStudents(): Promise<void> {
    const classLike = this.classLikeFor(this.bulkClassId, this.bulkSectionId);
    if (!classLike) {
      this.bulkStudents = [];
      this.bulkNote = 'Select a class before generating. All classes would include the whole school.';
      return;
    }
    this.bulkNote = 'Loading students…';
    try {
      const loaded = await this.fetchFilteredStudents(classLike, this.bulkSessionId);
      this.bulkStudents = loaded.items.map((item) => this.toBulkStudent(item));
      if (!this.bulkStudents.length) {
        this.bulkNote = 'No students in this class or section.';
        return;
      }
      const count = this.bulkStudents.length;
      const total = Math.max(loaded.total, count);
      this.bulkNote =
        total > count
          ? `${count} of ${total} students loaded. Generate uses the loaded students. The saved template is not changed.`
          : `${count} student${count === 1 ? '' : 's'} in this class and section. The saved template is not changed.`;
    } catch (err: any) {
      this.bulkStudents = [];
      this.bulkNote = this.searchFailureMessage(err);
    }
  }

  private async fetchFilteredStudents(
    classLike: string,
    sessionId: string,
  ): Promise<{ items: PersonHit[]; total: number }> {
    const merged = new Map<string, PersonHit>();
    let total = 0;
    for (let page = 0; page < 8; page++) {
      const result = await firstValueFrom(
        this.api
          .getPage<PersonHit>('/api/student/directory/students', page, 200, {
            classLike,
            status: 'ACTIVE',
            academicSessionId: sessionId || undefined,
            includeDeleted: 'false',
          })
          .pipe(timeout(15000)),
      );
      total = result.totalElements ?? total;
      for (const item of result.items ?? []) {
        if (item.id && !merged.has(item.id)) {
          merged.set(item.id, item);
        }
      }
      if (!result.hasNext || (total > 0 && merged.size >= total)) {
        break;
      }
    }
    return { items: [...merged.values()], total: Math.max(total, merged.size) };
  }

  private classLikeFor(classId: string, sectionId: string): string {
    if (sectionId) {
      const section = this.sections.find((item) => item.id === sectionId);
      if (section?.matchLike) {
        return section.matchLike;
      }
    }
    if (!classId) {
      return '';
    }
    return this.classes.find((item) => item.id === classId)?.matchLike || '';
  }

  private releaseConfirmedStudent(): void {
    this.previewContext = null;
    this.previewLabel = '';
    this.photoWarning = '';
    this.confirmedQuery = '';
  }

  private toBulkStudent(item: PersonHit): BulkStudent {
    const photo = String(item.photoUrl || '');
    const admission = String(item.admissionNo || '').trim();
    const pen = String(item.penNumber || '').trim();
    return {
      id: item.id,
      name: item.fullName || 'Student',
      admissionNo: admission,
      classSection: item.classSection || '',
      penNumber: pen,
      photoUrl: photo,
      selected: true,
      missingPhoto: !photo.startsWith('/api/') && !photo.startsWith('data:image/') && !photo.startsWith('http'),
      missingAdmission: !admission,
      missingPen: !pen,
    };
  }

  private async loadStudentContext(id: string): Promise<{
    data: Record<string, unknown>;
    label: string;
    photoMissing: boolean;
  }> {
    const student = await firstValueFrom(this.api.get<any>(`/api/student/students/${id}`));
    const answers = { ...((student?.answers ?? {}) as Record<string, unknown>) };
    const admission = await this.fillBlankFromAdmission(answers, this.text(student?.sourceApplicationId));
    const name = this.text(answers['fullName'] || answers['studentName']);
    const admissionNo = this.text(student?.admissionNo || answers['admissionNo']);
    const card = this.idCardStudent(answers, admissionNo, name);
    const classSection = this.classDisplay(answers).classSection;
    const fatherName =
      this.text(answers['fatherName'] || answers['parentName'] || answers['guardianName']) ||
      this.guardianName(answers, 'Father') ||
      this.primaryGuardianName(answers);
    const photoDirectUrl = await this.resolveStudentPhoto(this.text(student?.id || id), answers, admission);
    const studentMap: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(answers)) {
      if (typeof value === 'string' && (value.startsWith('data:') || value === 'on-file')) {
        continue;
      }
      studentMap[key] = value;
    }
    studentMap['id'] = student?.id || id;
    studentMap['name'] = name;
    studentMap['fullName'] = name;
    studentMap['studentName'] = name;
    studentMap['admissionNo'] = card.admissionNo;
    studentMap['grade'] = card.grade;
    studentMap['section'] = card.section;
    studentMap['classSection'] = classSection;
    studentMap['classApplied'] = classSection;
    studentMap['fatherName'] = fatherName;
    studentMap['guardianName'] = fatherName;
    studentMap['guardianFullName'] = fatherName;
    studentMap['pen'] = card.pen;
    studentMap['penNumber'] = card.pen;
    studentMap['apaarId'] = card.apaarId;
    studentMap['schoolStudentId'] = this.text(answers['schoolStudentId']);
    studentMap['dob'] = card.dob;
    studentMap['dateOfBirth'] = card.dob;
    studentMap['bloodGroup'] = card.bloodGroup;
    studentMap['mobileNo'] = card.mobileNo;
    studentMap['mobile'] = card.mobileNo;
    studentMap['emergencyNo'] = card.emergencyNo;
    studentMap['emergencyContact'] = card.emergencyNo;
    studentMap['transportMode'] = this.transportLabel(answers);
    const rollNo = this.text(answers['rollNo']);
    studentMap['rollNo'] = rollNo;
    studentMap['rollLine'] = rollNo
      ? `Roll  ${rollNo}  ·  ${admissionNo}`
      : `Adm  ${admissionNo}`;
    studentMap['photoDirectUrl'] = photoDirectUrl;
    studentMap['photoBase64'] = photoDirectUrl;
    studentMap['photoUrl'] = photoDirectUrl;
    return {
      data: {
        ...this.samplePreviewData,
        student: studentMap,
        context: this.cardPreviewContext(student),
      },
      label: [name, admissionNo, classSection].filter(Boolean).join(' · '),
      photoMissing: !photoDirectUrl,
    };
  }

  /** Sample header dates stay on an empty preview. A selected student uses today's issue date. */
  private cardPreviewContext(student: any): Record<string, unknown> {
    const context: Record<string, unknown> = {
      ...(((this.samplePreviewData['context'] as Record<string, unknown>) ?? {})),
    };
    const sessionId = this.text(student?.academicSessionId);
    const session = this.sessions.find((item) => item.id === sessionId);
    if (session?.label) {
      context['sessionLabel'] = session.label;
    } else if (/^\d{4}-\d{2}$/.test(sessionId)) {
      const start = Number(sessionId.slice(0, 4));
      context['sessionLabel'] = `${start}-${start + 1}`;
    } else if (sessionId) {
      context['sessionLabel'] = sessionId;
    }
    const branchId = this.text(student?.branchId);
    if (branchId && !/^[0-9a-f-]{16,}$/i.test(branchId)) {
      context['branchName'] = this.humanizeId(branchId);
    }
    context['issuedAt'] = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(new Date());
    // Match IdCardIssueDates: parse YYYY-YY / YYYY-YYYY from session id or label (not only YYYY-YYYY).
    const expiresAt =
      this.sessionEndLabel(sessionId) || this.sessionEndLabel(this.text(context['sessionLabel']));
    if (expiresAt) {
      context['expiresAt'] = expiresAt;
    }
    return context;
  }

  /** Academic-session end label "31 Mar YYYY" — mirrors server IdCardIssueDates.sessionEndLabel. */
  private sessionEndLabel(sessionKey: string): string {
    const endYear = this.sessionEndYear(sessionKey);
    if (endYear == null) {
      return '';
    }
    return `31 Mar ${endYear}`;
  }

  private sessionEndYear(sessionKey: string): number | null {
    const value = this.text(sessionKey);
    if (!value) {
      return null;
    }
    if (/^\d{4}-\d{2}$/.test(value)) {
      return Number(value.slice(0, 4)) + 1;
    }
    if (/^\d{4}-\d{4}$/.test(value)) {
      return Number(value.slice(5, 9));
    }
    if (/^\d{4}\/\d{2}$/.test(value)) {
      return Number(value.slice(0, 4)) + 1;
    }
    if (/^\d{4}\/\d{4}$/.test(value)) {
      return Number(value.slice(5, 9));
    }
    const labeled = value.match(/^(\d{4})\s*[-/]\s*(\d{2}|\d{4})\b/);
    if (labeled) {
      const end = labeled[2];
      return end.length === 2 ? Number(labeled[1]) + 1 : Number(end);
    }
    return null;
  }

  private humanizeId(raw: string): string {
    return raw
      .replace(/[_-]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }

  /** Copy admission answers into blank student fields. A saved student value is left as-is. */
  private async fillBlankFromAdmission(
    answers: Record<string, unknown>,
    applicationId: string,
  ): Promise<Record<string, unknown>> {
    if (!applicationId) {
      return {};
    }
    try {
      const app = await firstValueFrom(
        this.api.get<any>(`/api/admission/applications/${applicationId}`).pipe(
          timeout(8000),
          catchError(() => of(null)),
        ),
      );
      const source = (app?.answers ?? {}) as Record<string, unknown>;
      for (const [key, value] of Object.entries(source)) {
        if (value == null || typeof value === 'object') {
          continue;
        }
        if (!this.blankDash(this.text(answers[key])) && this.blankDash(this.text(value))) {
          answers[key] = value;
        }
      }
      if (!this.blankDash(this.text(answers['dateOfBirth'])) && this.blankDash(this.text(answers['dob']))) {
        answers['dateOfBirth'] = answers['dob'];
      }
      if (!this.blankDash(this.text(answers['dob'])) && this.blankDash(this.text(answers['dateOfBirth']))) {
        answers['dob'] = answers['dateOfBirth'];
      }
      return source;
    } catch {
      return {};
    }
  }

  /**
   * Same photo the student profile uses: vault attachment first, then any image stored on the
   * student or the admission form. Preview and PDF both receive the resulting data URL.
   */
  private async resolveStudentPhoto(
    studentId: string,
    answers: Record<string, unknown>,
    admission: Record<string, unknown>,
  ): Promise<string> {
    const vaultUrl = studentId ? await this.vaultPhotoUrl(studentId) : '';
    let dataUrl = '';
    if (vaultUrl) {
      try {
        dataUrl = await this.photoDataUrl(vaultUrl);
      } catch {
        dataUrl = '';
      }
    }
    if (!dataUrl) {
      for (const ref of this.photoRefs(answers, admission)) {
        try {
          dataUrl = await this.photoDataUrl(ref);
        } catch {
          dataUrl = '';
        }
        if (dataUrl) {
          break;
        }
      }
    }
    if (dataUrl.startsWith('data:image/') && dataUrl.length > 700_000) {
      dataUrl = await this.shrinkDataUrl(dataUrl);
    }
    if (dataUrl.startsWith('data:image/') && studentId && !vaultUrl) {
      await this.storeVaultPhoto(studentId, dataUrl);
    }
    return dataUrl;
  }

  private photoRefs(
    answers: Record<string, unknown>,
    admission: Record<string, unknown>,
  ): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const push = (raw: unknown) => {
      const value = this.text(raw);
      if (!value || value === 'on-file' || seen.has(value)) {
        return;
      }
      seen.add(value);
      out.push(value);
    };
    for (const bag of [answers, admission]) {
      push(bag['photoUrl']);
      push(bag['photo']);
      const attachmentId = this.text(bag['studentPhoto']);
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attachmentId)) {
        push(`/api/student/attachments/${attachmentId}/content`);
      }
      for (const value of Object.values(bag)) {
        if (typeof value === 'string' && value.startsWith('data:image/')) {
          push(value);
        }
      }
    }
    return out;
  }

  private async vaultPhotoUrl(studentId: string): Promise<string> {
    try {
      const rows = await firstValueFrom(
        this.api.get<Array<{ attachmentType?: string; contentUrl?: string }>>(
          `/api/student/students/${studentId}/attachments`,
        ),
      );
      const photo = (rows ?? []).find(
        (row) => row.attachmentType === 'STUDENT_PHOTO' && !!row.contentUrl,
      );
      return photo?.contentUrl ? String(photo.contentUrl) : '';
    } catch {
      return '';
    }
  }

  private async storeVaultPhoto(studentId: string, dataUrl: string): Promise<void> {
    try {
      const payload = dataUrl.length > 700_000 ? await this.shrinkDataUrl(dataUrl) : dataUrl;
      if (!payload.startsWith('data:image/') || payload.length > 700_000) {
        return;
      }
      await firstValueFrom(
        this.api.post(`/api/student/students/${studentId}/attachments`, {
          type: 'STUDENT_PHOTO',
          fileName: 'student-photo.jpg',
          contentType: 'image/jpeg',
          contentBase64: payload,
        }),
      );
    } catch {
      // The card still renders the data URL when the vault write is rejected.
    }
  }

  private shrinkDataUrl(dataUrl: string): Promise<string> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 800;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => resolve('');
      img.src = dataUrl;
    });
  }

  private async photoDataUrl(raw: string): Promise<string> {
    const value = raw.trim();
    if (!value || value === 'on-file') {
      return '';
    }
    if (value.startsWith('data:image/')) {
      return value;
    }
    let path = value;
    if (value.startsWith('http://') || value.startsWith('https://')) {
      try {
        const url = new URL(value);
        path = `${url.pathname}${url.search}`;
      } catch {
        return '';
      }
    }
    if (!path.startsWith('/api/')) {
      return '';
    }
    const blob = await firstValueFrom(this.api.getBlob(path));
    if (!blob.type.startsWith('image/')) {
      return '';
    }
    return await this.blobToDataUrl(blob);
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  private loadCatalogs(): void {
    this.catalogsBusy = true;
    this.catalogError = '';
    this.catalogNote = '';
    this.classes = [];
    this.sections = [];
    this.filterClassId = '';
    this.filterSectionId = '';
    forkJoin({
      classes: this.api.get<any[]>('/api/academic/classes').pipe(catchError(() => of(null))),
      sections: this.api.get<any[]>('/api/academic/sections').pipe(catchError(() => of(null))),
      sessions: this.api.get<any[]>('/api/student/lifecycle/sessions').pipe(catchError(() => of([] as any[]))),
      studentClasses: this.api
        .get<{ classes?: StudentClassGroup[] }>('/api/student/directory/class-options')
        .pipe(catchError(() => of(null))),
    }).subscribe({
      next: (result) => {
        this.catalogsBusy = false;
        this.applyCatalog(result.classes ?? [], result.sections ?? [], result.studentClasses?.classes ?? []);
        this.sessions = (result.sessions ?? []).map((row) => ({
          id: String(row.academicSessionId || row.definitionKey || row.id || ''),
          label: String(row.name || row.label || row.definitionKey || 'Session'),
        }));
        if (result.classes === null && result.studentClasses === null) {
          this.catalogError = 'Could not load classes and sections.';
        } else if (!this.classes.length) {
          this.catalogNote = 'No classes are configured for this campus and session.';
        }
      },
      error: () => {
        this.catalogsBusy = false;
        this.classes = [];
        this.sections = [];
        this.catalogError = 'Could not load classes and sections.';
      },
    });
  }

  private applyCatalog(academicClasses: any[], academicSections: any[], studentGroups: StudentClassGroup[]): void {
    const classes: ClassOption[] = [];
    const sections: SectionOption[] = [];
    const classByKey = new Map<string, ClassOption>();
    const sortedAcademic = [...(academicClasses ?? [])].sort(
      (a, b) => Number(a?.sequenceNo ?? 9999) - Number(b?.sequenceNo ?? 9999),
    );
    for (const row of sortedAcademic) {
      const name = String(row?.name || row?.label || '').trim();
      if (!name || !row?.id) {
        continue;
      }
      const option: ClassOption = {
        id: String(row.id),
        name,
        matchLike: `${this.likeLiteral(name)}%`,
        sequenceNo: Number(row.sequenceNo ?? 9999),
      };
      classes.push(option);
      classByKey.set(this.compact(name), option);
    }
    for (const row of academicSections ?? []) {
      const classId = String(row?.classId || '');
      const name = String(row?.name || '').trim();
      const studentLabel = String(row?.studentLabel || '').trim();
      if (!row?.id || !classId) {
        continue;
      }
      const klass = classes.find((item) => item.id === classId);
      const match = this.sectionMatch(klass?.name || '', name, studentLabel);
      sections.push({
        id: String(row.id),
        classId,
        name: name || studentLabel || this.terminology.term('section'),
        studentLabel: studentLabel || match,
        matchLike: this.likeLiteral(match),
      });
    }
    for (const group of studentGroups ?? []) {
      const name = String(group?.name || '').trim();
      if (!name) {
        continue;
      }
      const key = this.compact(name);
      let klass = classByKey.get(key);
      if (!klass) {
        klass = {
          id: `student:${key}`,
          name,
          matchLike: `${this.likeLiteral(name)}%`,
        };
        classes.push(klass);
        classByKey.set(key, klass);
      }
      for (const section of group.sections ?? []) {
        const sectionName = String(section?.name || '').trim();
        const label = String(section?.label || '').trim();
        if (!sectionName && !label) {
          continue;
        }
        const existing = sections.find(
          (item) => item.classId === klass!.id && this.compact(item.name) === this.compact(sectionName || label),
        );
        if (existing) {
          if (label) {
            existing.matchLike = this.likeLiteral(label);
            existing.studentLabel = label;
          }
          continue;
        }
        const stored = label || `${klass.name}-${sectionName}`;
        sections.push({
          id: `student:${this.compact(stored)}`,
          classId: klass.id,
          name: sectionName || label,
          studentLabel: stored,
          matchLike: this.likeLiteral(stored),
        });
      }
    }
    this.classes = classes;
    this.sections = sections;
    if (this.filterClassId && !classes.some((item) => item.id === this.filterClassId)) {
      this.filterClassId = '';
      this.filterSectionId = '';
    }
    if (this.filterSectionId && !sections.some((item) => item.id === this.filterSectionId)) {
      this.filterSectionId = '';
    }
    if (this.bulkClassId && !classes.some((item) => item.id === this.bulkClassId)) {
      this.bulkClassId = '';
      this.bulkSectionId = '';
    }
    if (this.bulkSectionId && !sections.some((item) => item.id === this.bulkSectionId)) {
      this.bulkSectionId = '';
    }
  }

  private sectionMatch(className: string, sectionName: string, studentLabel: string): string {
    if (studentLabel && this.compact(studentLabel) !== this.compact(sectionName)) {
      return studentLabel;
    }
    if (className && sectionName) {
      return `${className}-${sectionName}`;
    }
    return studentLabel || sectionName;
  }

  private compact(value: string): string {
    return value.toLowerCase().replace(/[\s-]/g, '');
  }

  private likeLiteral(value: string): string {
    return value.replace(/[\\%_]/g, '');
  }

  private text(value: unknown): string {
    return value == null ? '' : String(value).trim();
  }
}
