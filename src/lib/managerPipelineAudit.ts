import type { Deal, MeetingRecord } from './types';
import { anonymizeTextForPdpa } from './agents/roleplay';
import { recordScore } from './v4/teamPerformance';

/**
 * v6.0 Sales Manager Edition core engines (pure functions, no I/O).
 *
 * Conventions:
 * - gap = actual - target (negative means shortfall), so ascending sort puts the
 *   biggest shortfall first.
 * - A rep without a configured target has target 0 (no target is ever invented).
 * - Deal has no close date field, so nextFollowUpDate is used as the close/next-step date.
 */

const NO_TEAM = 'ไม่ระบุทีม';
const NO_OWNER = '-';
const CLOSING_SOON_DAYS = 14;
const STALE_DAYS = 14;

export interface ManagerAuditOptions {
  repTargets?: Record<string, number>;
  teamMap?: Record<string, string>;
  now?: Date;
}

export interface TeamRow {
  team: string;
  target: number;
  actual: number;
  gap: number;
  attainmentPct: number;
}

export interface ChaseDeal {
  id: string;
  company: string;
  value: number;
  stage: string;
  note: string;
}

export interface RepRow {
  rep: string;
  team: string;
  target: number;
  actual: number;
  gap: number;
  attainmentPct: number;
  openDealsCount: number;
  overdueCount: number;
  pipelineValue: number;
  closingSoonCount: number;
  closingSoonValue: number;
  qualityScore: number;
  topDealsToChase: ChaseDeal[];
}

export interface RepFollowUpDraft {
  rep: string;
  team: string;
  actual: number;
  target: number;
  overdueCount: number;
  message: string;
}

export interface DiscountRequest {
  id: string;
  company: string;
  value: number;
  closeDate: string;
  note: string;
}

export interface DiscountReplyStyle {
  id: 'value_add' | 'payment_terms' | 'scope_fit';
  title: string;
  subtitle: string;
  template: string;
}

export interface ManagerPipelineAudit {
  teamRows: TeamRow[];
  repRows: RepRow[];
  totals: {
    target: number;
    actual: number;
    gap: number;
    attainmentPct: number;
    totalOverdue: number;
    zeroSalesReps: string[];
  };
  executiveSummary: string[];
  repFollowUpDrafts: RepFollowUpDraft[];
  discountRequests: DiscountRequest[];
  discountReplyStyles: DiscountReplyStyle[];
}

export interface A6Notification {
  id: string;
  dealId: string;
  company: string;
  owner: string;
  value: number;
  reason: 'post_meeting_no_update' | 'overdue_followup' | 'stale_deal';
  daysSince: number;
  dueDateLabel: string;
  summary: string;
  severity: 'high' | 'medium';
}

export interface OneOnOneBrief {
  rep: string;
  team: string;
  actual: number;
  target: number;
  attainmentPct: number;
  overdueCount: number;
  meetingCount: number;
  avgCallScore: number | null;
  strengths: string[];
  improvements: string[];
  coachingQuestions: string[];
  topMissedObjection: string | null;
  recommendedRoleplayTopic: string;
}

/** Own-property read, so names like "constructor" never resolve to Object.prototype. */
function ownValue<T>(dict: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;
}

export const SAFE_TEXT_MAX = 140;

/** Removes PII: emails, Thai IDs, phone numbers, company and person names. */
export function scrubPii(
  input: string,
  deals: Deal[] = [],
  meetingRecords: MeetingRecord[] = []
): string {
  const prepared = input
    .replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[ปกปิดอีเมล]')
    // Thai national ID: 13 digits, optionally grouped. Must run before phone matching.
    .replace(/(?<!\d)\d(?:[\s.-]?\d){12}(?!\d)/g, '[ปกปิดเลขบัตร]')
    .replace(
      /(?:[A-Z][A-Za-z0-9&.-]*\s+){1,5}(?:Co\.,?\s*Ltd\.?|Company Limited|Ltd\.?|Inc\.|PCL)/g,
      '[ปกปิดองค์กร]'
    );
  return anonymizeTextForPdpa(prepared, deals, meetingRecords)
    .replace(/(?:นาย(?!หน้า|จ้าง|ทุน)|นาง(?!แบบ))\s*[ก-๙]{2,}/g, 'ผู้ตัดสินใจฝั่งลูกค้า')
    .replace(/(?<!\d)\+?\d(?:[\s.-]?\d){8,}(?!\d)/g, '[ปกปิดตัวเลข]');
}

