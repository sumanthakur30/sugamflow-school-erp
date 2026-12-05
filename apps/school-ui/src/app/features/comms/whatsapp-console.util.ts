export type WhatsAppView = 'overview' | 'templates' | 'automations' | 'campaigns' | 'logs' | 'preview';

export type WhatsAppSummary = {
  templates?: number;
  automationsOn?: number;
  automations?: number;
  campaigns?: number;
  logsSent?: number;
  logsFailed?: number;
  logs?: number;
};

export type WhatsAppTemplate = {
  id?: string;
  name?: string;
  event?: string;
  intent?: string;
  channels?: string[];
  enabled?: boolean;
  subject?: string;
  body?: string;
  source?: string;
  organizationId?: string;
};

export type WhatsAppAutomation = {
  event?: string;
  enabled?: boolean;
  channels?: string[];
  templateCount?: number;
  source?: string;
  whatsappEnabled?: boolean;
};

export type WhatsAppCampaign = {
  id?: string;
  title?: string;
  body?: string;
  channel?: string;
  audience?: string;
  status?: string;
  createdAt?: string;
  delivery?: unknown;
};

export type WhatsAppLog = {
  id?: string;
  announcementId?: string;
  channel?: string;
  recipient?: string;
  guardianName?: string;
  subject?: string;
  status?: string;
  attempts?: number;
  lastError?: string;
  sentAt?: string | null;
  createdAt?: string | null;
};

export type WhatsAppPreview = {
  event?: string;
  intent?: string;
  subject?: string;
  rendered?: string;
  resolved?: boolean;
  dryRun?: boolean;
  sent?: boolean;
  channel?: string;
  note?: string;
  channels?: string[];
};

export type WhatsAppDesk = {
  featureEnabled?: boolean;
  channel?: string;
  deliveryNote?: string;
  dryRunOnlyPreview?: boolean;
  emptyHint?: string | null;
  summary?: WhatsAppSummary;
  templates?: WhatsAppTemplate[];
  automations?: WhatsAppAutomation[];
  campaigns?: WhatsAppCampaign[];
  logs?: WhatsAppLog[];
  audiences?: string[];
  events?: string[];
};

export function statusClass(status: string | null | undefined): string {
  switch ((status || '').toUpperCase()) {
    case 'SENT':
      return 'pill ok';
    case 'QUEUED':
    case 'PENDING':
      return 'pill info';
    case 'FAILED':
    case 'PARTIAL_FAILED':
      return 'pill danger';
    default:
      return 'pill';
  }
}

export function formatWhen(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function channelsLabel(channels: string[] | null | undefined): string {
  if (!channels?.length) return '—';
  return channels.join(', ');
}

export function filterTemplates(
  rows: WhatsAppTemplate[],
  q: string,
  eventFilter: string,
): WhatsAppTemplate[] {
  const needle = q.trim().toLowerCase();
  const event = eventFilter.trim().toUpperCase();
  return rows.filter((row) => {
    if (event && String(row.event || '').toUpperCase() !== event) return false;
    if (!needle) return true;
    const hay = [row.name, row.id, row.event, row.intent, row.subject, row.body]
      .map((v) => String(v || '').toLowerCase())
      .join(' ');
    return hay.includes(needle);
  });
}

export function filterAutomations(
  rows: WhatsAppAutomation[],
  onlyOn: boolean,
  q: string,
): WhatsAppAutomation[] {
  const needle = q.trim().toLowerCase();
  return rows.filter((row) => {
    if (onlyOn && !row.whatsappEnabled) return false;
    if (!needle) return true;
    return String(row.event || '')
      .toLowerCase()
      .includes(needle);
  });
}

export function filterCampaigns(
  rows: WhatsAppCampaign[],
  status: string,
  q: string,
): WhatsAppCampaign[] {
  const needle = q.trim().toLowerCase();
  const st = status.trim().toUpperCase();
  return rows.filter((row) => {
    if (st && String(row.status || '').toUpperCase() !== st) return false;
    if (!needle) return true;
    const hay = [row.title, row.body, row.audience, row.status]
      .map((v) => String(v || '').toLowerCase())
      .join(' ');
    return hay.includes(needle);
  });
}

export function filterLogs(rows: WhatsAppLog[], status: string, q: string): WhatsAppLog[] {
  const needle = q.trim().toLowerCase();
  const st = status.trim().toUpperCase();
  return rows.filter((row) => {
    if (st && String(row.status || '').toUpperCase() !== st) return false;
    if (!needle) return true;
    const hay = [row.recipient, row.guardianName, row.subject, row.lastError, row.status]
      .map((v) => String(v || '').toLowerCase())
      .join(' ');
    return hay.includes(needle);
  });
}

export function campaignDraftValid(title: string, body: string): boolean {
  return title.trim().length > 0 && body.trim().length > 0;
}

/** Toggle WhatsApp in a channel list while keeping IN_APP when anything is on. */
export function withWhatsAppChannel(channels: string[], enabled: boolean): string[] {
  const set = new Set(
    (channels || [])
      .map((c) => String(c || '').trim().toUpperCase())
      .filter(Boolean),
  );
  if (enabled) {
    set.add('WHATSAPP');
  } else {
    set.delete('WHATSAPP');
  }
  if (set.size > 0) {
    set.add('IN_APP');
  } else {
    set.add('IN_APP');
  }
  return Array.from(set);
}
