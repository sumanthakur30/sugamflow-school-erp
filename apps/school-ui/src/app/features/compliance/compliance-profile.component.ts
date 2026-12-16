import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  SettingsContextBarComponent,
  SettingsErrorStateComponent,
  SettingsLoadingStateComponent,
  SettingsSaveBarComponent,
} from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { changedFormKeys, screenScopeHint } from '../settings-centre/settings-screen';
import {
  BoardDefinition,
  ComplianceApiService,
  ComplianceProfile,
  ComplianceTemplate,
} from './compliance-api.service';
import { ComplianceSubnavComponent } from './compliance-subnav.component';

@Component({
  selector: 'sf-compliance-profile',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    ComplianceSubnavComponent,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsErrorStateComponent,
    SettingsLoadingStateComponent,
    SettingsSaveBarComponent,
  ],
  styleUrls: ['../../shared/admin-page.scss'],
  template: `
    <section class="page">
      <sf-page-header
        title="School compliance profile"
        subtitle="Board pack, affiliation, UDISE+, principal and trust details for submissions."
        [breadcrumbs]="breadcrumbs"
      />
      <sf-compliance-subnav />

      <sf-settings-context-bar
        [organisation]="ctx.organisationName()"
        [campus]="ctx.campusLabel()"
        [session]="ctx.sessionLabel()"
        [hint]="scopeHint()"
      />

      @if (loading()) {
        <sf-settings-loading-state />
      } @else if (loadError()) {
        <sf-settings-error-state [message]="loadError()" />
        <p><button type="button" class="btn" (click)="reload()">Try again</button></p>
      } @else {
      <div class="panel">
        <form class="grid" [formGroup]="form" (ngSubmit)="save()">
          <div class="grid two">
            <label>
              <span class="field-title">Board</span>
              <select formControlName="boardCode" (change)="onBoardChange()">
                @for (b of boards; track b.code) {
                  <option [value]="b.code">{{ b.name }} ({{ b.code }})</option>
                }
                @if (!boards.length) {
                  <option value="CBSE">CBSE</option>
                  <option value="ICSE">ICSE</option>
                  <option value="STATE">State</option>
                }
              </select>
            </label>
            <label>
              <span class="field-title">Active pack</span>
              <select formControlName="activePackKey">
                @for (p of packsForBoard; track p.packKey) {
                  <option [value]="p.packKey">{{ p.packKey }} — {{ p.title }}</option>
                }
              </select>
            </label>
          </div>
          <div class="grid two">
            <label>
              <span class="field-title">School name</span>
              <input formControlName="schoolName" maxlength="255" />
            </label>
            <label>
              <span class="field-title">Affiliation number</span>
              <input formControlName="affiliationNumber" maxlength="80" />
            </label>
          </div>
          <div class="grid two">
            <label>
              <span class="field-title">School code</span>
              <input formControlName="schoolCode" maxlength="80" />
            </label>
            <label>
              <span class="field-title">UDISE+</span>
              <input formControlName="udisePlus" maxlength="80" />
            </label>
          </div>
          <div class="grid two">
            <label>
              <span class="field-title">DISE code</span>
              <input formControlName="diseCode" maxlength="80" />
            </label>
            <span></span>
          </div>
          <label>
            <span class="field-title">Address</span>
            <textarea formControlName="addressLine" rows="2"></textarea>
          </label>
          <div class="grid two">
            <label>
              <span class="field-title">City</span>
              <input formControlName="city" />
            </label>
            <label>
              <span class="field-title">State / PIN</span>
              <div class="grid two">
                <input formControlName="stateCode" placeholder="State" />
                <input formControlName="pincode" placeholder="PIN" />
              </div>
            </label>
          </div>
          <div class="grid two">
            <label>
              <span class="field-title">Principal name</span>
              <input formControlName="principalName" />
            </label>
            <label>
              <span class="field-title">Principal mobile</span>
              <input formControlName="principalMobile" />
            </label>
          </div>
          <div class="grid two">
            <label>
              <span class="field-title">Principal email</span>
              <input formControlName="principalEmail" type="email" />
            </label>
            <label>
              <span class="field-title">School email</span>
              <input formControlName="schoolEmail" type="email" />
            </label>
          </div>
          <div class="grid two">
            <label>
              <span class="field-title">Trust / society</span>
              <input formControlName="trustSocietyName" />
            </label>
            <label>
              <span class="field-title">School phone</span>
              <input formControlName="schoolPhone" />
            </label>
          </div>
          <label>
            <span class="field-title">Recognition details</span>
            <textarea formControlName="recognitionDetails" rows="2"></textarea>
          </label>
          <p class="muted"><a routerLink="/admin/compliance">Back to dashboard</a></p>
        </form>
      </div>
      <sf-settings-save-bar
        [unsavedCount]="unsavedCount()"
        [saving]="saving()"
        [hasErrors]="form.invalid"
        [saveError]="saveError()"
        [saveMessage]="unsavedCount() ? '' : saveMessage()"
        [showReset]="false"
        (save)="save()"
        (cancel)="discard()"
      />
      }
    </section>
  `,
})
export class ComplianceProfileComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ComplianceApiService);
  private readonly fb = inject(FormBuilder);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Compliance', link: '/admin/compliance' },
    { label: 'School profile' },
  ];

  loading = signal(true);
  loadError = signal('');
  saving = signal(false);
  saveError = signal('');
  saveMessage = signal('');
  private stored: Record<string, string> = {};
  boards: BoardDefinition[] = [];
  packs: ComplianceTemplate[] = [];

  form = this.fb.nonNullable.group({
    boardCode: ['CBSE', Validators.required],
    activePackKey: ['CBSE-2026.1', Validators.required],
    schoolName: [''],
    affiliationNumber: [''],
    schoolCode: [''],
    udisePlus: [''],
    diseCode: [''],
    addressLine: [''],
    city: [''],
    stateCode: [''],
    pincode: [''],
    principalName: [''],
    principalMobile: [''],
    principalEmail: [''],
    schoolPhone: [''],
    schoolEmail: [''],
    bankAccountName: [''],
    bankAccountNumber: [''],
    bankIfsc: [''],
    trustSocietyName: [''],
    recognitionDetails: [''],
    infrastructureNotes: [''],
  });

  get packsForBoard(): ComplianceTemplate[] {
    const board = this.form.controls.boardCode.value;
    return this.packs.filter((p) => p.boardCode === board);
  }

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.listBoards().subscribe({
      next: (rows) => (this.boards = rows || []),
      error: () => (this.boards = []),
    });
    this.api.listPublishedPacks().subscribe({
      next: (rows) => {
        this.packs = rows || [];
        this.loadProfile();
      },
      error: () => {
        this.packs = [];
        this.loadProfile();
      },
    });
  }

  private loadProfile(): void {
    this.api.getProfile().subscribe({
      next: (p) => {
        this.patch(p);
        this.stored = this.fromProfile(p);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.error?.message || 'Could not load the compliance profile.');
      },
    });
  }

  unsavedCount(): number {
    return changedFormKeys(this.stored, this.form.getRawValue()).length;
  }

  hasUnsavedChanges(): boolean {
    return !this.loading() && !this.loadError() && this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('board-profile', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  discard(): void {
    this.form.reset(this.stored);
    this.saveError.set('');
    this.saveMessage.set('');
  }

  onBoardChange(): void {
    this.ensurePackForBoard();
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    this.api.saveProfile(this.form.getRawValue() as ComplianceProfile).subscribe({
      next: (p) => {
        this.saving.set(false);
        this.patch(p);
        this.stored = this.fromProfile(p);
        this.form.reset(this.stored);
        this.saveMessage.set(`Saved · ${p.boardCode} / ${p.activePackKey || '—'} · completeness ${p.profileCompletenessPercent ?? 0}%`);
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err?.error?.message || 'Not saved. Try again.');
      },
    });
  }

  private ensurePackForBoard(): void {
    const board = this.form.controls.boardCode.value;
    const current = this.form.controls.activePackKey.value;
    const forBoard = this.packs.filter((p) => p.boardCode === board);
    if (!forBoard.length) {
      this.form.controls.activePackKey.setValue(`${board}-2026.1`);
      return;
    }
    if (!forBoard.some((p) => p.packKey === current)) {
      this.form.controls.activePackKey.setValue(forBoard[0].packKey);
    }
  }

  private patch(p: ComplianceProfile): void {
    this.form.patchValue(this.fromProfile(p));
    this.ensurePackForBoard();
  }

  private fromProfile(p: ComplianceProfile): Record<string, string> {
    return {
      boardCode: p.boardCode || 'CBSE',
      activePackKey: p.activePackKey || `${p.boardCode || 'CBSE'}-2026.1`,
      schoolName: p.schoolName || '',
      affiliationNumber: p.affiliationNumber || '',
      schoolCode: p.schoolCode || '',
      udisePlus: p.udisePlus || '',
      diseCode: p.diseCode || '',
      addressLine: p.addressLine || '',
      city: p.city || '',
      stateCode: p.stateCode || '',
      pincode: p.pincode || '',
      principalName: p.principalName || '',
      principalMobile: p.principalMobile || '',
      principalEmail: p.principalEmail || '',
      schoolPhone: p.schoolPhone || '',
      schoolEmail: p.schoolEmail || '',
      bankAccountName: p.bankAccountName || '',
      bankAccountNumber: p.bankAccountNumber || '',
      bankIfsc: p.bankIfsc || '',
      trustSocietyName: p.trustSocietyName || '',
      recognitionDetails: p.recognitionDetails || '',
      infrastructureNotes: p.infrastructureNotes || '',
    };
  }
}
