import { TEAM_REPS } from '../mock-data';
import { buildDefaultCoachingPlan } from '../seedMeetings';
import { selectRecordsByRep } from '../selectors';
import type {
  CoachingPlan,
  Deal,
  IndustryPreset,
  MeetingRecord,
  MeetingSkillKey,
  MeetingSkills,
  MeetingStage,
  TeamRep,
} from '../types';
import { formatBangkokDate } from './winloss';

export const SKILL_LABELS_TH: Record<MeetingSkillKey, string> = {
  discovery: 'การค้นหาปัญหา (Discovery)',
  objection: 'การรับมือข้อโต้แย้ง (Objection)',
  closing: 'การปิดนัดและขั้นตอนถัดไป (Closing)',
  rapport: 'การสร้างความไว้วางใจ (Rapport)',
};

export const SKILL_SHORT_LABELS: Record<MeetingSkillKey, string> = {
  discovery: 'Discovery',
  objection: 'Objection',
  closing: 'Closing',
  rapport: 'Rapport',
};

export const SKILL_KEYS: readonly MeetingSkillKey[] = [
  'discovery',
  'objection',
  'closing',
  'rapport',
] as const;

export interface RepEvidenceSummary {
  id: string;
  dealId: string;
  company: string;
  stage: MeetingStage;
  stageLabel: string;
  recordedAt: string;
  recordedAtBangkok: string;
  summary: string;
  primaryObjection?: string;
  skills: MeetingSkills;
  avgSkill: number;
}

export interface RepCoachingProfile {
  rep: TeamRep;
  a4RecordCount: number;
  hasA4Data: boolean;
  skillAverages: MeetingSkills;
  overallSkillAvg: number;
  weakestSkills: Array<{
    key: MeetingSkillKey;
    label: string;
    shortLabel: string;
    score: number;
  }>;
  strongestSkill: {
    key: MeetingSkillKey;
    label: string;
    shortLabel: string;
    score: number;
  };
  plan: CoachingPlan;
  basedOnRecordIds: string[];
  evidenceRecords: RepEvidenceSummary[];
  managerChecklist: string[];
}

export interface TeamCoachingSummary {
  avgScore: number;
  passCount: number;
  needsDrillCount: number;
  totalCalls: number;
  totalA4Records: number;
  teamSkillAverages: MeetingSkills;
}

function computeAverageSkills(
  records: MeetingRecord[],
  fallbackScore: number
): MeetingSkills {
  if (records.length === 0) {
    return {
      discovery: fallbackScore,
      objection: Math.max(45, fallbackScore - 3),
      closing: Math.max(45, fallbackScore - 4),
      rapport: Math.min(98, fallbackScore + 4),
    };
  }

  const totals = records.reduce(
    (acc, rec) => ({
      discovery: acc.discovery + (rec.skills.discovery ?? 0),
      objection: acc.objection + (rec.skills.objection ?? 0),
      closing: acc.closing + (rec.skills.closing ?? 0),
      rapport: acc.rapport + (rec.skills.rapport ?? 0),
    }),
    { discovery: 0, objection: 0, closing: 0, rapport: 0 }
  );

  return {
    discovery: Math.round(totals.discovery / records.length),
    objection: Math.round(totals.objection / records.length),
    closing: Math.round(totals.closing / records.length),
    rapport: Math.round(totals.rapport / records.length),
  };
}

