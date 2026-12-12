import type { Deal, MeetingRecord } from '../types';
import type { FollowUpAlert } from '../v3/followUp';

export type RepSortKey = 'closedRevenue' | 'winRate' | 'callScore';

export interface RepPerformance {
  owner: string;
  total: number;
  won: number;
  active: number;
  closedRevenue: number;
  winRate: number;
  /** Average A4 skill score (0-100) across the rep's meeting records, or null if none. */
  callScore: number | null;
  meetings: number;
  /** repId used by A4 records / /team coaching, when resolvable. */
  repId: string | null;
}

export interface TeamTotals {
  total: number;
  won: number;
  active: number;
  revenue: number;
  winRate: number;
  meetings: number;
}

function safeValue(v: number): number {
  return Number.isFinite(v) ? v : 0;
}

export function recordScore(rec: MeetingRecord): number {
  const s = rec.skills;
  const vals = [s.discovery, s.objection, s.closing, s.rapport].filter((n) =>
    Number.isFinite(n)
  );
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function buildRepPerformance(
  deals: Deal[],
  records: MeetingRecord[]
): RepPerformance[] {
  const dealOwner = new Map<string, string>();
  for (const d of deals) dealOwner.set(d.id, d.owner?.trim() || '-');

  const map = new Map<string, RepPerformance>();
  const row = (owner: string): RepPerformance => {
    let r = map.get(owner);
    if (!r) {
      r = {
        owner,
        total: 0,
        won: 0,
        active: 0,
        closedRevenue: 0,
        winRate: 0,
        callScore: null,
        meetings: 0,
        repId: null,
      };
      map.set(owner, r);
    }
    return r;
  };

  for (const d of deals) {
    const r = row(d.owner?.trim() || '-');
    r.total += 1;
    if (d.stage === 'won') {
      r.won += 1;
      r.closedRevenue += safeValue(d.value);
    } else if (d.stage !== 'lost') {
      r.active += 1;
    }
  }

  const sums = new Map<string, number>();
  for (const rec of records) {
    const owner = dealOwner.get(rec.dealId);
    if (!owner) continue;
    const r = row(owner);
    r.meetings += 1;
    if (!r.repId && rec.repId) r.repId = rec.repId;
    sums.set(owner, (sums.get(owner) ?? 0) + recordScore(rec));
  }

  const rows = [...map.values()];
  for (const r of rows) {
    r.winRate = r.total > 0 ? (r.won / r.total) * 100 : 0;
    r.callScore = r.meetings > 0 ? (sums.get(r.owner) ?? 0) / r.meetings : null;
  }
  return rows;
}

export function sortReps(rows: RepPerformance[], key: RepSortKey): RepPerformance[] {
  const pick = (r: RepPerformance): number =>
    key === 'closedRevenue' ? r.closedRevenue : key === 'winRate' ? r.winRate : r.callScore ?? -1;
  return [...rows].sort(
    (a, b) => pick(b) - pick(a) || b.closedRevenue - a.closedRevenue || a.owner.localeCompare(b.owner)
  );
}

export function buildTeamTotals(deals: Deal[], records: MeetingRecord[]): TeamTotals {
  const total = deals.length;
  const won = deals.filter((d) => d.stage === 'won');
  const active = deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost').length;
  const revenue = won.reduce((s, d) => s + safeValue(d.value), 0);
  return {
    total,
    won: won.length,
    active,
    revenue,
    winRate: total ? (won.length / total) * 100 : 0,
    meetings: records.length,
  };
}

export type CoachingSkill = 'discovery' | 'objection' | 'closing' | 'rapport';

export interface CoachingFix {
  id: string;
  skill: CoachingSkill | 'followup';
  /** Weakest-skill team average (0-100), or overdue count for follow-up fix. */
  metric: number;
  /** Real A4 record the fix is anchored to, when one exists. */
  recordId: string | null;
  company: string | null;
  repId: string | null;
  owner: string | null;
}

const SKILLS: CoachingSkill[] = ['discovery', 'objection', 'closing', 'rapport'];

/**
 * Derive up to 3 coaching fixes: the two weakest team skills (each anchored to the
 * lowest-scoring real A4 record for that skill) plus the A6 overdue follow-up fix.
 */
export function buildCoachingFixes(
  deals: Deal[],
  records: MeetingRecord[],
  alerts: FollowUpAlert[]
): CoachingFix[] {
  const dealById = new Map(deals.map((d) => [d.id, d]));
  const fixes: CoachingFix[] = [];

  if (records.length > 0) {
    const avg = SKILLS.map((k) => ({
      k,
      v: records.reduce((s, r) => s + (Number.isFinite(r.skills[k]) ? r.skills[k] : 0), 0) / records.length,
    })).sort((a, b) => a.v - b.v);
    for (const { k, v } of avg.slice(0, 2)) {
      const worst = [...records].sort((a, b) => a.skills[k] - b.skills[k])[0];
      const deal = dealById.get(worst.dealId);
      fixes.push({
        id: `skill-${k}`,
        skill: k,
        metric: v,
        recordId: worst.id,
        company: deal?.company ?? null,
        repId: worst.repId || null,
        owner: deal?.owner ?? null,
      });
    }
  }

  const overdue = alerts.filter((a) => a.bucket === 'overdue');
  if (overdue.length > 0 || fixes.length < 3) {
    const top = overdue[0] ?? alerts[0];
    const rec = top ? records.find((r) => r.dealId === top.dealId) : undefined;
    fixes.push({
      id: 'followup',
      skill: 'followup',
      metric: overdue.length,
      recordId: rec?.id ?? null,
      company: top?.company ?? null,
      repId: rec?.repId ?? null,
      owner: top?.owner ?? null,
    });
  }
  return fixes.slice(0, 3);
}
