import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SfColumn, SfDataTableComponent } from '../../shared/ui';
import { ApiService } from '../../core/api.service';
import { StudentsWorkspaceComponent } from '../students/students-workspace.component';

type UdiseColumn = { key: string; label: string; selected: boolean };
type ExportAuditRow = {
  id: string;
  exportKind: string;
  includesAadhaar: boolean;
  rowCount: number;
  actorRole: string;
  createdAt: string;
};

@Component({
  selector: 'sf-udise-export',
  standalone: true,
  imports: [CommonModule, SfDataTableComponent, StudentsWorkspaceComponent],
  styleUrls: ['../../shared/admin-page.scss'],
  styles: [
    `
      .page-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
      }
      a.secondary {
        display: inline-flex;
        align-items: center;
        min-height: 2.25rem;
        padding: 0.4rem 0.85rem;
        border-radius: 8px;
        background: #fff;
        border: 1px solid var(--sf-border, #dce4df);
        color: var(--sf-text, #26352e);
        text-decoration: none;
        white-space: nowrap;
      }
    `,
  ],
  templateUrl: './udise-export.component.html',
})
export class UdiseExportComponent implements OnInit {
  private readonly api = inject(ApiService);

  loading = true;
  saving = false;
  error = '';
  statusMsg = '';
  usingDefaults = true;
  columns: UdiseColumn[] = [];
  exports: ExportAuditRow[] = [];
  readonly exportColumns: SfColumn[] = [
    { key: 'createdAt', label: 'When' },
    { key: 'exportKind', label: 'Export' },
    { key: 'rowCount', label: 'Rows' },
    { key: 'includesAadhaar', label: 'Aadhaar', format: (r) => (r.includesAadhaar ? 'Included' : 'Not included') },
    { key: 'actorRole', label: 'Role' },
  ];

  ngOnInit(): void {
    this.loadExports();
    this.api.get<{ columns: UdiseColumn[]; usingDefaults: boolean }>('/api/student/directory/udise-setting').subscribe({
      next: (res) => {
        this.columns = res?.columns ?? [];
        this.usingDefaults = !!res?.usingDefaults;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message ?? 'Could not load UDISE+ columns';
      },
    });
  }

  loadExports(): void {
    this.api.get<ExportAuditRow[]>('/api/student/directory/export-audit').subscribe({
      next: (rows) => {
        this.exports = Array.isArray(rows) ? rows : [];
      },
      error: () => {
        this.exports = [];
      },
    });
  }

  get allSelected(): boolean {
    return this.columns.length > 0 && this.columns.every((c) => c.selected);
  }

  toggle(column: UdiseColumn, checked: boolean): void {
    column.selected = checked;
  }

  toggleAll(checked: boolean): void {
    for (const column of this.columns) {
      column.selected = checked;
    }
  }

  useOfficial(): void {
    this.toggleAll(true);
    this.save();
  }

  save(): void {
    const keys = this.columns.filter((c) => c.selected).map((c) => c.key);
    if (!keys.length) {
      this.error = 'Select at least one column.';
      return;
    }
    this.saving = true;
    this.error = '';
    this.statusMsg = '';
    this.api.put<{ columns: UdiseColumn[]; usingDefaults: boolean }>('/api/student/directory/udise-setting', { keys }).subscribe({
      next: (res) => {
        this.columns = res?.columns ?? this.columns;
        this.usingDefaults = !!res?.usingDefaults;
        this.saving = false;
        this.statusMsg = 'UDISE+ columns saved. Download the file from Student Directory.';
      },
      error: (err) => {
        this.saving = false;
        this.error = err?.error?.message ?? 'Could not save UDISE+ columns';
      },
    });
  }
}
