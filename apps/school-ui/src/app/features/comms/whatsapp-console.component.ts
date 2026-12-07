import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import {
  SfErrorBannerComponent,
  SfPageHeaderComponent,
  SfSkeletonComponent,
  mapHttpError,
  type SfHttpErrorView,
} from '../../shared/ui';
import {
  WhatsAppAutomation,
  WhatsAppCampaign,
  WhatsAppDesk,
  WhatsAppLog,
  WhatsAppPreview,
  WhatsAppSummary,
  WhatsAppTemplate,
  WhatsAppView,
  campaignDraftValid,
  channelsLabel,
  filterAutomations,
  filterCampaigns,
  filterLogs,
  filterTemplates,
  formatWhen,
  statusClass,
  withWhatsAppChannel,
} from './whatsapp-console.util';
import { CommsWorkspaceComponent } from './comms-workspace.component';

@Component({
  selector: 'sf-whatsapp-console',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SfSkeletonComponent,
    SfErrorBannerComponent,
    CommsWorkspaceComponent,
  ],
  templateUrl: './whatsapp-console.component.html',
  styleUrls: ['../../shared/admin-page.scss', './whatsapp-console.component.scss'],
})
export class WhatsAppConsoleComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Communication', link: '/admin/comms' },
    { label: 'WhatsApp' },
  ];

  readonly statusClass = statusClass;
  readonly formatWhen = formatWhen;
  readonly channelsLabel = channelsLabel;

  loading = signal(true);
  busy = signal(false);
  error = signal<SfHttpErrorView | null>(null);
  statusMsg = signal('');

  view: WhatsAppView = 'overview';
  featureEnabled = true;
  deliveryNote = '';
  emptyHint = '';
  summary: WhatsAppSummary | null = null;

  templates: WhatsAppTemplate[] = [];
  automations: WhatsAppAutomation[] = [];
  campaigns: WhatsAppCampaign[] = [];
  logs: WhatsAppLog[] = [];
  audiences: string[] = ['PRIMARY_PARENTS', 'PARENTS', 'ALL_ACTIVE'];
  events: string[] = [];

  templateQ = '';
  templateEvent = '';
  automationQ = '';
  automationOnlyOn = false;
  campaignQ = '';
  campaignStatus = '';
  logQ = '';
  logStatus = '';

  draftTitle = '';
  draftBody = '';
  draftAudience = 'PRIMARY_PARENTS';

  previewEvent = 'FEES';
  previewIntent = 'FEE_APPROVED';
  previewStudent = 'Sample Student';
  previewGuardian = 'Sample Guardian';
  previewResult: WhatsAppPreview | null = null;

  ngOnInit(): void {
    this.reload();
  }

  selectView(view: WhatsAppView): void {
    this.view = view;
    this.error.set(null);
  }

  get filteredTemplates(): WhatsAppTemplate[] {
    return filterTemplates(this.templates, this.templateQ, this.templateEvent);
  }

  get filteredAutomations(): WhatsAppAutomation[] {
    return filterAutomations(this.automations, this.automationOnlyOn, this.automationQ);
  }

  get filteredCampaigns(): WhatsAppCampaign[] {
    return filterCampaigns(this.campaigns, this.campaignStatus, this.campaignQ);
  }

  get filteredLogs(): WhatsAppLog[] {
    return filterLogs(this.logs, this.logStatus, this.logQ);
  }

  get canPublishCampaign(): boolean {
    return campaignDraftValid(this.draftTitle, this.draftBody) && !this.busy();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.statusMsg.set('');
    this.api.get<WhatsAppDesk>('/api/school/notification-config/whatsapp/bootstrap').subscribe({
      next: (desk) => {
        this.applyDesk(desk || {});
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(
          mapHttpError(
            err,
            'WhatsApp console unavailable — enable FEATURE_COMMS_HUB and ensure notification-config is healthy.',
          ),
        );
      },
    });
  }

  private applyDesk(desk: WhatsAppDesk): void {
    this.featureEnabled = desk.featureEnabled !== false;
    this.deliveryNote = desk.deliveryNote || '';
    this.emptyHint = desk.emptyHint || '';
    this.summary = desk.summary || null;
    this.templates = desk.templates || [];
    this.automations = desk.automations || [];
    this.campaigns = desk.campaigns || [];
    this.logs = desk.logs || [];
    this.audiences =
      Array.isArray(desk.audiences) && desk.audiences.length
        ? desk.audiences
        : this.audiences;
    this.events = desk.events || [];
    if (!this.previewEvent && this.events.length) {
      this.previewEvent = this.events[0];
    }
  }

  toggleAutomation(row: WhatsAppAutomation, enable: boolean): void {
    const event = String(row.event || '').trim();
    if (!event || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.statusMsg.set('');
    const channels = withWhatsAppChannel(row.channels || [], enable);
    this.api
      .put<WhatsAppAutomation>(`/api/school/notification-config/routing/${encodeURIComponent(event)}`, {
        enabled: row.enabled !== false,
        channels,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.statusMsg.set(
            enable
              ? `WhatsApp enabled for ${event}. Live sends still need a configured provider.`
              : `WhatsApp disabled for ${event}.`,
          );
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err, `Could not update ${event} routing.`));
        },
      });
  }

  publishCampaign(): void {
    if (!this.canPublishCampaign) return;
    this.busy.set(true);
    this.error.set(null);
    this.statusMsg.set('');
    this.api
      .post<WhatsAppCampaign>('/api/school/notification-config/comms/announcements', {
        title: this.draftTitle.trim(),
        body: this.draftBody.trim(),
        channel: 'WHATSAPP',
        audience: this.draftAudience,
      })
      .subscribe({
        next: (row) => {
          this.busy.set(false);
          this.draftTitle = '';
          this.draftBody = '';
          this.statusMsg.set(
            `Campaign “${row?.title || 'WhatsApp'}” queued. Delivery uses the platform WhatsApp provider (stub/Twilio).`,
          );
          this.view = 'campaigns';
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err, 'Could not queue WhatsApp campaign.'));
        },
      });
  }

  runPreview(): void {
    this.busy.set(true);
    this.error.set(null);
    this.previewResult = null;
    this.api
      .post<WhatsAppPreview>('/api/school/notification-config/whatsapp/preview', {
        event: this.previewEvent,
        intent: this.previewIntent.trim() || this.previewEvent,
        channels: ['WHATSAPP'],
        variables: {
          application: { fullName: this.previewStudent },
          payment: { studentName: this.previewStudent, feeHead: 'Tuition', amount: '1,000' },
          attendance: {
            studentName: this.previewStudent,
            admissionNo: 'ADM-DEMO',
            classSection: '5-A',
            date: '2026-03-01',
            attendanceDate: '2026-03-01',
            status: 'ABSENT',
            attendancePercent: '92',
            remark: 'Sample',
          },
          guardian: { fullName: this.previewGuardian },
          exam: {
            studentName: this.previewStudent,
            examName: 'Unit Test',
            subject: 'Maths',
            marksObtained: '18',
            maxMarks: '20',
            classSection: '5-A',
          },
          context: { organizationId: 'demo', offerLetterUrl: 'https://example.school/offer' },
        },
      })
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.previewResult = result || null;
          this.statusMsg.set(
            result?.dryRun === false
              ? 'Preview returned without dry-run flag.'
              : 'Dry-run complete. Nothing was sent to WhatsApp.',
          );
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(mapHttpError(err, 'Preview failed.'));
        },
      });
  }

  useTemplateForPreview(tpl: WhatsAppTemplate): void {
    this.previewEvent = String(tpl.event || this.previewEvent);
    this.previewIntent = String(tpl.intent || tpl.id || this.previewIntent);
    this.view = 'preview';
    this.previewResult = null;
  }
}
