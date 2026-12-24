'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Award,
  BookOpenCheck,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  Database,
  FileText,
  GraduationCap,
  Headphones,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  UserCog,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AgentBadge, AgentHeader } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { RoleplayProgressSection } from '@/components/team/RoleplayProgressSection';
import { ShadowLearningCard } from '@/components/team/ShadowLearningCard';
import { TeamMembersPanel } from '@/components/team/TeamMembersPanel';
import {
  SKILL_KEYS,
  SKILL_SHORT_LABELS,
  deriveTeamCoachingProfiles,
  summarizeTeamCoaching,
  type RepCoachingProfile,
} from '@/lib/agents/coaching';
import {
  buildProductTrainingQuiz,
  type QuizSourceType,
} from '@/lib/agents/quiz';
import { anonymizeTextForPdpa } from '@/lib/agents/roleplay';
import { formatBangkokDate } from '@/lib/agents/winloss';
import {
  buildManagerOneOnOneBriefs,
  sanitizeForUrl,
} from '@/lib/managerPipelineAudit';
import { safeGet } from '@/lib/storage';
import {
  TEMP_META,
  formatCompactThb,
  formatDuration,
  formatNumber,
} from '@/lib/formatters';
import { buildCallFeedFromPreset } from '@/lib/industryPresets';
import { TEAM_REPS } from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type { CallFeedItem } from '@/lib/types';

const SOURCE_BADGE_STYLES: Record<QuizSourceType, string> = {
  a4_gap: 'border-amber-200 bg-amber-50 text-amber-800',
  kb: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  preset: 'border-slate-200 bg-slate-100 text-slate-600',
};

const REP_TARGETS_STORAGE_KEY = 'cso.a5.rep_targets';
const DEFAULT_REP_TARGET = 1_500_000;

