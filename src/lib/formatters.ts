import { LOSS_REASON_LABELS, type Deal } from './types';

export { LOSS_REASON_LABELS };

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

const THAI_MONTHS_LONG = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
] as const;

function safeNumeric(value: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function parseDateSafe(input?: string | Date | null): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const trimmed = String(input).trim();
  if (!trimmed || trimmed === '-') return null;

  // Avoid UTC timezone shift on YYYY-MM-DD calendar strings
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    const localDate = new Date(year, month, day);
    if (
      localDate.getFullYear() === year &&
      localDate.getMonth() === month &&
      localDate.getDate() === day
    ) {
      return localDate;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatNumber(
  value: number,
  maximumFractionDigits = 0
): string {
  return new Intl.NumberFormat('th-TH', {
    maximumFractionDigits,
  }).format(safeNumeric(value));
}

export function formatPercent(
  value: number,
  maximumFractionDigits = 0
): string {
  const formatted = new Intl.NumberFormat('th-TH', {
    maximumFractionDigits,
  }).format(safeNumeric(value));
  return `${formatted}%`;
}

export function formatThb(value: number): string {
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
    maximumFractionDigits: 0,
  }).format(safeNumeric(value));
}

export function formatCompactThb(value: number): string {
  const safe = safeNumeric(value);
  if (safe >= 1_000_000) {
    return `฿${(safe / 1_000_000).toFixed(2)}M`;
  }
  if (safe >= 1_000) {
    return `฿${formatNumber(Math.round(safe / 1_000))}K`;
  }
  return `฿${formatNumber(safe)}`;
}

export function localTodayIsoDate(
  offsetDays = 0,
  baseDate: Date = new Date()
): string {
  const safeBase =
    baseDate instanceof Date && !Number.isNaN(baseDate.getTime())
      ? baseDate
      : new Date();
  const d = new Date(
    safeBase.getFullYear(),
    safeBase.getMonth(),
    safeBase.getDate()
  );
  if (Number.isFinite(offsetDays) && offsetDays !== 0) {
    d.setDate(d.getDate() + Math.trunc(offsetDays));
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatDuration(seconds?: number | null): string {
  if (
    seconds === null ||
    seconds === undefined ||
    typeof seconds !== 'number' ||
    !Number.isFinite(seconds) ||
    seconds < 0
  ) {
    return 'ไม่ทราบความยาว';
  }
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatThaiDate(
  iso?: string | Date | null,
  options?: { short?: boolean; includeTime?: boolean }
): string {
  const parsed = parseDateSafe(iso);
  if (!parsed) return '-';

  const useShort = options?.short !== false;
  const day = parsed.getDate();
  const monthIdx = parsed.getMonth();
  const buddhistYear = parsed.getFullYear() + 543;
  const monthLabel = useShort
    ? THAI_MONTHS_SHORT[monthIdx]
    : THAI_MONTHS_LONG[monthIdx];

  const base = `${day} ${monthLabel} ${buddhistYear}`;
  if (!options?.includeTime) return base;

  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${base} ${hh}:${mm} น.`;
}

export interface CountdownMeta {
  days: number;
  label: string;
  tone: 'overdue' | 'today' | 'upcoming' | 'none';
}

export function getCountdownMeta(
  targetOrDays?: string | number | Date | null,
  now: Date = new Date()
): CountdownMeta {
  if (targetOrDays === null || targetOrDays === undefined || targetOrDays === '') {
    return { days: 0, label: '-', tone: 'none' };
  }

  let diffDays: number;
  if (typeof targetOrDays === 'number') {
    if (!Number.isFinite(targetOrDays)) {
      return { days: 0, label: '-', tone: 'none' };
    }
    diffDays = Math.round(targetOrDays);
  } else {
    const targetDate = parseDateSafe(targetOrDays);
    if (!targetDate) {
      return { days: 0, label: '-', tone: 'none' };
    }
    const startTarget = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate()
    ).getTime();
    const startNow = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    diffDays = Math.round((startTarget - startNow) / 86_400_000);
  }

  if (diffDays === 0) {
    return { days: 0, label: 'วันนี้', tone: 'today' };
  }
  if (diffDays === 1) {
    return { days: 1, label: 'พรุ่งนี้', tone: 'upcoming' };
  }
  if (diffDays > 1) {
    return { days: diffDays, label: `อีก ${formatNumber(diffDays)} วัน`, tone: 'upcoming' };
  }
  const overdueDays = Math.abs(diffDays);
  return {
    days: diffDays,
    label: `เกินกำหนด ${formatNumber(overdueDays)} วัน`,
    tone: 'overdue',
  };
}

export function formatCountdownDays(
  targetOrDays?: string | number | Date | null,
  now: Date = new Date()
): string {
  return getCountdownMeta(targetOrDays, now).label;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function fallbackCompactDate(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

export function downloadDealIcs(deal: Deal): void {
  const dateCompact = deal.nextFollowUpDate
    ? deal.nextFollowUpDate.replace(/-/g, '')
    : fallbackCompactDate();
  const dtStart = `${dateCompact}T100000`;
  const dtEnd = `${dateCompact}T103000`;
  const uid = `${deal.id}@crystal-sales-os.local`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Crystal Sales OS//Follow-Up Calendar//TH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:Follow-up: ${deal.company} (${deal.contactName})`,
    `DESCRIPTION:Value: ${formatThb(deal.value)} | Owner: ${deal.owner} | Objection: ${deal.objection}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  downloadTextFile(
    `followup-${deal.id}.ics`,
    lines.join('\r\n'),
    'text/calendar;charset=utf-8'
  );
}

export function formatNoticeMessage(
  deal: Deal,
  channel: 'slack' | 'telegram' | 'line'
): string {
  const header =
    channel === 'slack'
      ? `*[Follow-Up Alert]* ${deal.company}`
      : channel === 'telegram'
      ? `[Follow-Up Alert] ${deal.company}`
      : `แจ้งเตือนติดตามลูกค้า: ${deal.company}`;

  return [
    header,
    `ผู้ติดต่อ: ${deal.contactName} (${deal.contactRole})`,
    `มูลค่าดีล: ${formatThb(deal.value)} | สถานะ: ${deal.temp.toUpperCase()}`,
    `กำหนดติดตาม: ${formatThaiDate(deal.nextFollowUpDate)} | ผู้ดูแล: ${deal.owner}`,
    `ข้อความแนะนำ: ${deal.nextBestActions.friendly}`,
  ].join('\n');
}

export const STAGE_LABELS: Record<Deal['stage'], string> = {
  new: 'ใหม่',
  discovery: 'สำรวจความต้องการ',
  proposal: 'เสนอราคา',
  negotiation: 'เจรจาเงื่อนไข',
  won: 'ปิดการขายแล้ว',
  lost: 'หลุดดีล',
};

export const TEMP_META: Record<
  Deal['temp'],
  { label: string; dot: string; badge: string }
> = {
  hot: {
    label: 'Hot',
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 border-rose-200/70',
  },
  warm: {
    label: 'Warm',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200/70',
  },
  cold: {
    label: 'Cold',
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-600 border-slate-200/80',
  },
};

/**
 * Escapes CSV cells per RFC 4180 and neutralizes Excel/Google Sheets
 * formula injection (=, +, -, @, tab, CR) on non-numeric strings.
 */
export function escapeCsvCell(value: string | number | undefined): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (
    safe.includes(',') ||
    safe.includes('"') ||
    safe.includes('\n') ||
    safe.includes('\r')
  ) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
