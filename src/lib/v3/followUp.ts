import type { Deal } from '../types';

export type AlertBucket = 'overdue' | 'today' | 'week';

export interface FollowUpAlert {
  dealId: string;
  company: string;
  owner: string;
  stage: Deal['stage'];
  dueDate: string;
  bucket: AlertBucket;
  /** Positive = days late, negative = days remaining. */
  daysLate: number;
  isProposalStage: boolean;
}

const BUCKET_ORDER: Record<AlertBucket, number> = { overdue: 0, today: 1, week: 2 };

function isoToDayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map((x) => Number(x));
  if (!y || !m || !d) return Number.NaN;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * A6: derive follow-up alerts from CRM deals. Priority: overdue > today > this week (7 days).
 * Proposal / negotiation deals rank first inside the same bucket.
 */
export function buildFollowUpAlerts(deals: Deal[], todayIso: string): FollowUpAlert[] {
  const today = isoToDayNumber(todayIso);
  const out: FollowUpAlert[] = [];
  for (const deal of deals) {
    if (deal.stage === 'won' || deal.stage === 'lost') continue;
    const due = isoToDayNumber(deal.nextFollowUpDate);
    const diff = Number.isNaN(due) ? 0 : today - due;
    let bucket: AlertBucket | null = null;
    if (deal.isOverdue || diff > 0) bucket = 'overdue';
    else if (diff === 0) bucket = 'today';
    else if (diff >= -7) bucket = 'week';
    if (!bucket) continue;
    out.push({
      dealId: deal.id,
      company: deal.company,
      owner: deal.owner,
      stage: deal.stage,
      dueDate: deal.nextFollowUpDate,
      bucket,
      daysLate: Math.max(diff, bucket === 'overdue' ? 1 : diff),
      isProposalStage: deal.stage === 'proposal' || deal.stage === 'negotiation',
    });
  }
  out.sort((a, b) => {
    const bo = BUCKET_ORDER[a.bucket] - BUCKET_ORDER[b.bucket];
    if (bo !== 0) return bo;
    if (a.isProposalStage !== b.isProposalStage) return a.isProposalStage ? -1 : 1;
    return b.daysLate - a.daysLate;
  });
  return out;
}

/** Badge count = overdue + today (matches the topbar bell). */
export function countUrgentAlerts(alerts: FollowUpAlert[]): number {
  return alerts.filter((a) => a.bucket !== 'week').length;
}