function ManagerOneOnOneSection() {
  const { deals, meetingRecords, hydrated } = useSalesOS();
  const [savedTargets, setSavedTargets] = useState<Record<string, unknown>>({});

  // Set after mount: overdue counts depend on today, which static HTML cannot know.
  const [auditNow, setAuditNow] = useState<Date | null>(null);
  useEffect(() => setAuditNow(new Date()), []);

  // Targets are edited on the A5 Manager Audit page; this view only reads them.
  useEffect(() => {
    if (!hydrated) return;
    try {
      const parsed: unknown = JSON.parse(
        safeGet('local', REP_TARGETS_STORAGE_KEY) ?? '{}'
      );
      if (parsed && typeof parsed === 'object') {
        setSavedTargets(parsed as Record<string, unknown>);
      }
    } catch {
      setSavedTargets({});
    }
  }, [hydrated]);

  const briefs = useMemo(() => {
    if (!auditNow) return [];
    const targets: Record<string, number> = {};
    const teamMap: Record<string, string> = {};
    for (const deal of deals) {
      const owner = deal.owner?.trim() || '-';
      const saved = savedTargets[owner];
      targets[owner] =
        typeof saved === 'number' && Number.isFinite(saved) && saved >= 0
          ? saved
          : DEFAULT_REP_TARGET;
      const team = owner.match(/\(([^()]+)\)\s*$/)?.[1]?.trim();
      if (team) teamMap[owner] = team;
    }
    return buildManagerOneOnOneBriefs(deals, meetingRecords, targets, {
      teamMap,
      now: auditNow,
    });
  }, [deals, meetingRecords, savedTargets, auditNow]);

  const list = (title: string, items: string[], empty: string, tone: string) => (
    <div>
      <p className={`text-xs font-semibold ${tone}`}>{title}</p>
      {items.length === 0 ? (
        <p className="mt-1 text-xs text-slate-400">{empty}</p>
      ) : (
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-relaxed text-slate-700 tabular-nums">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm font-semibold text-[#09090B]">
          สรุปคุย 1:1 สำหรับ Sales Manager (เสียงอัด A4 + Pipeline A5)
        </h2>
        <HelpTip
          title="สรุปเตรียมคุย 1:1"
          what="รวมคะแนนจากบันทึกประชุม A4 กับยอดและดีลค้างใน Pipeline A5 ของแต่ละคน"
          when="เปิดก่อนคุย 1:1 รายสัปดาห์"
          result="กดส่งไปซ้อมเพื่อเปิด A10 พร้อมโจทย์ของคนนั้น"
        />
      </div>
      <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
        เป้ารายคนแก้ได้ที่หน้า A5 หากยังไม่ตั้งจะใช้เป้าตัวอย่าง{' '}
        {formatNumber(DEFAULT_REP_TARGET)} บาท
      </p>

      {!auditNow ? (
        <div role="status" className="mt-4 grid animate-pulse grid-cols-1 gap-4 lg:grid-cols-2">
          <span className="sr-only">กำลังคำนวณสรุปคุย 1:1</span>
          <div className="h-48 rounded-xl bg-slate-100" />
          <div className="h-48 rounded-xl bg-slate-100" />
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {briefs.map((b) => (
          <article
            key={b.rep}
            className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200/90 bg-slate-50/40 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#09090B]">{b.rep}</p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  ทีม {b.team} · บันทึกประชุม {b.meetingCount} รายการ
                </p>
              </div>
              <div className="flex gap-4 text-right tabular-nums">
                <div>
                  <p className="text-[11px] text-slate-500">Attainment</p>
                  <p className="text-lg font-semibold text-[#1D4ED8]">
                    {b.target > 0 ? `${b.attainmentPct}%` : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Avg Call Score</p>
                  <p className="text-lg font-semibold text-[#09090B]">
                    {b.avgCallScore ?? '-'}
                  </p>
                </div>
              </div>
            </div>

            {list('ทำเรื่องไหนได้ดี (Strengths)', b.strengths, 'ยังไม่มีข้อมูลเพียงพอ', 'text-emerald-700')}
            {list('ต้องปรับปรุงเรื่องไหน (Improvements)', b.improvements, 'ไม่มีประเด็นเร่งด่วน', 'text-amber-800')}
            {list('คำถามชวนคุย 1:1', b.coachingQuestions, '-', 'text-[#1D4ED8]')}

            <Link
              href={`/roleplay?rep=${encodeURIComponent(b.rep)}&objection=${encodeURIComponent(
                sanitizeForUrl(
                  b.topMissedObjection || b.recommendedRoleplayTopic,
                  deals,
                  meetingRecords
                )
              )}`}
              className="mt-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Headphones className="h-3.5 w-3.5" strokeWidth={1.75} />
              ส่งไปซ้อมใน A10 Role-Play
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export default function TeamCommandPage() {
  const router = useRouter();
  const {
    persona,
    activePreset,
    deals,
    meetingRecords,
    coachingPlans,
    knowledge,
    roleplayHistory,
    coachingChecks,
    setCoachingChecks,
    setRematchContext,
    setOpenDrawer,
  } = useSalesOS();

  const [activeTab, setActiveTab] = useState<'command' | 'quiz'>('command');
  const [coachingRepId, setCoachingRepId] = useState<string | null>(null);
  const [selectedCall, setSelectedCall] = useState<CallFeedItem | null>(null);
  const [expandedObjectionId, setExpandedObjectionId] = useState<string | null>(
    null
  );

  // Dynamic Product Training Quiz state
  const [extraSpec, setExtraSpec] = useState('');
  const [appliedSpec, setAppliedSpec] = useState('');
  const [generatedNotice, setGeneratedNotice] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      const rep = params.get('rep');
      if (rep) setCoachingRepId(rep);
      if (tab === 'quiz') {
        setActiveTab('quiz');
      } else if (tab === 'coaching' || tab === 'command') {
        setActiveTab('command');
      }
    };
    syncFromUrl();
    window.addEventListener('cso:navtab', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('cso:navtab', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, []);

  useEffect(() => {
    if (!coachingRepId && !selectedCall) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCoachingRepId(null);
        setSelectedCall(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [coachingRepId, selectedCall]);

  // A7: Derive real rep skill metrics & 30-60-90 plans from A4 meetingRecords + coachingPlans + TEAM_REPS
  const coachingProfiles = useMemo(
    () =>
      deriveTeamCoachingProfiles({
        reps: TEAM_REPS,
        meetingRecords,
        coachingPlans,
        deals,
        activePreset,
      }),
    [meetingRecords, coachingPlans, deals, activePreset]
  );

  const dynamicReps = useMemo(
    () => coachingProfiles.map((p) => p.rep),
    [coachingProfiles]
  );

  const teamSummary = useMemo(
    () => summarizeTeamCoaching(coachingProfiles),
    [coachingProfiles]
  );

  const activeCoachingProfile = useMemo<RepCoachingProfile | null>(
    () =>
      coachingRepId
        ? coachingProfiles.find((p) => p.rep.id === coachingRepId) ?? null
        : null,
    [coachingProfiles, coachingRepId]
  );

  // Merge live A4 meetingRecords at the top of the call feed alongside preset call feed
  const callFeed = useMemo<CallFeedItem[]>(() => {
    const presetCalls = buildCallFeedFromPreset(activePreset);
    if (meetingRecords.length === 0) return presetCalls;

    const dealMap = new Map(deals.map((d) => [d.id, d]));
    const repMap = new Map(TEAM_REPS.map((r) => [r.id, r]));

    const a4Calls: CallFeedItem[] = [...meetingRecords]
      .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))
      .slice(0, 5)
      .map((rec) => {
        const deal = dealMap.get(rec.dealId);
        const rep = repMap.get(rec.repId);
        const avg = Math.round(
          (rec.skills.discovery +
            rec.skills.objection +
            rec.skills.closing +
            rec.skills.rapport) /
            4
        );
        return {
          id: rec.id,
          repName: rep ? `${rep.name} (${rep.role})` : rec.repId,
          company: deal?.company ?? `ดีล ${rec.dealId}`,
          contactName:
            deal?.contactName ??
            rec.mom.decisionMakers[0] ??
            'ผู้มีอำนาจตัดสินใจ',
          durationSec: (rec.durationMin ?? 25) * 60,
          timestamp: formatBangkokDate(rec.recordedAt),
          temp: avg >= 78 ? 'hot' : avg >= 62 ? 'warm' : 'cold',
          score: avg,
          summary: rec.mom.summary,
          keyObjection:
            rec.objections[0]?.text ??
            rec.stuckQuestions[0]?.question ??
            'ไม่มีข้อโต้แย้งค้าง',
          momHighlight:
            rec.mom.nextSteps.join(' | ') || 'รอนัดหมายขั้นตอนถัดไป',
        };
      });

    return a4Calls;
  }, [activePreset, meetingRecords, deals]);

  const heatmapData = useMemo(() => {
    return activePreset.team.objectionHeatmap;
  }, [activePreset]);

  const maxHeatmapPct = useMemo(() => {
    return Math.max(
      35,
      ...heatmapData.map((item) => item.percentage)
    );
  }, [heatmapData]);

  // Dynamic Product Training Quiz from real A4 stuckQuestions + KnowledgeBase + activePreset
  const trainingContent = useMemo(
    () =>
      buildProductTrainingQuiz({
        meetingRecords,
        knowledge,
        persona,
        activePreset,
        extraSpec: appliedSpec,
      }),
    [meetingRecords, knowledge, persona, activePreset, appliedSpec]
  );

  const quizScore = useMemo(() => {
    const total = trainingContent.questions.length;
    if (total === 0) return { correct: 0, total: 0, pct: 0 };
    const correct = trainingContent.questions.filter(
      (q) => answers[q.id] === q.correctIndex
    ).length;
    const pct = Math.round((correct / total) * 100);
    return { correct, total, pct };
  }, [answers, trainingContent.questions]);

  const handleGenerateTraining = () => {
    setAppliedSpec(extraSpec);
    setAnswers({});
    setSubmitted(false);
    setGeneratedNotice(
      `อัปเดตบทเรียน 4 เสาหลักและข้อสอบ ${trainingContent.questions.length} ข้อจาก A4 Hub + คลัง KB เรียบร้อยแล้ว`
    );
    window.setTimeout(() => setGeneratedNotice(null), 2600);
  };

  const toggleChecklistPoint = (repId: string, idx: number) => {
    const key = `${repId}-${idx}`;
    setCoachingChecks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // PDPA-safe handoff to A10 Role-Play Studio
  const sendProfileToRolePlay = (profile: RepCoachingProfile) => {
    const cleanObj = anonymizeTextForPdpa(
      profile.rep.recentObjection,
      deals,
      meetingRecords
    );
    const weakTag = profile.weakestSkills[0]
      ? `${profile.weakestSkills[0].shortLabel} (${profile.weakestSkills[0].score}/100)`
      : profile.rep.coachingFocus;

    setRematchContext({
      company: `โจทย์ฝึกทักษะสายงาน ${profile.rep.role} [ปกปิดชื่อลูกค้าตาม PDPA]`,
      buyerLevel:
        profile.rep.role === 'B2B'
          ? 'procurement'
          : profile.rep.role === 'SDR'
          ? 'staff'
          : 'c_level',
      scenario: `จุดโฟกัส A8: ${weakTag}`,
      objectionToPractice: cleanObj,
      source: 'team',
    });
    setCoachingRepId(null);
    router.push('/roleplay');
  };

  const sendCallToRolePlay = (call: CallFeedItem) => {
    const cleanSummary = anonymizeTextForPdpa(
      call.summary,
      deals,
      meetingRecords
    );
    const cleanObjection = anonymizeTextForPdpa(
      call.keyObjection,
      deals,
      meetingRecords
    );

    setRematchContext({
      company: `เคสซ้อมแก้มือจากบันทึก ${call.id} [ปกปิดชื่อตาม PDPA]`,
      buyerLevel: 'manager',
      scenario: cleanSummary,
      objectionToPractice: cleanObjection,
      source: 'team',
    });
    setSelectedCall(null);
    router.push('/roleplay');
  };

  return (
    <div className="min-w-0 space-y-6 pb-24">
      {/* Primary A8 Sales Team Coach Bar + Subtle Optional Quiz Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('command')}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'command'
                ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-[0_1px_2px_rgba(29,78,216,0.18)]'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-[#EFF4FF] hover:text-[#1D4ED8]'
            }`}
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Sales Team Coach</span>
            <AgentBadge
              agent="A8"
              variant="inline"
              className={
                activeTab === 'command'
                  ? 'border-blue-400/60 bg-blue-500/30 text-white'
                  : ''
              }
            />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('quiz')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              activeTab === 'quiz'
                ? 'border-slate-300 bg-slate-100 text-slate-900'
                : 'border-slate-200/80 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>แบบทดสอบเสริม (Optional)</span>
          </button>
        </div>

        <HelpTip
          title="A8 · Sales Team Coach และ Shadow Learning"
          what="ศูนย์โค้ชทีมขายรายบุคคล 30-60-90 วันจากคะแนนบันทึกประชุมจริง (A8) พร้อมระบบ Shadow Learning ให้ Sales Manager สอนสไตล์ทีมให้ AI และปุ่มแบบทดสอบเสริมความรู้สินค้า"
          when="ใช้ประชุมโค้ช 1-on-1 รายสัปดาห์และบันทึกสไตล์การโค้ชของหัวหน้าทีมให้ AI นำไปใช้ช่วยทีมขาย"
          result="บันทึก Shadow Learning ซิงก์ขึ้น Cloud อัตโนมัติ ส่วนเช็กลิสต์โค้ชบันทึกใน Workspace และรวมในไฟล์สำรอง .json"
        />
      </div>

      {activeTab === 'command' ? (
        <>
          <ManagerOneOnOneSection />

          {/* Real Team Members & Invite Management (Cloud Workspace / Guest Sandbox) */}
          <TeamMembersPanel />

          {/* A8 Shadow Learning — Sales Manager Coaching Style */}
          <ShadowLearningCard />

          {/* Agent A8 Header + Shared Workspace Limitation Notice */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:px-6">
            <AgentHeader
              agent="A8"
              title="A8 · Sales Team Coach — โค้ชทีมขายและแผนพัฒนา 30-60-90 วัน"
              subtitle="วิเคราะห์ทักษะรายบุคคลจากบันทึกประชุม A4 สร้างแผนพัฒนา 30/60/90 วัน และนำสไตล์การโค้ชจาก Shadow Learning ไปช่วยยกระดับทีมขาย"
              rightSlot={
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
                  อ้างอิงบันทึก A4 ทั้งหมด {formatNumber(teamSummary.totalA4Records)}{' '}
                  รายการ
                </span>
              }
            />
            <p className="mt-2.5 text-[11px] text-slate-400">
              หมายเหตุ: ข้อมูลคะแนนโค้ชและเช็กลิสต์เก็บในเบราว์เซอร์เครื่องนี้สำหรับทีมบริหารใช้ร่วมกัน (Shared Local Workspace — ไม่มีระบบแยกสิทธิ์รายบัญชีบนเครื่องเดียวกัน)
            </p>
          </section>

          {/* Compact Team Summary Strip */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  คะแนนทักษะเฉลี่ยทีม (A4 + A8)
                </span>
                <Award className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatNumber(teamSummary.avgScore)} / 100
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Discovery {teamSummary.teamSkillAverages.discovery} · Objection{' '}
                {teamSummary.teamSkillAverages.objection} · Closing{' '}
                {teamSummary.teamSkillAverages.closing}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  ผ่านเกณฑ์พร้อมลงสนาม
                </span>
                <SlidersHorizontal
                  className="h-4 w-4 text-emerald-600"
                  strokeWidth={1.75}
                />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatNumber(teamSummary.passCount)} /{' '}
                {formatNumber(dynamicReps.length)} คน
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ต้องซ้อมเพิ่ม {formatNumber(teamSummary.needsDrillCount)} คน (เกณฑ์
                &gt;= 80)
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  สายโทร & บันทึกประชุม A4
                </span>
                <PhoneCall
                  className="h-4 w-4 text-slate-400"
                  strokeWidth={1.75}
                />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatNumber(teamSummary.totalCalls)} สาย
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ซิงก์บันทึก A4 จริง {formatNumber(meetingRecords.length)} รายการ (
                {activePreset.label})
              </p>
            </div>
          </section>

          {/* A7 Individual 30-60-90 Coaching Cards Grid */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <CalendarRange
                  className="h-4 w-4 text-blue-600"
                  strokeWidth={1.75}
                />
                <h2 className="text-sm font-semibold text-slate-900">
                  แผนพัฒนาทักษะรายบุคคล 30-60-90 วัน (A8 Coaching Cards)
                </h2>
                <HelpTip
                  title="การ์ดแผนโค้ช 30-60-90 วันจากข้อมูลจริง"
                  what="คำนวณคะแนนทักษะ 4 แกน (Discovery, Objection, Closing, Rapport) จากบันทึกประชุม A4 ของแต่ละคน แล้วจับคู่แผนพัฒนา 30/60/90 วันอัตโนมัติ"
                  when="ใช้ดูภาพรวมจุดอ่อนรายบุคคลและคลิก โค้ช 1-on-1 เพื่อเปิดเช็กลิสต์และหลักฐานบันทึกประชุม"
                  result="ทุกแผนระบุรหัสบันทึก A4 ต้นทาง (basedOnRecordIds) ที่ใช้วิเคราะห์อย่างโปร่งใส"
                />
              </div>
              <Link
                href="/record"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                เพิ่มบันทึกประชุมที่ A4
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {coachingProfiles.map((profile) => {
                const { rep } = profile;
                const isPass = rep.status === 'PASS';
                return (
                  <div
                    key={rep.id}
                    className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200/90 bg-slate-50/40 p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                            {rep.avatarInitials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {rep.name}{' '}
                              <span className="font-normal text-slate-500">
                                · {rep.role}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              หลักฐาน A4: {formatNumber(profile.a4RecordCount)} บันทึก
                              {profile.basedOnRecordIds.length > 0
                                ? ` (${profile.basedOnRecordIds.join(', ')})`
                                : ' (ค่าตั้งต้นทีม)'}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            isPass
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {formatNumber(rep.score)}/100
                        </span>
                      </div>

                      {/* 4-Skill Mini Meters */}
                      <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-lg border border-slate-200/80 bg-white p-2 text-center">
                        {SKILL_KEYS.map((sk) => {
                          const val = profile.skillAverages[sk];
                          const isFocus = profile.plan.focusSkills.includes(sk);
                          return (
                            <div key={sk} className="min-w-0">
                              <p className="truncate text-[10px] text-slate-500">
                                {SKILL_SHORT_LABELS[sk]}
                              </p>
                              <p
                                className={`mt-0.5 text-xs font-semibold tabular-nums ${
                                  isFocus
                                    ? 'text-amber-700'
                                    : val >= 80
                                    ? 'text-emerald-700'
                                    : 'text-slate-900'
                                }`}
                              >
                                {val}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {/* Compact 30 / 60 / 90 Timeline Preview */}
                      <div className="mt-3 space-y-1.5 text-xs">
                        <p className="line-clamp-1 text-slate-700">
                          <strong className="text-blue-700">30 วัน:</strong>{' '}
                          {profile.plan.d30[0]}
                        </p>
                        <p className="line-clamp-1 text-slate-600">
                          <strong className="text-sky-700">60 วัน:</strong>{' '}
                          {profile.plan.d60[0]}
                        </p>
                        <p className="line-clamp-1 text-slate-600">
                          <strong className="text-emerald-700">90 วัน:</strong>{' '}
                          {profile.plan.d90[0]}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                      <span className="truncate text-[11px] font-medium text-amber-800">
                        จุดที่ควรเน้น:{' '}
                        {profile.weakestSkills
                          .map((w) => `${w.shortLabel} (${w.score})`)
                          .join(', ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCoachingRepId(rep.id)}
                        className="inline-flex h-8 shrink-0 items-center rounded-lg border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50"
                      >
                        เปิดแผน 1-on-1
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Role-Play Progress & History (filtered by activePreset.id) */}
          <RoleplayProgressSection
            roleplayHistory={roleplayHistory}
            industryId={activePreset.id}
            industryLabel={activePreset.label}
            reps={dynamicReps}
            onStartRoleplay={() => router.push('/roleplay')}
          />

          {/* Main Grid: Team Leaderboard (7 cols) + Studio Objection Heatmap Bar List (5 cols) */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Team Leaderboard */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Team Leaderboard
                  </h2>
                  <HelpTip
                    title="อันดับคะแนนทีมขาย"
                    what="จัดอันดับความพร้อมของพนักงานขายตามคะแนนทักษะจากบันทึกประชุม A4 และ Win Rate"
                    when="ใช้คัดเลือกคนเข้าโค้ช 1-on-1 และวางแผน 30-60-90 วัน"
                    result="กดปุ่ม โค้ช 1-on-1 เพื่อเปิดแผน 30-60-90 วัน, เช็กลิสต์คุยกับลูกทีม และส่งซ้อม Role-Play"
                  />
                </div>
                <span className="text-xs text-slate-400">เกณฑ์ผ่าน &gt;= 80</span>
              </div>

              <div className="divide-y divide-slate-100">
                {coachingProfiles.map((profile) => {
                  const { rep } = profile;
                  const isPass = rep.status === 'PASS';
                  return (
                    <div
                      key={rep.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:px-6"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                          {rep.avatarInitials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {rep.name}{' '}
                            <span className="font-normal text-slate-400">
                              · {rep.role}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {formatNumber(rep.callsCount)} สาย · A4{' '}
                            {formatNumber(profile.a4RecordCount)} บันทึก · Win Rate{' '}
                            {formatNumber(rep.winRate)}% · เฉลี่ย{' '}
                            {formatCompactThb(rep.avgDealValue)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-sm font-semibold text-slate-900 tabular-nums">
                            {formatNumber(rep.score)}/100
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              isPass ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isPass ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                            />
                            {isPass ? 'PASS >= 80' : 'NEEDS DRILL'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCoachingRepId(rep.id)}
                          className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                        >
                          โค้ช 1-on-1
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Win/Loss Objection Heatmap (Studio Horizontal Bar List) */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Objection Heatmap
                  </h2>
                  <HelpTip
                    title="แผนที่ข้อโต้แย้งของทีม"
                    what="แสดงสัดส่วนข้อโต้แย้ง 5 อันดับแรกที่ลูกค้าพูดบ่อยที่สุด (รวม 100%) พร้อมอัตราชนะเมื่อรับมือได้"
                    when="ใช้วางแผนสคริปต์และหัวข้อซ้อมประจำสัปดาห์ให้ตรงจุดอ่อนจริง"
                    result="คลิกที่แต่ละข้อโต้แย้งเพื่อเปิดอ่านแนวทางตอบกลับมาตรฐานของทีม"
                  />
                </div>
                <span className="rounded-full bg-[#EFF4FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                  รวม 100%
                </span>
              </div>

              <div className="space-y-3.5">
                {heatmapData.map((item) => {
                  const barWidthPct = Math.min(
                    100,
                    Math.max(8, Math.round((item.percentage / maxHeatmapPct) * 100))
                  );
                  const isExpanded = expandedObjectionId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200/70 bg-slate-50/40 p-3 transition-colors hover:border-blue-200/80 hover:bg-[#EFF4FF]/25"
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedObjectionId((prev) =>
                            prev === item.id ? null : item.id
                          )
                        }
                        className="w-full text-left"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-xs font-semibold leading-snug text-slate-800">
                            {item.category}
                          </span>
                          <span className="shrink-0 rounded-full bg-[#EFF4FF] px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8] tabular-nums">
                            {formatNumber(item.percentage)}%
                          </span>
                        </div>

                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFF4FF]">
                          <div
                            className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
                            style={{ width: `${barWidthPct}%` }}
                          />
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="tabular-nums">
                            Win Rate เมื่อรับมือได้:{' '}
                            <strong className="font-semibold text-slate-700">
                              {formatNumber(item.winRateWhenHandled)}%
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-medium text-[#1D4ED8]">
                            {isExpanded ? 'ซ่อนแนวตอบ' : 'ดูแนวตอบ'}
                            <ChevronDown
                              className={`h-3 w-3 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                              strokeWidth={2}
                            />
                          </span>
                        </div>
                      </button>

                      {isExpanded ? (
                        <div className="mt-2.5 rounded-lg border border-blue-200/70 bg-[#EFF4FF]/60 px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                          <span className="font-semibold text-[#1D4ED8]">
                            แนวตอบ:{' '}
                          </span>
                          {item.sampleRebuttal}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Live Cloud PBX & A4 Meeting Feed */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Live Meeting & Cloud PBX Call Feed
                </h2>
                <AgentBadge agent="A4" variant="inline" />
                <HelpTip
                  title="ฟีดบันทึกประชุม A4 และสายโทร"
                  what="รวมบันทึกประชุมจาก A4 Recorder Hub ล่าสุดพร้อมคะแนนและข้อโต้แย้งหลัก"
                  when="ใช้สุ่มตรวจคุณภาพสายของทีมและดึงเคสจริงมาซ้อมแก้มือแบบปกปิดชื่อตาม PDPA"
                  result="คลิก ดู MoM เพื่ออ่านสรุป หรือกด ซ้อมแก้มือ เพื่อส่งเข้าห้อง A10 Role-Play"
                />
              </div>
              <span className="text-xs text-slate-400">ซิงก์จาก A4 Hub</span>
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                    <th className="px-6 py-3">วันที่ / เซลส์</th>
                    <th className="px-4 py-3">บริษัท / ลูกค้า</th>
                    <th className="px-4 py-3">ข้อโต้แย้งหลัก</th>
                    <th className="px-4 py-3 text-right">ความยาว</th>
                    <th className="px-4 py-3 text-right">คะแนน</th>
                    <th className="px-6 py-3 text-right">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {callFeed.map((call) => {
                    const tempInfo = TEMP_META[call.temp];
                    return (
                      <tr
                        key={call.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-6 py-3.5">
                          <p className="text-xs font-semibold text-slate-900 tabular-nums">
                            {call.timestamp}
                          </p>
                          <p className="text-xs text-slate-500">
                            {call.repName}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                            />
                            <p className="max-w-[210px] truncate font-medium text-slate-900">
                              {call.company}
                            </p>
                          </div>
                          <p className="pl-3.5 text-xs text-slate-500">
                            {call.contactName}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="max-w-[220px] truncate text-xs text-slate-600">
                            {call.keyObjection}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-slate-500 tabular-nums">
                          {formatDuration(call.durationSec)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              call.score >= 80
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {formatNumber(call.score)}/100
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedCall(call)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              <FileText
                                className="h-3.5 w-3.5 text-slate-400"
                                strokeWidth={1.75}
                              />
                              ดู MoM
                            </button>
                            <button
                              type="button"
                              onClick={() => sendCallToRolePlay(call)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                            >
                              <Headphones
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                              ซ้อมแก้มือ
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (<md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {callFeed.map((call) => {
                const tempInfo = TEMP_META[call.temp];
                return (
                  <div key={call.id} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${tempInfo.dot}`}
                          />
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {call.company}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          {call.timestamp} · {call.repName} ·{' '}
                          {formatDuration(call.durationSec)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-semibold tabular-nums ${
                          call.score >= 80
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {formatNumber(call.score)}/100
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      ข้อโต้แย้ง: {call.keyObjection}
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCall(call)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FileText
                          className="h-3.5 w-3.5 text-slate-400"
                          strokeWidth={1.75}
                        />
                        ดู MoM
                      </button>
                      <button
                        type="button"
                        onClick={() => sendCallToRolePlay(call)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        <Headphones
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                        />
                        ซ้อมแก้มือ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        /* =====================================================================
           TAB 2: DYNAMIC PRODUCT TRAINING QUIZ (A4 GAPS + KB)
           ===================================================================== */
        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 sm:text-[15px]">
                แบบทดสอบความรู้สินค้าจากคำถามจริง (ส่วนเสริม)
              </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenDrawer('onboarding')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
                  >
                    <Database
                      className="h-3.5 w-3.5 text-blue-600"
                      strokeWidth={1.75}
                    />
                    จัดการคลัง KB
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer('persona')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
                  >
                    <UserCog
                      className="h-3.5 w-3.5 text-slate-500"
                      strokeWidth={1.75}
                    />
                    แก้ไข Persona
                  </button>
                </div>
            </div>

            {/* Live A4 Gaps + KB Source Metrics */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 tabular-nums">
                คำถามติดจาก A4: {formatNumber(trainingContent.stats.totalStuckQuestions)}{' '}
                ข้อ (รอคำตอบมาตรฐาน{' '}
                {formatNumber(trainingContent.stats.unansweredStuckCount)} ข้อ)
              </span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 tabular-nums">
                ไฟล์สเปก KB:{' '}
                {formatNumber(trainingContent.stats.kbProductFileCount)} ไฟล์ · Case
                Study: {formatNumber(trainingContent.stats.kbCaseStudyCount)} เคส
              </span>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700">
                {trainingContent.sourceLabel}
              </span>
            </div>

            {trainingContent.stats.isKbEmpty ? (
              <div className="mt-3.5 rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-2.5 text-xs text-amber-900">
                คลังข้อมูลสินค้า (KB) ยังไม่มีไฟล์สเปกหรือ Case Study — ขณะนี้ระบบสร้างข้อสอบจากคำถามจริงใน A4 คู่กับค่ามาตรฐานอุตสาหกรรม คุณสามารถกด จัดการคลัง KB เพื่อเพิ่มข้อมูลเฉพาะแบรนด์ได้ทันที
              </div>
            ) : null}

            {/* Live Persona Sync Preview Row */}
            <div className="mt-4 grid grid-cols-1 gap-3 border-y border-slate-100 py-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-slate-400">สินค้า / บริการหลัก</p>
                <p className="mt-0.5 font-medium text-slate-800">
                  {persona.productService.trim() ||
                    activePreset.persona.productService}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">ช่วงราคา</p>
                <p className="mt-0.5 font-medium text-slate-800 tabular-nums">
                  {persona.priceRange.trim() || activePreset.persona.priceRange}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">จุดขายหลัก (USP)</p>
                <p className="mt-0.5 truncate font-medium text-slate-800">
                  {persona.uniqueValue.trim() || activePreset.persona.uniqueValue}
                </p>
              </div>
            </div>

            {/* Optional Brochure / Spec Paste */}
            <div className="mt-4">
              <label
                htmlFor="extra-product-spec"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                วางข้อมูลโบรชัวร์ / สเปกสินค้าเฉพาะกิจเพิ่มเติม (ไม่บังคับ)
              </label>
              <textarea
                id="extra-product-spec"
                rows={2}
                value={extraSpec}
                onChange={(e) => setExtraSpec(e.target.value)}
                placeholder="เช่น รับประกัน SLA 99.9%, มีทีม Support ภาษาไทย 7 วัน, แพ็กเกจโปรโมชันแถม Workshop 2 วัน..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
              {generatedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    strokeWidth={1.75}
                  />
                  {generatedNotice}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  ระบบซิงก์คำถามที่เซลส์ติดจริงจาก A4 อัตโนมัติ และกดปุ่มขวาเพื่อรวมสเปกเฉพาะกิจด้านบนได้ทันที
                </span>
              )}

              <button
                type="button"
                onClick={handleGenerateTraining}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
                อัปเดตบทเรียน & ข้อสอบล่าสุด
              </button>
            </div>
          </section>

          {/* 4-Pillar Product Summary */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {trainingContent.pillars.map((pillar) => (
              <div
                key={pillar.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpenCheck
                      className="h-4 w-4 shrink-0 text-blue-600"
                      strokeWidth={1.75}
                    />
                    <h2 className="text-sm font-semibold text-slate-900">
                      {pillar.title}
                    </h2>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {pillar.sourceBadge}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {pillar.summary}
                </p>
              </div>
            ))}
          </section>

          {/* Interactive Certification Quiz with Explicit Source Badges */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    แบบทดสอบรับรองความรู้สินค้า (Product Certification Quiz)
                  </h2>
                  <HelpTip
                    title="แบบทดสอบจากช่องว่างความรู้จริง"
                    what="ดึงคำถามที่เซลส์ตอบไม่ได้ในห้องประชุมจริง (A4 stuckQuestions) ผสานกับเอกสารในคลัง KB และมาตรฐานอุตสาหกรรม"
                    when="ทำครบทุกข้อเพื่อตรวจระดับความแม่นยำและคัดลอกคำตอบมาตรฐานไปใช้ตอบลูกค้าจริง"
                    result="แสดงป้ายแหล่งที่มาชัดเจนในทุกข้อสอบ (จากคำถามที่ติดจริงใน A4 / จากคลังข้อมูลสินค้า KB / มาตรฐานอุตสาหกรรม)"
                  />
                </div>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  ตอบครบ {formatNumber(trainingContent.questions.length)}{' '}
                  ข้อเพื่อประเมินความพร้อมพร้อมดูคำตอบมาตรฐานสำหรับตอบลูกค้า
                </p>
              </div>

              {submitted ? (
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                      quizScore.pct >= 80
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    คะแนน {quizScore.correct}/{quizScore.total} ({quizScore.pct}%)
                    · {quizScore.pct >= 80 ? 'PASS' : 'ทบทวนเพิ่ม'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers({});
                      setSubmitted(false);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ทำใหม่
                  </button>
                </div>
              ) : null}
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              {trainingContent.questions.map((q, qIdx) => {
                const picked = answers[q.id];
                const isCorrect = picked === q.correctIndex;
                return (
                  <div key={q.id} className="py-5 first:pt-0">
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          SOURCE_BADGE_STYLES[q.sourceType]
                        }`}
                      >
                        {q.sourceBadge}
                      </span>
                      {q.recordId ? (
                        <Link
                          href={`/record?recordId=${encodeURIComponent(
                            q.recordId
                          )}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-700"
                        >
                          {q.recordId}
                          <ArrowUpRight
                            className="h-3 w-3"
                            strokeWidth={1.75}
                          />
                        </Link>
                      ) : null}
                      {q.answeredInMeeting === false ? (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          ค้างคำตอบในห้องประชุม
                        </span>
                      ) : null}
                      {q.kbReference ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          อ้างอิง: {q.kbReference}
                        </span>
                      ) : null}
                    </div>

                    <p className="text-sm font-semibold leading-relaxed text-slate-900">
                      {qIdx + 1}. {q.question}
                    </p>

                    <div className="mt-3 space-y-2">
                      {q.options.map((opt, optIdx) => {
                        const selected = picked === optIdx;
                        let optionStyle =
                          'border-slate-200/90 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40';
                        if (submitted) {
                          if (optIdx === q.correctIndex) {
                            optionStyle =
                              'border-emerald-300 bg-emerald-50/70 text-emerald-900 font-medium';
                          } else if (selected && optIdx !== q.correctIndex) {
                            optionStyle =
                              'border-rose-300 bg-rose-50/70 text-rose-900';
                          }
                        } else if (selected) {
                          optionStyle =
                            'border-blue-600 bg-blue-50/70 text-blue-900 font-medium';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`flex w-full items-start gap-2.5 rounded-xl border px-4 py-3 text-left text-xs leading-relaxed transition-colors ${optionStyle}`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                selected
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {selected ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                              ) : null}
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {submitted ? (
                      <div
                        className={`mt-3 flex items-start gap-2 rounded-xl px-4 py-3 text-xs leading-relaxed ${
                          isCorrect
                            ? 'bg-emerald-50/70 text-emerald-900'
                            : 'bg-blue-50/70 text-slate-800'
                        }`}
                      >
                        {isCorrect ? (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                            strokeWidth={1.75}
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-rose-500"
                            strokeWidth={1.75}
                          />
                        )}
                        <span>{q.customerReadyAnswer}</span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {!submitted ? (
              <div className="mt-4 flex justify-end border-t border-slate-100 pt-5">
                <button
                  type="button"
                  disabled={
                    Object.keys(answers).length <
                    trainingContent.questions.length
                  }
                  onClick={() => setSubmitted(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  ส่งคำตอบประเมินผล ({Object.keys(answers).length}/
                  {trainingContent.questions.length})
                </button>
              </div>
            ) : null}
          </section>
        </div>
      )}

      {/* A7 1-on-1 Coaching Slide-Over Drawer (real A4 skill scores + 30-60-90 + basedOnRecordIds) */}
      {activeCoachingProfile ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
            onClick={() => setCoachingRepId(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`โค้ช 1-on-1 ${activeCoachingProfile.rep.name}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[460px]"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <AgentBadge agent="A8" variant="inline" />
                  <p className="text-[11px] font-medium text-blue-600">
                    A8 · Sales Team Coach · 30-60-90 Plan
                  </p>
                </div>
                <h2 className="mt-1 text-base font-semibold text-slate-900">
                  {activeCoachingProfile.rep.name} (
                  {activeCoachingProfile.rep.role})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCoachingRepId(null)}
                aria-label="ปิดหน้าต่างโค้ช"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
              {/* Top KPI row */}
              <div className="grid grid-cols-3 gap-3 py-4">
                <div>
                  <p className="text-[11px] text-slate-400">คะแนนเฉลี่ย A4</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {formatNumber(activeCoachingProfile.rep.score)}/100
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Win Rate</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {formatNumber(activeCoachingProfile.rep.winRate)}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">หลักฐาน A4</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {formatNumber(activeCoachingProfile.a4RecordCount)} บันทึก
                  </p>
                </div>
              </div>

              {/* Real 4-Axis Skill Breakdown from A4 Records */}
              <div className="py-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    คะแนนทักษะ 4 แกนจากบันทึกประชุม A4
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    {activeCoachingProfile.hasA4Data
                      ? 'คำนวณสดจาก A4 Hub'
                      : 'ค่าเริ่มต้นก่อนมีบันทึก A4'}
                  </span>
                </div>

                <div className="mt-3 space-y-2.5">
                  {SKILL_KEYS.map((sk) => {
                    const score = activeCoachingProfile.skillAverages[sk];
                    const isWeak =
                      activeCoachingProfile.plan.focusSkills.includes(sk);
                    return (
                      <div key={sk}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">
                            {SKILL_SHORT_LABELS[sk]}
                            {isWeak ? (
                              <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                จุดโฟกัส
                              </span>
                            ) : null}
                          </span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {score}/100
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              isWeak
                                ? 'bg-amber-500'
                                : score >= 80
                                ? 'bg-emerald-500'
                                : 'bg-blue-600'
                            }`}
                            style={{ width: `${score}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 30 - 60 - 90 Day Coaching Plan */}
              <div className="py-5">
                <div className="flex items-center gap-1.5">
                  <CalendarRange
                    className="h-4 w-4 text-blue-600"
                    strokeWidth={1.75}
                  />
                  <h3 className="text-xs font-semibold text-slate-900">
                    แผนพัฒนา 30 - 60 - 90 วัน
                  </h3>
                </div>

                <div className="mt-3 space-y-3">
                  {[
                    {
                      tag: '30 วัน: ปิดจุดอ่อนเร่งด่วน',
                      items: activeCoachingProfile.plan.d30,
                      dot: 'bg-blue-600',
                    },
                    {
                      tag: '60 วัน: ยกระดับความสม่ำเสมอ & Win Rate',
                      items: activeCoachingProfile.plan.d60,
                      dot: 'bg-sky-500',
                    },
                    {
                      tag: '90 วัน: รักษามาตรฐาน Top Closer',
                      items: activeCoachingProfile.plan.d90,
                      dot: 'bg-emerald-500',
                    },
                  ].map((phase) => (
                    <div
                      key={phase.tag}
                      className="rounded-xl bg-slate-50/80 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${phase.dot}`} />
                        <span className="text-xs font-semibold text-slate-900">
                          {phase.tag}
                        </span>
                      </div>
                      <ul className="mt-1.5 space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
                        {phase.items.map((line, lIdx) => (
                          <li key={lIdx}>- {line}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* Linked A4 Evidence Records */}
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  หลักฐานบันทึกประชุมที่ใช้วิเคราะห์ (basedOnRecordIds)
                </h3>
                {activeCoachingProfile.evidenceRecords.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">
                    ยังไม่มีบันทึกประชุม A4 ของผู้ขายรายนี้ — ระบบแสดงแผนตั้งต้นของทีม
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {activeCoachingProfile.evidenceRecords.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href={`/record?recordId=${encodeURIComponent(ev.id)}`}
                            className="inline-flex items-center gap-1 font-mono font-semibold text-blue-700 hover:underline"
                          >
                            {ev.id}
                            <ArrowUpRight
                              className="h-3 w-3"
                              strokeWidth={1.75}
                            />
                          </Link>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {ev.recordedAtBangkok} · เฉลี่ย {ev.avgSkill}/100
                          </span>
                        </div>
                        <p className="mt-1 truncate font-medium text-slate-800">
                          {ev.company} ({ev.stageLabel})
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                          {ev.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manager 1-on-1 Talking-Point Checklist (Persisted via SalesOS store) */}
              <div className="py-5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Manager 1-on-1 Talking-Point Checklist
                  </h3>
                  <HelpTip
                    title="เช็กลิสต์การโค้ช 1-on-1"
                    what="บันทึกหัวข้อที่พูดคุยกับลูกทีมแล้วในรอบสัปดาห์นี้"
                    when="ติ๊กทีละข้อระหว่างประชุม 1-on-1 กับพนักงานขาย"
                    result="บันทึกผ่าน SalesOS Workspace และรวมอยู่ในไฟล์สำรองข้อมูล .json อัตโนมัติ"
                  />
                </div>
                <div className="mt-3 space-y-2">
                  {activeCoachingProfile.managerChecklist.map((point, idx) => {
                    const isChecked = Boolean(
                      coachingChecks[`${activeCoachingProfile.rep.id}-${idx}`]
                    );
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={isChecked}
                        onClick={() =>
                          toggleChecklistPoint(
                            activeCoachingProfile.rep.id,
                            idx
                          )
                        }
                        className={`flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs leading-relaxed transition-colors ${
                          isChecked
                            ? 'border-emerald-200 bg-emerald-50/60 text-slate-500 line-through'
                            : 'border-slate-200/80 bg-white text-slate-700 hover:border-blue-200'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            isChecked
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isChecked ? (
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          ) : null}
                        </span>
                        <span>{point}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  ข้อโต้แย้งล่าสุดจาก A4 ที่ควรซ้อมรับมือ
                </h3>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-rose-700">
                  {activeCoachingProfile.rep.recentObjection}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-200/80 px-5 py-4">
              <button
                type="button"
                onClick={() => sendProfileToRolePlay(activeCoachingProfile)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Headphones className="h-4 w-4" strokeWidth={1.75} />
                ส่งซ้อมโจทย์นี้ใน A10 Role-Play (ปกปิดชื่อตาม PDPA)
              </button>
            </div>
          </aside>
        </>
      ) : null}

      {/* MoM Preview Drawer from Call Feed */}
      {selectedCall ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
            onClick={() => setSelectedCall(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`สรุป MoM ${selectedCall.company}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[440px]"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-blue-600 tabular-nums">
                  A4 MoM · {selectedCall.timestamp} ·{' '}
                  {formatDuration(selectedCall.durationSec)}
                </p>
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {selectedCall.company}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                aria-label="ปิดหน้าต่าง MoM"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
              <div className="py-4">
                <p className="text-xs text-slate-500">
                  ผู้ดูแล:{' '}
                  <strong className="text-slate-800">
                    {selectedCall.repName}
                  </strong>{' '}
                  · ผู้ติดต่อ:{' '}
                  <strong className="text-slate-800">
                    {selectedCall.contactName}
                  </strong>
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  คะแนนสาย:{' '}
                  <strong className="text-slate-900">
                    {formatNumber(selectedCall.score)}/100
                  </strong>
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  สรุปการสนทนา
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {selectedCall.summary}
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  ข้อโต้แย้งหลัก
                </h3>
                <p className="mt-1.5 text-sm font-medium text-rose-700">
                  {selectedCall.keyObjection}
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  Next Step / MoM Highlight
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {selectedCall.momHighlight}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-200/80 px-5 py-4">
              <button
                type="button"
                onClick={() => sendCallToRolePlay(selectedCall)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Headphones className="h-4 w-4" strokeWidth={1.75} />
                ซ้อมแก้มือจากสายนี้ใน A10 Role-Play
              </button>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
