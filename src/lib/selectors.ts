import type {
  AgentId,
  CoachingPlan,
  CrmDraft,
  Deal,
  DealOutcome,
  KnowledgeBase,
  MeetingObjection,
  MeetingRecord,
  MeetingStage,
  ObjectionCategory,
  RoleplayRecord,
  StuckQuestion,
} from './types';

export interface ObjectionWithContext extends MeetingObjection {
  recordId: string;
  dealId: string;
  repId: string;
  recordedAt: string;
  stage: MeetingStage;
}

export interface StuckQuestionWithContext extends StuckQuestion {
  recordId: string;
  dealId: string;
  repId: string;
  recordedAt: string;
  stage: MeetingStage;
}

export interface MeetingRecordFilter {
  stage?: MeetingStage | 'all';
  days?: number | 'all';
  query?: string;
  repId?: string;
  dealId?: string;
  now?: Date;
}

export interface AgentHubCountsState {
  deals: Deal[];
  meetingRecords: MeetingRecord[];
  crmDrafts: CrmDraft[];
  outcomes: DealOutcome[];
  coachingPlans: CoachingPlan[];
  knowledge: KnowledgeBase;
  roleplayHistory: RoleplayRecord[];
  actionedInsightIds?: string[];
}

export interface AgentHubCounts extends Record<AgentId, number> {
  totalRecords: number;
  pendingDrafts: number;
  unansweredQuestions: number;
  wonCount: number;
  lostCount: number;
  kbCount: number;
}

export function selectRecordsByRep(
  records: MeetingRecord[],
  repId: string
): MeetingRecord[] {
  if (!repId) return [];
  return records.filter((rec) => rec.repId === repId);
}

export function selectRecordsByDeal(
  records: MeetingRecord[],
  dealId: string
): MeetingRecord[] {
  if (!dealId) return [];
  return records.filter((rec) => rec.dealId === dealId);
}

export function selectObjections(
  records: MeetingRecord[],
  category?: ObjectionCategory
): ObjectionWithContext[] {
  const out: ObjectionWithContext[] = [];
  for (const rec of records) {
    for (const obj of rec.objections) {
      if (category && obj.category !== category) continue;
      out.push({
        ...obj,
        recordId: rec.id,
        dealId: rec.dealId,
        repId: rec.repId,
        recordedAt: rec.recordedAt,
        stage: rec.stage,
      });
    }
  }
  return out;
}

export function selectStuckQuestions(
  records: MeetingRecord[],
  options?: { unansweredOnly?: boolean; productId?: string }
): StuckQuestionWithContext[] {
  const out: StuckQuestionWithContext[] = [];
  for (const rec of records) {
    for (const sq of rec.stuckQuestions) {
      if (options?.unansweredOnly && sq.answered) continue;
      if (options?.productId && sq.productId !== options.productId) continue;
      out.push({
        ...sq,
        recordId: rec.id,
        dealId: rec.dealId,
        repId: rec.repId,
        recordedAt: rec.recordedAt,
        stage: rec.stage,
      });
    }
  }
  return out;
}

export function selectPendingCrmDrafts(
  drafts: CrmDraft[],
  dealId?: string
): CrmDraft[] {
  return drafts.filter((draft) => {
    if (draft.status !== 'draft') return false;
    if (dealId && draft.dealId !== dealId) return false;
    return true;
  });
}

export function filterMeetingRecords(
  records: MeetingRecord[],
  filter: MeetingRecordFilter = {}
): MeetingRecord[] {
  const nowMs =
    filter.now instanceof Date && !Number.isNaN(filter.now.getTime())
      ? filter.now.getTime()
      : Date.now();
  const q = filter.query?.trim().toLowerCase() ?? '';
  const cutoffMs =
    typeof filter.days === 'number' &&
    Number.isFinite(filter.days) &&
    filter.days > 0
      ? nowMs - filter.days * 86_400_000
      : null;

  return records.filter((rec) => {
    if (filter.stage && filter.stage !== 'all' && rec.stage !== filter.stage) {
      return false;
    }
    if (filter.repId && rec.repId !== filter.repId) {
      return false;
    }
    if (filter.dealId && rec.dealId !== filter.dealId) {
      return false;
    }
    if (cutoffMs !== null) {
      const recMs = Date.parse(rec.recordedAt);
      if (!Number.isNaN(recMs) && recMs < cutoffMs) {
        return false;
      }
    }
    if (q) {
      const haystack = [
        rec.id,
        rec.dealId,
        rec.repId,
        rec.mom.summary,
        ...rec.mom.painPoints,
        ...rec.mom.nextSteps,
        ...rec.objections.map((o) => o.text),
        ...rec.stuckQuestions.map((s) => s.question),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

export function isKnowledgeBaseEmpty(kb: KnowledgeBase | null | undefined): boolean {
  if (!kb) return true;
  const hasWebsite = Boolean(kb.websiteUrl && kb.websiteUrl.trim().length > 0);
  const hasFanpage = Boolean(kb.fanpageUrl && kb.fanpageUrl.trim().length > 0);
  const hasFiles = Array.isArray(kb.productFiles) && kb.productFiles.length > 0;
  const hasCases = Array.isArray(kb.caseStudies) && kb.caseStudies.length > 0;
  return !(hasWebsite || hasFanpage || hasFiles || hasCases);
}

export function selectAgentHubCounts(
  state: AgentHubCountsState
): AgentHubCounts {
  const totalRecords = state.meetingRecords.length;
  const pendingDrafts = selectPendingCrmDrafts(state.crmDrafts).length;
  const unansweredQuestions = selectStuckQuestions(state.meetingRecords, {
    unansweredOnly: true,
  }).length;
  const wonCount = state.outcomes.filter((o) => o.result === 'won').length;
  const lostCount = state.outcomes.filter((o) => o.result === 'lost').length;
  const kbCount =
    (state.knowledge.productFiles?.length ?? 0) +
    (state.knowledge.caseStudies?.length ?? 0);
  const prepBriefCount = state.deals.filter((d) => Boolean(d.prepBrief)).length;
  const proposalCount = state.deals.filter(
    (d) => d.stage === 'proposal' || d.stage === 'negotiation'
  ).length;
  const totalObjections = selectObjections(state.meetingRecords).length;

  return {
    A1: state.deals.length,
    A2: prepBriefCount,
    A3: kbCount + proposalCount,
    A4: totalRecords,
    A5: pendingDrafts,
    A6: state.outcomes.length,
    A7: state.coachingPlans.length,
    A8: totalObjections,
    A9: unansweredQuestions,
    A10: state.roleplayHistory.length,
    A11: state.deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost').length,
    totalRecords,
    pendingDrafts,
    unansweredQuestions,
    wonCount,
    lostCount,
    kbCount,
  };
}
