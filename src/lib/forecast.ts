import { STAGE_LABELS } from './formatters';
import type { Deal, DealStage } from './types';

export const STAGE_WEIGHTS: Record<DealStage, number> = {
  new: 0.1,
  discovery: 0.25,
  proposal: 0.5,
  negotiation: 0.75,
  won: 1.0,
  lost: 0,
};

const ALL_STAGES: readonly DealStage[] = [
  'new',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

const FUNNEL_PROGRESSION: readonly DealStage[] = [
  'new',
  'discovery',
  'proposal',
  'negotiation',
  'won',
] as const;

function safeDealValue(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function safeDealStage(raw: unknown): DealStage {
  if (typeof raw === 'string' && (ALL_STAGES as readonly string[]).includes(raw)) {
    return raw as DealStage;
  }
  return 'new';
}

export interface StageForecastBucket {
  count: number;
  sum: number;
  weightedSum: number;
  weight: number;
}

export interface WeightedForecastResult {
  total: number;
  grossTotal: number;
  openTotal: number;
  weighted: number;
  winRate: number;
  closedWinRate: number;
  byStage: Record<DealStage, StageForecastBucket>;
}

export function weightedForecast(deals: Deal[]): WeightedForecastResult {
  const byStage: Record<DealStage, StageForecastBucket> = {
    new: { count: 0, sum: 0, weightedSum: 0, weight: STAGE_WEIGHTS.new },
    discovery: { count: 0, sum: 0, weightedSum: 0, weight: STAGE_WEIGHTS.discovery },
    proposal: { count: 0, sum: 0, weightedSum: 0, weight: STAGE_WEIGHTS.proposal },
    negotiation: { count: 0, sum: 0, weightedSum: 0, weight: STAGE_WEIGHTS.negotiation },
    won: { count: 0, sum: 0, weightedSum: 0, weight: STAGE_WEIGHTS.won },
    lost: { count: 0, sum: 0, weightedSum: 0, weight: STAGE_WEIGHTS.lost },
  };

  const safeList = Array.isArray(deals) ? deals : [];
  let activeTotal = 0;
  let grossTotal = 0;
  let openTotal = 0;
  let weighted = 0;

  for (const deal of safeList) {
    if (!deal || typeof deal !== 'object') continue;
    const stage = safeDealStage(deal.stage);
    const val = safeDealValue(deal.value);
    const weight = STAGE_WEIGHTS[stage];
    const weightedVal = val * weight;

    byStage[stage].count += 1;
    byStage[stage].sum += val;
    byStage[stage].weightedSum += weightedVal;

    grossTotal += val;
    if (stage !== 'lost') {
      activeTotal += val;
      if (stage !== 'won') {
        openTotal += val;
      }
    }
    weighted += weightedVal;
  }

  const totalCount = ALL_STAGES.reduce((acc, s) => acc + byStage[s].count, 0);
  const wonCount = byStage.won.count;
  const closedCount = wonCount + byStage.lost.count;

  const winRate =
    totalCount > 0 ? Math.round((wonCount / totalCount) * 1000) / 10 : 0;
  const closedWinRate =
    closedCount > 0 ? Math.round((wonCount / closedCount) * 1000) / 10 : 0;

  return {
    total: activeTotal,
    grossTotal,
    openTotal,
    weighted: Math.round(weighted * 100) / 100,
    winRate,
    closedWinRate,
    byStage,
  };
}

function parseAnchorTimestamp(raw?: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return null;

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    const d = new Date(
      Number(dateOnly[1]),
      Number(dateOnly[2]) - 1,
      Number(dateOnly[3])
    );
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }

  const ms = Date.parse(trimmed);
  return Number.isNaN(ms) ? null : ms;
}

export function dealAgeDays(d: Deal, now: Date = new Date()): number {
  if (!d || typeof d !== 'object') return 0;
  const anchorMs =
    parseAnchorTimestamp(d.updatedAt) ??
    parseAnchorTimestamp(d.createdAt) ??
    parseAnchorTimestamp(d.lastContactDate);

  if (anchorMs === null) return 0;
  const nowMs = now instanceof Date && !Number.isNaN(now.getTime()) ? now.getTime() : Date.now();
  const diffMs = nowMs - anchorMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 0;
  return Math.floor(diffMs / 86_400_000);
}

export type DealAgingLevel = 'none' | 'normal' | 'warn' | 'danger';

export interface DealAgingStatus {
  days: number;
  level: DealAgingLevel;
  label: string;
}

export function dealAgingStatus(
  d: Deal,
  now: Date = new Date()
): DealAgingStatus {
  const days = dealAgeDays(d, now);
  if (!d || d.stage === 'won' || d.stage === 'lost') {
    return { days, level: 'none', label: '' };
  }
  const label = `ค้าง ${days} วัน`;
  if (days > 14) {
    return { days, level: 'danger', label };
  }
  if (days > 7) {
    return { days, level: 'warn', label };
  }
  return { days, level: 'normal', label };
}

export interface SourceAttributionItem {
  source: string;
  count: number;
  pct: number;
  value: number;
  wonCount: number;
}

export function sourceAttribution(deals: Deal[]): SourceAttributionItem[] {
  const safeList = Array.isArray(deals) ? deals.filter(Boolean) : [];
  if (safeList.length === 0) return [];

  const map = new Map<
    string,
    { count: number; value: number; wonCount: number }
  >();

  for (const deal of safeList) {
    const src =
      typeof deal.source === 'string' && deal.source.trim()
        ? deal.source.trim()
        : 'ไม่ระบุ';
    const current = map.get(src) ?? { count: 0, value: 0, wonCount: 0 };
    current.count += 1;
    current.value += safeDealValue(deal.value);
    if (deal.stage === 'won') {
      current.wonCount += 1;
    }
    map.set(src, current);
  }

  const totalDeals = safeList.length;
  return Array.from(map.entries())
    .map(([source, agg]) => ({
      source,
      count: agg.count,
      pct: Math.round((agg.count / totalDeals) * 1000) / 10,
      value: agg.value,
      wonCount: agg.wonCount,
    }))
    .sort((a, b) => b.count - a.count || b.value - a.value || a.source.localeCompare(b.source));
}

export interface StageFunnelItem {
  stage: DealStage;
  label: string;
  count: number;
  reachedCount: number;
  value: number;
  sharePct: number;
  conversionPct: number;
  stepConversionPct: number;
}

export function stageFunnel(
  deals: Deal[],
  options?: { includeLost?: boolean }
): StageFunnelItem[] {
  const safeList = Array.isArray(deals) ? deals.filter(Boolean) : [];
  const counts: Record<DealStage, number> = {
    new: 0,
    discovery: 0,
    proposal: 0,
    negotiation: 0,
    won: 0,
    lost: 0,
  };
  const values: Record<DealStage, number> = {
    new: 0,
    discovery: 0,
    proposal: 0,
    negotiation: 0,
    won: 0,
    lost: 0,
  };

  for (const d of safeList) {
    const st = safeDealStage(d.stage);
    counts[st] += 1;
    values[st] += safeDealValue(d.value);
  }

  const totalDeals = safeList.length;

  // Cumulative deals reaching at least each progression stage
  const reached: Record<DealStage, number> = {
    won: counts.won,
    negotiation: counts.negotiation + counts.won,
    proposal: counts.proposal + counts.negotiation + counts.won,
    discovery: counts.discovery + counts.proposal + counts.negotiation + counts.won,
    new: totalDeals,
    lost: counts.lost,
  };

  const rows: StageFunnelItem[] = FUNNEL_PROGRESSION.map((stage, idx) => {
    const prevStage = idx > 0 ? FUNNEL_PROGRESSION[idx - 1] : null;
    const prevReached = prevStage ? reached[prevStage] : totalDeals;
    const reachedCount = reached[stage];

    return {
      stage,
      label: STAGE_LABELS[stage],
      count: counts[stage],
      reachedCount,
      value: values[stage],
      sharePct:
        totalDeals > 0 ? Math.round((counts[stage] / totalDeals) * 1000) / 10 : 0,
      conversionPct:
        totalDeals > 0 ? Math.round((reachedCount / totalDeals) * 1000) / 10 : 0,
      stepConversionPct:
        idx === 0
          ? totalDeals > 0
            ? 100
            : 0
          : prevReached > 0
          ? Math.round((reachedCount / prevReached) * 1000) / 10
          : 0,
    };
  });

  if (options?.includeLost) {
    rows.push({
      stage: 'lost',
      label: STAGE_LABELS.lost,
      count: counts.lost,
      reachedCount: counts.lost,
      value: values.lost,
      sharePct:
        totalDeals > 0 ? Math.round((counts.lost / totalDeals) * 1000) / 10 : 0,
      conversionPct:
        totalDeals > 0 ? Math.round((counts.lost / totalDeals) * 1000) / 10 : 0,
      stepConversionPct: 0,
    });
  }

  return rows;
}