export function deriveTeamCoachingProfiles(params: {
  reps?: TeamRep[];
  meetingRecords: MeetingRecord[];
  coachingPlans: CoachingPlan[];
  deals: Deal[];
  activePreset: IndustryPreset;
}): RepCoachingProfile[] {
  const {
    reps = TEAM_REPS,
    meetingRecords,
    coachingPlans,
    deals,
    activePreset,
  } = params;

  const dealMap = new Map<string, Deal>(deals.map((d) => [d.id, d]));
  const planMap = new Map<string, CoachingPlan>(
    coachingPlans.map((p) => [p.repId, p])
  );
  const heat = activePreset.team.objectionHeatmap;
  const baseVal = activePreset.defaultDealValue;

  return reps.map((baseRep, idx) => {
    const repRecords = selectRecordsByRep(meetingRecords, baseRep.id).sort(
      (a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)
    );
    const hasA4Data = repRecords.length > 0;
    const skillAverages = computeAverageSkills(repRecords, baseRep.score);
    const overallSkillAvg = Math.round(
      (skillAverages.discovery +
        skillAverages.objection +
        skillAverages.closing +
        skillAverages.rapport) /
        4
    );

    const rankedSkills = SKILL_KEYS.map((key) => ({
      key,
      label: SKILL_LABELS_TH[key],
      shortLabel: SKILL_SHORT_LABELS[key],
      score: skillAverages[key],
    })).sort((a, b) => a.score - b.score);

    const weakestSkills = rankedSkills.slice(0, 2);
    const strongestSkill = rankedSkills[rankedSkills.length - 1];

    const storedPlan = planMap.get(baseRep.id);
    const effectivePlan: CoachingPlan =
      storedPlan &&
      storedPlan.basedOnRecordIds.length === repRecords.length &&
      storedPlan.d30.length > 0
        ? storedPlan
        : buildDefaultCoachingPlan(baseRep.id, meetingRecords);

    const basedOnRecordIds =
      effectivePlan.basedOnRecordIds.length > 0
        ? effectivePlan.basedOnRecordIds
        : repRecords.map((r) => r.id);

    const latestA4Objection = repRecords
      .flatMap((r) => r.objections)
      .map((o) => o.text)
      .find((t) => Boolean(t && t.trim()));

    const seedDeal = activePreset.sampleDeals[idx];
    const resolvedRole =
      seedDeal?.owner.match(/\(([^)]+)\)/)?.[1] ??
      baseRep.role ??
      activePreset.label.slice(0, 14);
    const resolvedScore = hasA4Data ? overallSkillAvg : baseRep.score;
    const resolvedStatus: 'PASS' | 'NEEDS_DRILL' =
      resolvedScore >= 80 ? 'PASS' : 'NEEDS_DRILL';
    const resolvedObjection =
      latestA4Objection ?? heat[idx]?.category ?? baseRep.recentObjection;

    const primaryWeak = weakestSkills[0];
    const resolvedCoachingFocus = hasA4Data
      ? `ยกระดับ ${primaryWeak.shortLabel} (เฉลี่ย ${primaryWeak.score}/100 จาก ${repRecords.length} บันทึกประชุม A4)`
      : baseRep.coachingFocus;
    const resolvedTopStrength = hasA4Data
      ? `${strongestSkill.label} โดดเด่น (${strongestSkill.score}/100)`
      : baseRep.topStrength;

    const enrichedRep: TeamRep = {
      ...baseRep,
      role: resolvedRole,
      score: resolvedScore,
      status: resolvedStatus,
      avgDealValue: seedDeal?.value ?? baseVal,
      topStrength: resolvedTopStrength,
      coachingFocus: resolvedCoachingFocus,
      recentObjection: resolvedObjection,
    };

    const evidenceRecords: RepEvidenceSummary[] = repRecords.map((rec) => {
      const linkedDeal = dealMap.get(rec.dealId);
      const recAvg = Math.round(
        (rec.skills.discovery +
          rec.skills.objection +
          rec.skills.closing +
          rec.skills.rapport) /
          4
      );
      return {
        id: rec.id,
        dealId: rec.dealId,
        company: linkedDeal?.company ?? `ดีล ${rec.dealId}`,
        stage: rec.stage,
        stageLabel:
          rec.stage === 'proposal' ? 'Proposal Meeting' : 'First Meeting',
        recordedAt: rec.recordedAt,
        recordedAtBangkok: formatBangkokDate(rec.recordedAt),
        summary: rec.mom.summary,
        primaryObjection: rec.objections[0]?.text,
        skills: rec.skills,
        avgSkill: recAvg,
      };
    });

    const latestRecRef = evidenceRecords[0];
    const managerChecklist: string[] = [
      `ชื่นชมจุดแข็งจากข้อมูลจริง: ${enrichedRep.topStrength}`,
      latestRecRef
        ? `ทบทวนบันทึกประชุม A4 (${latestRecRef.id} · ${latestRecRef.recordedAtBangkok}) ช่วงรับมือประเด็น "${resolvedObjection.slice(0, 72)}"`
        : `ทบทวนแนวทางรับมือข้อโต้แย้งหลักของกลุ่ม ${activePreset.label}: "${resolvedObjection.slice(0, 72)}"`,
      `โฟกัสแผน 30 วันแรก: ${effectivePlan.d30[0] ?? resolvedCoachingFocus}`,
      resolvedStatus === 'PASS'
        ? `มอบหมายบันทึกต้นแบบ Leader Benchmark สำหรับทักษะ ${strongestSkill.shortLabel} ให้ทีมใช้ฝึกซ้อม`
        : `ส่งเข้าซ้อมโจทย์ ${primaryWeak.shortLabel} ใน A10 Role-Play Studio ให้ได้คะแนน >= 80 และทำแบบทดสอบ A9 Quiz`,
    ];

    return {
      rep: enrichedRep,
      a4RecordCount: repRecords.length,
      hasA4Data,
      skillAverages,
      overallSkillAvg,
      weakestSkills,
      strongestSkill,
      plan: {
        ...effectivePlan,
        basedOnRecordIds,
      },
      basedOnRecordIds,
      evidenceRecords,
      managerChecklist,
    };
  });
}

export function summarizeTeamCoaching(
  profiles: RepCoachingProfile[]
): TeamCoachingSummary {
  if (profiles.length === 0) {
    return {
      avgScore: 0,
      passCount: 0,
      needsDrillCount: 0,
      totalCalls: 0,
      totalA4Records: 0,
      teamSkillAverages: {
        discovery: 0,
        objection: 0,
        closing: 0,
        rapport: 0,
      },
    };
  }

  const avgScore = Math.round(
    profiles.reduce((sum, p) => sum + p.rep.score, 0) / profiles.length
  );
  const passCount = profiles.filter((p) => p.rep.status === 'PASS').length;
  const needsDrillCount = profiles.length - passCount;
  const totalCalls = profiles.reduce((sum, p) => sum + p.rep.callsCount, 0);
  const totalA4Records = profiles.reduce((sum, p) => sum + p.a4RecordCount, 0);

  const teamSkillAverages: MeetingSkills = {
    discovery: Math.round(
      profiles.reduce((s, p) => s + p.skillAverages.discovery, 0) /
        profiles.length
    ),
    objection: Math.round(
      profiles.reduce((s, p) => s + p.skillAverages.objection, 0) /
        profiles.length
    ),
    closing: Math.round(
      profiles.reduce((s, p) => s + p.skillAverages.closing, 0) /
        profiles.length
    ),
    rapport: Math.round(
      profiles.reduce((s, p) => s + p.skillAverages.rapport, 0) /
        profiles.length
    ),
  };

  return {
    avgScore,
    passCount,
    needsDrillCount,
    totalCalls,
    totalA4Records,
    teamSkillAverages,
  };
}