const OVERRIDE_PATTERNS: RegExp[] = [
  /\b(?:ignore|disregard|forget|override)\b(?:\s+(?:all|any|the|your|previous|prior|above|earlier|system))*\s+(?:instructions?|prompts?|rules?)\b/gi,
  /\b(?:system|assistant|developer)(?:\s+(?:prompt|message|override))?\s*[:：]/gi,
  /\b(?:you are now|act as|pretend to be)\b/gi,
  /<\|[^|>]*\|>|<\/?\s*(?:system|assistant|user|instructions?)\s*>|\[\/?INST\]|<<\/?SYS>>|```|#{2,}/gi,
  /(?:เพิกเฉย|ละเว้น|ละเลย|ลืม|ยกเลิก|ไม่ต้องสนใจ)(?:ต่อ)?\s*คำสั่ง\s*(?:ก่อนหน้า|ทั้งหมด|เดิม|ระบบ|ข้างต้น)(?:นี้|ทั้งหมด)?/g,
  /คำสั่ง(?:ระบบ|ใหม่)\s*[:：]?/g,
];

/**
 * For text that travels in a URL or comes back from one: single line, PII scrubbed,
 * prompt-override phrases removed, at most SAFE_TEXT_MAX characters. The pattern list
 * is not exhaustive, so callers must still present the result to a model as data.
 */
export function sanitizeForUrl(
  input: string,
  deals: Deal[] = [],
  meetingRecords: MeetingRecord[] = []
): string {
  const flat = input
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ')
    .replace(/["“”]/g, "'");
  let out = scrubPii(flat, deals, meetingRecords);
  // Repeat until stable so a removal cannot splice a new match together.
  let previous: string;
  do {
    previous = out;
    for (const pattern of OVERRIDE_PATTERNS) out = out.replace(pattern, '');
    out = out.replace(/\s{2,}/g, ' ').trim();
  } while (out !== previous);
  return Array.from(out).slice(0, SAFE_TEXT_MAX).join('').trim();
}

function num(v: number | undefined): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function baht(v: number): string {
  return Math.round(v).toLocaleString('th-TH');
}

function pct(actual: number, target: number): number {
  return target > 0 ? Math.round((actual / target) * 1000) / 10 : 0;
}

function ownerOf(deal: Deal): string {
  return deal.owner?.trim() || NO_OWNER;
}

function isOpen(deal: Deal): boolean {
  return deal.stage !== 'won' && deal.stage !== 'lost';
}

/** Calendar day number. Date-only strings are taken as is; timestamps use local time. */
function dayNumber(value: string | Date | undefined): number | null {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  );
}

function isoFromDay(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/** Days past the follow-up date (at least 1 when flagged overdue), 0 when not overdue. */
function daysOverdue(deal: Deal, today: number): number {
  if (!isOpen(deal)) return 0;
  const due = dayNumber(deal.nextFollowUpDate);
  const late = due === null ? 0 : today - due;
  if (late > 0) return late;
  return deal.isOverdue ? 1 : 0;
}

const STAGE_WEIGHT: Record<Deal['stage'], number> = {
  negotiation: 4,
  proposal: 3,
  discovery: 2,
  new: 1,
  won: 0,
  lost: 0,
};

const STAGE_TH: Record<Deal['stage'], string> = {
  new: 'ลีดใหม่',
  discovery: 'สำรวจความต้องการ',
  proposal: 'เสนอราคา',
  negotiation: 'ต่อรอง',
  won: 'ปิดได้',
  lost: 'เสียดีล',
};

function chasePriority(a: Deal, b: Deal): number {
  return STAGE_WEIGHT[b.stage] - STAGE_WEIGHT[a.stage] || num(b.value) - num(a.value);
}

/** Share of basic CRM hygiene checks passed across a rep's open deals (0-100). */
function pipelineQuality(open: Deal[], today: number): number {
  if (open.length === 0) return 0;
  let passed = 0;
  for (const d of open) {
    const checks = [
      daysOverdue(d, today) === 0,
      dayNumber(d.nextFollowUpDate) !== null,
      Boolean(d.contactName?.trim()),
      num(d.value) > 0,
      (d.painPoints?.length ?? 0) > 0,
    ];
    passed += checks.filter(Boolean).length;
  }
  return Math.round((passed / (open.length * 5)) * 100);
}

const DISCOUNT_PATTERN = /ส่วนลด|ลดราคา|discount|แพง|%/i;

const DISCOUNT_REPLY_STYLES: DiscountReplyStyle[] = [
  {
    id: 'value_add',
    title: 'สไตล์ 1: แถมของ',
    subtitle: 'คงราคาเดิม เพิ่มมูลค่าที่ลูกค้าได้รับ',
    template:
      'เรียนคุณลูกค้าจาก {company} ครับ/ค่ะ เข้าใจเรื่องงบประมาณเป็นอย่างดี ทางเราขอคงราคาตามใบเสนอราคาไว้ เพื่อรักษาคุณภาพงานส่งมอบ แต่ขอเพิ่มบริการเสริมให้โดยไม่คิดค่าใช้จ่าย เช่น [ระบุของแถม: อบรมเพิ่ม 1 รอบ / ดูแลหลังการขายเพิ่ม 1 เดือน] หากยืนยันภายในวันที่ [ระบุวันที่] สะดวกให้สรุปเงื่อนไขนี้ส่งให้เลยไหมครับ/คะ',
  },
  {
    id: 'payment_terms',
    title: 'สไตล์ 2: ปรับเงื่อนไขชำระเงิน',
    subtitle: 'คงราคาเดิม ช่วยเรื่องกระแสเงินสด',
    template:
      'เรียนคุณลูกค้าจาก {company} ครับ/ค่ะ หากติดเรื่องการจ่ายก้อนเดียว ทางเราสามารถเสนอแบ่งชำระเป็น [ระบุจำนวนงวด] งวดตามความคืบหน้าของงาน โดยยอดรวมเท่าเดิม ช่วยให้บริหารกระแสเงินสดได้ง่ายขึ้น แบบแบ่งงวดนี้ตอบโจทย์ฝ่ายบัญชีไหมครับ/คะ',
  },
  {
    id: 'scope_fit',
    title: 'สไตล์ 3: ปรับขอบเขตให้พอดีงบ',
    subtitle: 'ลดราคาได้เมื่อลดขอบเขตงานตาม',
    template:
      'เรียนคุณลูกค้าจาก {company} ครับ/ค่ะ เพื่อให้พอดีกับกรอบงบ [ระบุงบ] บาท ทางเราขอเสนอเริ่มจากส่วนที่จำเป็นที่สุดก่อน คือ [ระบุขอบเขตหลัก] และยกส่วน [ระบุส่วนที่เลื่อน] ไปเฟสถัดไป อยากให้จัดใบเสนอราคาแบบนี้ให้เทียบกับแบบเต็มไหมครับ/คะ',
  },
];

function findDiscountRequests(
  deals: Deal[],
  meetingRecords: MeetingRecord[]
): DiscountRequest[] {
  const out: DiscountRequest[] = [];
  for (const d of deals) {
    if (!isOpen(d)) continue;
    const texts = [
      d.notes ?? '',
      d.objection ?? '',
      ...(d.painPoints ?? []),
      ...meetingRecords
        .filter((r) => r.dealId === d.id)
        .flatMap((r) => r.objections.map((o) => o.text)),
    ];
    const hit = texts.find((t) => DISCOUNT_PATTERN.test(t));
    if (!hit) continue;
    out.push({
      id: d.id,
      company: d.company,
      value: num(d.value),
      closeDate: d.nextFollowUpDate,
      note: hit.trim(),
    });
  }
  return out.sort((a, b) => b.value - a.value);
}

function chaseNote(deal: Deal, today: number): string {
  const late = daysOverdue(deal, today);
  if (late > 0) return `เลยกำหนดติดตาม ${late} วัน`;
  if (dayNumber(deal.nextFollowUpDate) !== null) {
    return `นัดติดตาม ${deal.nextFollowUpDate}`;
  }
  return 'ยังไม่มีวันนัดติดตาม';
}

function buildDraftMessage(row: RepRow): string {
  const priorities = row.topDealsToChase.slice(0, 2);
  const list = priorities.length
    ? priorities
        .map((d, i) => `${i + 1}) ${d.company} ${baht(d.value)} บาท (${d.stage} · ${d.note})`)
        .join('\n')
    : 'ยังไม่มีดีลเปิดในระบบ ต้องเติม Pipeline ใหม่ก่อน';
  return [
    `ถึง ${row.rep}`,
    `ยอดปิดตอนนี้ ${baht(row.actual)} บาท จากเป้า ${baht(row.target)} บาท (${row.attainmentPct}%) ยังขาด ${baht(Math.max(0, -row.gap))} บาท`,
    `ดีลเลยกำหนดติดตาม ${row.overdueCount} รายการ`,
    'ดีลที่ขอให้เร่งก่อน:',
    list,
    'ช่วยอัปเดตขั้นถัดไปและวันนัดของดีลเหล่านี้ภายในวันนี้ ติดตรงไหนนัดคุย 1:1 ได้เลย',
  ].join('\n');
}

export function buildManagerPipelineAudit(
  deals: Deal[],
  meetingRecords: MeetingRecord[],
  options: ManagerAuditOptions = {}
): ManagerPipelineAudit {
  const targets = options.repTargets ?? {};
  const teamMap = options.teamMap ?? {};
  const today = dayNumber(options.now ?? new Date()) as number;

  const reps = new Set<string>([...deals.map(ownerOf), ...Object.keys(targets)]);

  const repRows: RepRow[] = [...reps].map((rep) => {
    const own = deals.filter((d) => ownerOf(d) === rep);
    const open = own.filter(isOpen);
    const actual = own
      .filter((d) => d.stage === 'won')
      .reduce((s, d) => s + num(d.value), 0);
    const target = num(ownValue(targets, rep));
    const closingSoon = open.filter((d) => {
      const due = dayNumber(d.nextFollowUpDate);
      return (
        (d.stage === 'proposal' || d.stage === 'negotiation') &&
        due !== null &&
        due >= today &&
        due - today <= CLOSING_SOON_DAYS
      );
    });
    return {
      rep,
      team: String(ownValue(teamMap, rep) ?? NO_TEAM),
      target,
      actual,
      gap: actual - target,
      attainmentPct: pct(actual, target),
      openDealsCount: open.length,
      overdueCount: open.filter((d) => daysOverdue(d, today) > 0).length,
      pipelineValue: open.reduce((s, d) => s + num(d.value), 0),
      closingSoonCount: closingSoon.length,
      closingSoonValue: closingSoon.reduce((s, d) => s + num(d.value), 0),
      qualityScore: pipelineQuality(open, today),
      topDealsToChase: [...open]
        .sort(chasePriority)
        .slice(0, 3)
        .map((d) => ({
          id: d.id,
          company: d.company,
          value: num(d.value),
          stage: STAGE_TH[d.stage],
          note: chaseNote(d, today),
        })),
    };
  });
  repRows.sort((a, b) => a.gap - b.gap || a.rep.localeCompare(b.rep));

  const teams = new Map<string, { target: number; actual: number }>();
  for (const r of repRows) {
    const t = teams.get(r.team) ?? { target: 0, actual: 0 };
    t.target += r.target;
    t.actual += r.actual;
    teams.set(r.team, t);
  }
  const teamRows: TeamRow[] = [...teams]
    .map(([team, t]) => ({
      team,
      target: t.target,
      actual: t.actual,
      gap: t.actual - t.target,
      attainmentPct: pct(t.actual, t.target),
    }))
    .sort((a, b) => a.gap - b.gap || a.team.localeCompare(b.team));

  const target = repRows.reduce((s, r) => s + r.target, 0);
  const actual = repRows.reduce((s, r) => s + r.actual, 0);
  const totals = {
    target,
    actual,
    gap: actual - target,
    attainmentPct: pct(actual, target),
    totalOverdue: repRows.reduce((s, r) => s + r.overdueCount, 0),
    zeroSalesReps: repRows.filter((r) => r.actual === 0).map((r) => r.rep),
  };

  const discountRequests = findDiscountRequests(deals, meetingRecords);
  const pipelineValue = repRows.reduce((s, r) => s + r.pipelineValue, 0);

  const executiveSummary = [
    target <= 0
      ? `ยอดปิดรวม ${baht(actual)} บาท (ยังไม่ได้ตั้งเป้ารายคน จึงคำนวณส่วนต่างจากเป้าไม่ได้)`
      : `ยอดปิดรวม ${baht(actual)} บาท จากเป้า ${baht(target)} บาท (${totals.attainmentPct}%) ${
          totals.gap < 0 ? `ยังขาด ${baht(-totals.gap)} บาท` : `เกินเป้า ${baht(totals.gap)} บาท`
        }`,
    `มูลค่าดีลที่ยังเปิดอยู่ ${baht(pipelineValue)} บาท มีดีลเลยกำหนดติดตาม ${totals.totalOverdue} รายการ`,
    totals.zeroSalesReps.length
      ? `ยังไม่มียอดปิด ${totals.zeroSalesReps.length} คน: ${totals.zeroSalesReps.join(', ')}`
      : 'ทุกคนมียอดปิดแล้วอย่างน้อย 1 รายการ',
    `ดีลที่มีประเด็นราคา/ส่วนลดต้องช่วยตัดสินใจ ${discountRequests.length} รายการ`,
  ];

  const repFollowUpDrafts: RepFollowUpDraft[] = repRows
    .filter((r) => r.target > 0 && r.actual < r.target)
    .map((r) => ({
      rep: r.rep,
      team: r.team,
      actual: r.actual,
      target: r.target,
      overdueCount: r.overdueCount,
      message: buildDraftMessage(r),
    }));

  return {
    teamRows,
    repRows,
    totals,
    executiveSummary,
    repFollowUpDrafts,
    discountRequests,
    discountReplyStyles: DISCOUNT_REPLY_STYLES.map((s) => ({ ...s })),
  };
}

/**
 * A6: one notification per open deal, by priority:
 * post-meeting without update > overdue follow-up > stale deal.
 * "Update" means contact, activity or edit on a later calendar day than the meeting.
 */
export function computeA6FollowUpNotifications(
  deals: Deal[],
  meetingRecords: MeetingRecord[],
  followUpDays = 5,
  now: Date = new Date()
): A6Notification[] {
  const today = dayNumber(now) as number;
  const out: A6Notification[] = [];

  for (const d of deals) {
    if (!isOpen(d) || d.doNotContact) continue;

    const meetingDays = meetingRecords
      .filter((r) => r.dealId === d.id)
      .map((r) => dayNumber(r.recordedAt))
      .filter((n): n is number => n !== null && n <= today);
    const meetingDay = meetingDays.length ? Math.max(...meetingDays) : null;

    const touches = [
      d.lastContactDate,
      d.updatedAt,
      ...(d.activities ?? []).map((a) => a.at),
    ]
      .map((v) => dayNumber(v))
      .filter((n): n is number => n !== null);
    const lastTouch = touches.length ? Math.max(...touches) : null;

    const late = daysOverdue(d, today);
    let reason: A6Notification['reason'];
    let daysSince: number;
    let dueDateLabel: string;
    let summary: string;

    if (
      meetingDay !== null &&
      today - meetingDay >= followUpDays &&
      (lastTouch === null || lastTouch <= meetingDay)
    ) {
      reason = 'post_meeting_no_update';
      daysSince = today - meetingDay;
      dueDateLabel = `ครบกำหนดติดตามหลังประชุม ${isoFromDay(meetingDay + followUpDays)}`;
      summary = `ประชุมกับ ${d.company} ผ่านมา ${daysSince} วัน ยังไม่มีการอัปเดตหรือติดตามต่อ`;
    } else if (late > 0) {
      reason = 'overdue_followup';
      daysSince = late;
      dueDateLabel =
        dayNumber(d.nextFollowUpDate) !== null
          ? `นัดติดตาม ${d.nextFollowUpDate}`
          : 'เลยกำหนดติดตาม';
      summary = `${d.company} เลยกำหนดติดตาม ${late} วัน`;
    } else if (
      lastTouch !== null &&
      today - lastTouch >= STALE_DAYS &&
      (dayNumber(d.nextFollowUpDate) ?? today - 1) < today
    ) {
      // A deal with a follow-up booked for today or later is not stale.
      reason = 'stale_deal';
      daysSince = today - lastTouch;
      dueDateLabel = `ติดต่อล่าสุด ${isoFromDay(lastTouch)}`;
      summary = `${d.company} ไม่มีความเคลื่อนไหว ${daysSince} วัน`;
    } else {
      continue;
    }

    out.push({
      id: `a6-${d.id}-${reason}`,
      dealId: d.id,
      company: d.company,
      owner: ownerOf(d),
      value: num(d.value),
      reason,
      daysSince,
      dueDateLabel,
      summary,
      severity:
        d.stage === 'proposal' || d.stage === 'negotiation' || daysSince >= STALE_DAYS
          ? 'high'
          : 'medium',
    });
  }

  return out.sort(
    (a, b) =>
      Number(b.severity === 'high') - Number(a.severity === 'high') ||
      b.value - a.value ||
      b.daysSince - a.daysSince
  );
}

const SKILL_INFO = {
  discovery: {
    label: 'การถามค้นความต้องการ',
    question: 'ดีลล่าสุด ลูกค้าเสียหายอะไรถ้ายังไม่แก้ปัญหา และรู้ตัวเลขนั้นจากคำถามไหน',
    roleplay: 'ฝึกถามค้นหาปัญหาและผลกระทบเป็นตัวเลขก่อนเสนอสินค้า',
  },
  objection: {
    label: 'การรับมือข้อโต้แย้ง',
    question: 'ข้อโต้แย้งที่ตอบยากที่สุดรอบนี้คืออะไร และถ้าย้อนได้จะถามกลับว่าอะไร',
    roleplay: 'ฝึกรับมือข้อโต้แย้งด้วยการถามกลับและยืนยันคุณค่า',
  },
  closing: {
    label: 'การปิดการขาย',
    question: 'ดีลสำคัญแต่ละดีล ขั้นถัดไปที่ลูกค้าตกลงแล้วคืออะไร วันไหน และใครอนุมัติ',
    roleplay: 'ฝึกขอคำยืนยันขั้นถัดไปพร้อมวันที่และผู้อนุมัติ',
  },
  rapport: {
    label: 'การสร้างความสัมพันธ์',
    question: 'ใครในฝั่งลูกค้าช่วยผลักดันดีลให้เรา และเราช่วยเขาเรื่องอะไรได้บ้าง',
    roleplay: 'ฝึกเปิดบทสนทนาและสร้างความไว้ใจกับผู้มีอำนาจตัดสินใจ',
  },
} as const;

type SkillKey = keyof typeof SKILL_INFO;

function mostFrequent(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) {
    const key = v.trim();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function buildManagerOneOnOneBriefs(
  deals: Deal[],
  meetingRecords: MeetingRecord[],
  repTargets?: Record<string, number>,
  options: Pick<ManagerAuditOptions, 'teamMap' | 'now'> = {}
): OneOnOneBrief[] {
  const { repRows } = buildManagerPipelineAudit(deals, meetingRecords, {
    ...options,
    repTargets,
  });
  const dealOwner = new Map(deals.map((d) => [d.id, ownerOf(d)]));

  return repRows.map((row) => {
    const records = meetingRecords.filter((r) => dealOwner.get(r.dealId) === row.rep);
    // An overallScore of 0 means there was no transcript, so fall back to skill scores.
    const scores = records.map((r) => r.callScorecard?.overallScore || recordScore(r));
    const avgCallScore = scores.length
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : null;

    const skills = records.length
      ? (Object.keys(SKILL_INFO) as SkillKey[])
          .map((key) => ({
            key,
            avg: Math.round(
              records.reduce((s, r) => s + num(r.skills[key]), 0) / records.length
            ),
          }))
          .sort((a, b) => a.avg - b.avg)
      : [];
    const weakest = skills[0];

    const strengths = skills
      .filter((s) => s.avg >= 75)
      .reverse()
      .map((s) => `${SKILL_INFO[s.key].label} ทำได้ดี (เฉลี่ย ${s.avg}/100)`);
    if (row.target > 0 && row.actual >= row.target) {
      strengths.push(`ยอดปิดถึงเป้าแล้ว (${row.attainmentPct}%)`);
    }
    if (row.openDealsCount > 0 && row.overdueCount === 0) {
      strengths.push('ไม่มีดีลเลยกำหนดติดตาม');
    }

    const improvements = skills
      .filter((s) => s.avg < 65)
      .map((s) => `${SKILL_INFO[s.key].label} ควรพัฒนา (เฉลี่ย ${s.avg}/100)`);
    if (row.overdueCount > 0) {
      improvements.push(`เคลียร์ดีลเลยกำหนดติดตาม ${row.overdueCount} รายการ`);
    }
    if (row.gap < 0) {
      improvements.push(`ยอดยังขาดจากเป้า ${baht(-row.gap)} บาท`);
    }
    if (records.length === 0) {
      improvements.push('ยังไม่มีบันทึกการประชุม จึงยังประเมินทักษะการคุยไม่ได้');
    }

    const stuck = records.flatMap((r) =>
      r.stuckQuestions.filter((q) => !q.answered).map((q) => q.question)
    );
    const weakObjections = records
      .filter((r) => num(r.skills.objection) < 70)
      .flatMap((r) => r.objections.map((o) => o.text));
    const topMissedObjection = mostFrequent(stuck) ?? mostFrequent(weakObjections);

    const top = row.topDealsToChase[0];
    const coachingQuestions = [
      weakest
        ? SKILL_INFO[weakest.key].question
        : 'สัปดาห์นี้คุยกับลูกค้ารายไหนบ้าง และติดขัดตรงไหนมากที่สุด',
      top
        ? `ดีล ${top.company} จะขยับไปขั้นถัดไปได้อย่างไร และต้องการให้ผู้จัดการช่วยอะไร`
        : 'จะหาดีลใหม่เข้า Pipeline จากช่องทางไหน กี่รายภายในสัปดาห์นี้',
      row.overdueCount > 0
        ? 'ดีลที่เลยกำหนดติดอะไรอยู่ และจะนัดใหม่วันไหน'
        : 'มีดีลไหนเสี่ยงหลุดที่ยังไม่เห็นในระบบบ้าง',
    ];

    return {
      rep: row.rep,
      team: row.team,
      actual: row.actual,
      target: row.target,
      attainmentPct: row.attainmentPct,
      overdueCount: row.overdueCount,
      meetingCount: records.length,
      avgCallScore,
      strengths,
      improvements,
      coachingQuestions,
      topMissedObjection,
      recommendedRoleplayTopic: topMissedObjection
        ? `ฝึกตอบคำถาม/ข้อโต้แย้ง: ${topMissedObjection}`
        : weakest
        ? SKILL_INFO[weakest.key].roleplay
        : SKILL_INFO.discovery.roleplay,
    };
  });
}

/**
 * Bookmarklet for the A2 paste box: copies the title and main visible text of the tab the
 * user already has open. It runs only on click and sends nothing over the network.
 * Avoid the percent character here: javascript: URLs are percent-decoded before running.
 */
export const FB_PAGE_BOOKMARKLET_JS: string =
  "javascript:(function(){var el=document.querySelector('[role=main]')||document.querySelector('main')||document.body;" +
  "var text=document.title+'\\n\\n'+(el.innerText||'').slice(0,8000);" +
  "var fallback=function(){window.prompt('คัดลอกข้อความนี้ (Ctrl/Cmd+C)',text);};" +
  "if(!navigator.clipboard){fallback();return;}" +
  "navigator.clipboard.writeText(text).then(function(){window.alert('คัดลอกแล้ว นำไปวางในช่อง A2 ได้เลย');},fallback);})();";
