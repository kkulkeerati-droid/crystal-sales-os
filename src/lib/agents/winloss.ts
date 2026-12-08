import { selectRecordsByDeal } from '../selectors';
import {
  LOSS_REASON_LABELS,
  OBJECTION_CATEGORY_LABELS,
  type Deal,
  type DealOutcome,
  type MeetingRecord,
  type MeetingStage,
  type ObjectionCategory,
} from '../types';

export const WIN_LOSS_MIN_SAMPLE = 3;

export type InsightsTimeWindow = 'all' | 7 | 30 | 90;

export interface WinLossFilter {
  days?: InsightsTimeWindow | number;
  stage?: MeetingStage | 'all';
  result?: 'all' | 'won' | 'lost';
  query?: string;
  now?: Date;
}

export interface WinLossEvidenceItem {
  id: string;
  dealId: string;
  repId: string;
  stage: MeetingStage;
  stageLabel: string;
  recordedAt: string;
  recordedAtBangkok: string;
  durationMin?: number;
  summary: string;
  painPoints: string[];
  budget?: string;
  decisionMakers: string[];
  nextSteps: string[];
  objections: Array<{
    text: string;
    category: ObjectionCategory;
    categoryLabel: string;
  }>;
  stuckQuestions: Array<{
    question: string;
    answered: boolean;
  }>;
  transcriptSnippet?: string;
}

export interface WinLossDealRow {
  dealId: string;
  company: string;
  contactName: string;
  owner: string;
  value: number;
  result: 'won' | 'lost';
  closedAt: string;
  closedAtBangkok: string;
  reasons: string[];
  note?: string;
  evidenceRecordIds: string[];
  evidenceRecords: WinLossEvidenceItem[];
  primaryQuote?: string;
  deepLink: string;
}

export interface WinLossReasonDriver {
  id: string;
  label: string;
  count: number;
  totalValue: number;
  dealIds: string[];
  evidenceRecordIds: string[];
  sampleQuote?: string;
  category?: ObjectionCategory;
}

export interface WinLossAnalysisResult {
  totalClosed: number;
  wonCount: number;
  lostCount: number;
  wonValue: number;
  lostValue: number;
  /** Null when totalClosed < 3 to prevent overclaiming small-sample percentages */
  winRatePct: number | null;
  rawWinRatePct: number;
  evidenceLinkedCount: number;
  insufficientData: boolean;
  wonInsufficient: boolean;
  lostInsufficient: boolean;
  honestyMessage: string | null;
  topWinDrivers: WinLossReasonDriver[];
  topLossReasons: WinLossReasonDriver[];
  rows: WinLossDealRow[];
}

