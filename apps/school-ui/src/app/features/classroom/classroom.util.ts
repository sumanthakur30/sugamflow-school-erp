export type ClassroomTab =
  | 'STUDY_MATERIAL'
  | 'QUESTION'
  | 'QUIZ'
  | 'LESSON_PLAN'
  | 'CALENDAR'
  | 'GALLERY'
  | 'OFFLINE_TEST';

export type ClassroomStatus = 'PUBLISHED' | 'DRAFT' | 'CLOSED';

export const CLASSROOM_TABS: Array<{ id: ClassroomTab; label: string; hint: string }> = [
  {
    id: 'STUDY_MATERIAL',
    label: 'Study material',
    hint: 'PDFs, videos, and notes for a class section.',
  },
  {
    id: 'QUESTION',
    label: 'Question bank',
    hint: 'Reusable questions for quizzes and paper builder.',
  },
  {
    id: 'QUIZ',
    label: 'Quiz',
    hint: 'Published quizzes students can answer from portals.',
  },
  {
    id: 'LESSON_PLAN',
    label: 'Lesson plans',
    hint: 'Staff lesson outlines by subject and section.',
  },
  {
    id: 'CALENDAR',
    label: 'Calendar',
    hint: 'Class events and academic calendar notes.',
  },
  {
    id: 'GALLERY',
    label: 'Gallery',
    hint: 'Images and media shared with the class.',
  },
  {
    id: 'OFFLINE_TEST',
    label: 'Offline tests',
    hint: 'Paper tests with bulk marks import.',
  },
];

export const MEDIA_TYPES = [
  { value: 'NOTE', label: 'Note' },
  { value: 'PDF', label: 'PDF' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'IMAGE', label: 'Image' },
] as const;

export type ClassroomItem = {
  id: string;
  kind?: string;
  status?: string;
  title?: string;
  note?: string;
  payload?: Record<string, unknown> | null;
  createdAt?: string;
};

export type ClassroomResponse = {
  id: string;
  admissionNo?: string;
  studentName?: string;
  score?: number | string | null;
  status?: string;
  createdAt?: string;
  payload?: Record<string, unknown> | null;
};

export type ClassroomDraft = {
  title: string;
  note: string;
  subject: string;
  mediaType: string;
  url: string;
  eventDate: string;
  sectionId: string;
  status: ClassroomStatus;
};

export function emptyClassroomDraft(): ClassroomDraft {
  return {
    title: '',
    note: '',
    subject: '',
    mediaType: 'NOTE',
    url: '',
    eventDate: '',
    sectionId: '',
    status: 'PUBLISHED',
  };
}

export function tabMeta(tab: ClassroomTab) {
  return CLASSROOM_TABS.find((row) => row.id === tab) ?? CLASSROOM_TABS[0];
}

export function emptyHintFor(tab: ClassroomTab): string {
  switch (tab) {
    case 'STUDY_MATERIAL':
      return 'Publish a PDF, video, or note for a section. Students see published study material on their portal.';
    case 'QUESTION':
      return 'Add questions here, then use Paper builder to assemble a quiz.';
    case 'QUIZ':
      return 'Create a quiz directly, or generate one from the question bank.';
    case 'LESSON_PLAN':
      return 'Save lesson outlines by subject and section for staff planning.';
    case 'CALENDAR':
      return 'Add class events with a date so they appear on the learning calendar.';
    case 'GALLERY':
      return 'Share images or media links with the class gallery.';
    case 'OFFLINE_TEST':
      return 'Create an offline test, then import marks as CSV (admission number, marks).';
    default:
      return 'Nothing saved on this tab yet.';
  }
}

export function statusClass(status: string | null | undefined): string {
  switch (String(status || 'PUBLISHED').toUpperCase()) {
    case 'DRAFT':
      return 'draft';
    case 'CLOSED':
      return 'closed';
    default:
      return 'published';
  }
}

export function statusLabel(status: string | null | undefined): string {
  const value = String(status || 'PUBLISHED').toUpperCase();
  return value.charAt(0) + value.slice(1).toLowerCase();
}

export function payloadText(
  item: ClassroomItem | null | undefined,
  key: string,
): string {
  const payload = item?.payload;
  if (!payload || typeof payload !== 'object') return '';
  const value = payload[key];
  return value == null ? '' : String(value).trim();
}

export function itemDetail(item: ClassroomItem): string {
  return (
    payloadText(item, 'subject') ||
    payloadText(item, 'classSection') ||
    payloadText(item, 'url') ||
    payloadText(item, 'eventDate') ||
    item.note?.trim() ||
    '—'
  );
}

export function draftValid(tab: ClassroomTab, draft: ClassroomDraft): boolean {
  if (!draft.title.trim()) return false;
  if (tab === 'CALENDAR' && !draft.eventDate) return false;
  return true;
}

export function filterClassroomItems(
  items: ClassroomItem[],
  opts: { q?: string; status?: string; sectionLabel?: string },
): ClassroomItem[] {
  let rows = items;
  const q = (opts.q || '').trim().toLowerCase();
  if (q) {
    rows = rows.filter((item) => {
      const hay = [
        item.title,
        item.note,
        item.status,
        itemDetail(item),
        payloadText(item, 'subject'),
        payloadText(item, 'classSection'),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }
  if (opts.status) {
    const status = opts.status.toUpperCase();
    rows = rows.filter((item) => String(item.status || 'PUBLISHED').toUpperCase() === status);
  }
  if (opts.sectionLabel) {
    const needle = opts.sectionLabel.trim().toLowerCase();
    rows = rows.filter(
      (item) => payloadText(item, 'classSection').toLowerCase() === needle,
    );
  }
  return rows;
}

export function fmtDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
