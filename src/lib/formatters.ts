import type { Deal } from '@/lib/types';

export function formatThb(value: number): string {
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompactThb(value: number): string {
  if (value >= 1_000_000) {
    return `฿${(value / 1_000_000).toFixed(2)}M`;
  }
  if (value >= 1_000) {
    return `฿${Math.round(value / 1_000).toLocaleString('th-TH')}K`;
  }
  return `฿${value.toLocaleString('th-TH')}`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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

export function downloadDealIcs(deal: Deal): void {
  const dateCompact = (deal.nextFollowUpDate || '2026-12-06').replace(/-/g, '');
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
    `กำหนดติดตาม: ${deal.nextFollowUpDate} | ผู้ดูแล: ${deal.owner}`,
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