function parseIsoOrDateSafe(input?: string | Date | null): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const trimmed = String(input).trim();
  if (!trimmed || trimmed === '-') return null;

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    // Interpret calendar YYYY-MM-DD at noon Asia/Bangkok (+07:00) so day never shifts
    const d = new Date(`${trimmed}T12:00:00+07:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatBangkokDate(
  input?: string | Date | null,
  options?: { includeTime?: boolean }
): string {
  const parsed = parseIsoOrDateSafe(input);
  if (!parsed) return '-';

  const datePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);

  if (!options?.includeTime) {
    return datePart;
  }

  const timePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);

  return `${datePart} ${timePart} น.`;
}

function toEvidenceItem(record: MeetingRecord): WinLossEvidenceItem {
  return {
    id: record.id,
    dealId: record.dealId,
    repId: record.repId,
    stage: record.stage,
    stageLabel:
      record.stage === 'proposal'
        ? 'Proposal Meeting'
        : 'First Meeting',
    recordedAt: record.recordedAt,
    recordedAtBangkok: formatBangkokDate(record.recordedAt, {
      includeTime: true,
    }),
    durationMin: record.durationMin,
    summary: record.mom.summary,
    painPoints: record.mom.painPoints,
    budget: record.mom.budget,
    decisionMakers: record.mom.decisionMakers,
    nextSteps: record.mom.nextSteps,
    objections: record.objections.map((obj) => ({
      text: obj.text,
      category: obj.category,
      categoryLabel: OBJECTION_CATEGORY_LABELS[obj.category],
    })),
    stuckQuestions: record.stuckQuestions.map((sq) => ({
      question: sq.question,
      answered: sq.answered,
    })),
    transcriptSnippet: record.transcript
      ? record.transcript.slice(0, 260)
      : undefined,
  };
}

function normalizeOutcomesWithClosedDeals(
  outcomes: DealOutcome[],
  deals: Deal[],
  meetingRecords: MeetingRecord[]
): DealOutcome[] {
  const byDealId = new Map<string, DealOutcome>();
  for (const outcome of outcomes) {
    if (!outcome.dealId) continue;
    const prev = byDealId.get(outcome.dealId);
    if (!prev || Date.parse(outcome.closedAt) >= Date.parse(prev.closedAt)) {
      byDealId.set(outcome.dealId, outcome);
    }
  }

  // Cross-reference any deal marked 'won' or 'lost' in CRM that lacks an explicit DealOutcome record
  for (const deal of deals) {
    if ((deal.stage === 'won' || deal.stage === 'lost') && !byDealId.has(deal.id)) {
      const linkedRecs = selectRecordsByDeal(meetingRecords, deal.id);
      const fallbackReasons: string[] = [];
      if (deal.stage === 'lost') {
        if (deal.lossReason) {
          fallbackReasons.push(LOSS_REASON_LABELS[deal.lossReason]);
        }
        if (deal.lossNote?.trim()) {
          fallbackReasons.push(deal.lossNote.trim());
        }
        if (fallbackReasons.length === 0 && deal.objection?.trim()) {
          fallbackReasons.push(deal.objection.trim());
        }
        if (fallbackReasons.length === 0) {
          fallbackReasons.push('หลุดดีลใน Pipeline CRM (ยังไม่ได้ระบุสาเหตุย่อย)');
        }
      } else {
        if (linkedRecs[0]?.mom.summary) {
          fallbackReasons.push(linkedRecs[0].mom.summary);
        } else {
          fallbackReasons.push('ปิดการขายสำเร็จใน Pipeline CRM');
        }
      }

      byDealId.set(deal.id, {
        dealId: deal.id,
        result: deal.stage,
        closedAt:
          deal.updatedAt ||
          deal.lastContactDate ||
          new Date().toISOString(),
        reasons: fallbackReasons,
        evidenceRecordIds: linkedRecs.map((r) => r.id),
        note: deal.lossNote || deal.notes,
      });
    }
  }

  return Array.from(byDealId.values());
}

function aggregateDrivers(
  rows: WinLossDealRow[],
  kind: 'won' | 'lost'
): WinLossReasonDriver[] {
  const bucket = new Map<
    string,
    {
      label: string;
      count: number;
      totalValue: number;
      dealIds: Set<string>;
      recordIds: Set<string>;
      sampleQuote?: string;
      category?: ObjectionCategory;
    }
  >();

  for (const row of rows) {
    const reasonsToCount =
      row.reasons.length > 0
        ? row.reasons
        : kind === 'won'
        ? ['ปิดดีลสำเร็จตามเงื่อนไขที่ตกลง']
        : ['หลุดดีลโดยไม่มีบันทึกเหตุผลเพิ่มเติม'];

    for (const rawReason of reasonsToCount) {
      const clean = rawReason.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const existing = bucket.get(key);
      if (existing) {
        if (!existing.dealIds.has(row.dealId)) {
          existing.count += 1;
          existing.totalValue += row.value;
          existing.dealIds.add(row.dealId);
        }
        row.evidenceRecordIds.forEach((id) => existing.recordIds.add(id));
        if (!existing.sampleQuote && row.primaryQuote) {
          existing.sampleQuote = row.primaryQuote;
        }
      } else {
        const matchedObj = row.evidenceRecords
          .flatMap((rec) => rec.objections)
          .find((o) => clean.includes(o.text.slice(0, 12)));
        bucket.set(key, {
          label: clean,
          count: 1,
          totalValue: row.value,
          dealIds: new Set([row.dealId]),
          recordIds: new Set(row.evidenceRecordIds),
          sampleQuote: row.primaryQuote,
          category: matchedObj?.category,
        });
      }
    }
  }

  return Array.from(bucket.entries())
    .map(([key, val], idx) => ({
      id: `${kind}-driver-${idx + 1}-${key.slice(0, 12)}`,
      label: val.label,
      count: val.count,
      totalValue: val.totalValue,
      dealIds: Array.from(val.dealIds),
      evidenceRecordIds: Array.from(val.recordIds),
      sampleQuote: val.sampleQuote,
      category: val.category,
    }))
    .sort((a, b) => b.count - a.count || b.totalValue - a.totalValue)
    .slice(0, 5);
}

export function analyzeWinLoss(params: {
  outcomes: DealOutcome[];
  deals: Deal[];
  meetingRecords: MeetingRecord[];
  filter?: WinLossFilter;
}): WinLossAnalysisResult {
  const { outcomes, deals, meetingRecords, filter = {} } = params;
  const nowMs =
    filter.now instanceof Date && !Number.isNaN(filter.now.getTime())
      ? filter.now.getTime()
      : Date.now();
  const cutoffMs =
    typeof filter.days === 'number' &&
    Number.isFinite(filter.days) &&
    filter.days > 0
      ? nowMs - filter.days * 86_400_000
      : null;
  const query = filter.query?.trim().toLowerCase() ?? '';

  const dealMap = new Map<string, Deal>(deals.map((d) => [d.id, d]));
  const recordMap = new Map<string, MeetingRecord>(
    meetingRecords.map((r) => [r.id, r])
  );

  const mergedOutcomes = normalizeOutcomesWithClosedDeals(
    outcomes,
    deals,
    meetingRecords
  );

  const rows: WinLossDealRow[] = [];

  for (const outcome of mergedOutcomes) {
    if (
      filter.result &&
      filter.result !== 'all' &&
      outcome.result !== filter.result
    ) {
      continue;
    }

    if (cutoffMs !== null) {
      const closedDate = parseIsoOrDateSafe(outcome.closedAt);
      if (closedDate && closedDate.getTime() < cutoffMs) {
        continue;
      }
    }

    const deal = dealMap.get(outcome.dealId);

    // Resolve explicit evidenceRecordIds + fallback deal-linked records
    const resolvedRecords: MeetingRecord[] = [];
    const seenRecIds = new Set<string>();

    for (const recId of outcome.evidenceRecordIds) {
      const found = recordMap.get(recId);
      if (found && !seenRecIds.has(found.id)) {
        seenRecIds.add(found.id);
        resolvedRecords.push(found);
      }
    }

    if (resolvedRecords.length === 0) {
      for (const fallbackRec of selectRecordsByDeal(
        meetingRecords,
        outcome.dealId
      )) {
        if (!seenRecIds.has(fallbackRec.id)) {
          seenRecIds.add(fallbackRec.id);
          resolvedRecords.push(fallbackRec);
        }
      }
    }

    if (filter.stage && filter.stage !== 'all') {
      const matchesStage = resolvedRecords.some(
        (rec) => rec.stage === filter.stage
      );
      if (!matchesStage) {
        continue;
      }
    }

    const evidenceItems = resolvedRecords.map(toEvidenceItem);
    const company = deal?.company ?? `ดีลรหัส ${outcome.dealId} (ไม่พบในตารางหลัก)`;
    const contactName = deal?.contactName ?? 'ไม่ระบุผู้ติดต่อ';
    const owner = deal?.owner ?? 'ไม่ระบุผู้ดูแล';
    const value =
      typeof deal?.value === 'number' && Number.isFinite(deal.value)
        ? deal.value
        : 0;

    if (query) {
      const haystack = [
        outcome.dealId,
        company,
        contactName,
        owner,
        ...outcome.reasons,
        outcome.note ?? '',
        ...outcome.evidenceRecordIds,
        ...evidenceItems.map((e) => e.summary),
        ...evidenceItems.flatMap((e) => e.objections.map((o) => o.text)),
        ...evidenceItems.flatMap((e) => e.painPoints),
      ]
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(query)) {
        continue;
      }
    }

    const firstRec = evidenceItems[0];
    const primaryQuote =
      outcome.result === 'lost'
        ? firstRec?.objections[0]?.text || firstRec?.summary
        : firstRec?.summary || firstRec?.nextSteps[0];

    const effectiveRecordIds =
      evidenceItems.length > 0
        ? evidenceItems.map((e) => e.id)
        : outcome.evidenceRecordIds;

    rows.push({
      dealId: outcome.dealId,
      company,
      contactName,
      owner,
      value,
      result: outcome.result,
      closedAt: outcome.closedAt,
      closedAtBangkok: formatBangkokDate(outcome.closedAt),
      reasons: outcome.reasons,
      note: outcome.note,
      evidenceRecordIds: effectiveRecordIds,
      evidenceRecords: evidenceItems,
      primaryQuote,
      deepLink: firstRec
        ? `/record?recordId=${encodeURIComponent(firstRec.id)}`
        : '/record',
    });
  }

  rows.sort((a, b) => {
    const aMs = parseIsoOrDateSafe(a.closedAt)?.getTime() ?? 0;
    const bMs = parseIsoOrDateSafe(b.closedAt)?.getTime() ?? 0;
    return bMs - aMs;
  });

  const wonRows = rows.filter((r) => r.result === 'won');
  const lostRows = rows.filter((r) => r.result === 'lost');
  const totalClosed = rows.length;
  const wonCount = wonRows.length;
  const lostCount = lostRows.length;
  const wonValue = wonRows.reduce((sum, r) => sum + r.value, 0);
  const lostValue = lostRows.reduce((sum, r) => sum + r.value, 0);
  const evidenceLinkedCount = rows.filter(
    (r) => r.evidenceRecords.length > 0
  ).length;

  const insufficientData = totalClosed < WIN_LOSS_MIN_SAMPLE;
  const wonInsufficient = wonCount < WIN_LOSS_MIN_SAMPLE;
  const lostInsufficient = lostCount < WIN_LOSS_MIN_SAMPLE;

  const rawWinRatePct =
    totalClosed > 0 ? Math.round((wonCount / totalClosed) * 100) : 0;
  const winRatePct = insufficientData ? null : rawWinRatePct;

  const honestyMessage = insufficientData
    ? `ข้อมูลไม่พอ (มี ${totalClosed} รายการ) — ระบบต้องมีดีลปิดอย่างน้อย ${WIN_LOSS_MIN_SAMPLE} รายการในช่วงที่เลือกจึงจะคำนวณสถิติ Win Rate และแนวโน้มหลักโดยไม่คาดเดา`
    : null;

  return {
    totalClosed,
    wonCount,
    lostCount,
    wonValue,
    lostValue,
    winRatePct,
    rawWinRatePct,
    evidenceLinkedCount,
    insufficientData,
    wonInsufficient,
    lostInsufficient,
    honestyMessage,
    topWinDrivers: aggregateDrivers(wonRows, 'won'),
    topLossReasons: aggregateDrivers(lostRows, 'lost'),
    rows,
  };
}
