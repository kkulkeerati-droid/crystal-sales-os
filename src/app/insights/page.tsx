'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  FileText,
  Filter,
  Minus,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  AgentBadge,
  AgentHeader,
  StateBadge,
} from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import {
  BUSINESS_ADVISOR_MIN_SAMPLE,
  BUSINESS_PILLAR_META,
  filterRecordsForAdvisor,
  generateBusinessInsights,
} from '@/lib/agents/business';
import {
  WIN_LOSS_MIN_SAMPLE,
  analyzeWinLoss,
  formatBangkokDate,
  type InsightsTimeWindow,
  type WinLossEvidenceItem,
} from '@/lib/agents/winloss';
import {
  formatCompactThb,
  formatNumber,
  formatThb,
} from '@/lib/formatters';
import { isKnowledgeBaseEmpty } from '@/lib/selectors';
import { useSalesOS } from '@/lib/store';
import { AccountBriefTemplate } from '@/components/v3/AccountBriefTemplate';
import {
  OBJECTION_CATEGORY_LABELS,
  type BusinessInsightArea,
  type ConfidenceLevel,
  type MeetingRecord,
  type MeetingStage,
} from '@/lib/types';

type InsightsTab = 'winloss' | 'business' | 'brief';

const PERIOD_OPTIONS: ReadonlyArray<{
  value: InsightsTimeWindow;
  label: string;
}> = [
  { value: 7, label: '7 วัน' },
  { value: 30, label: '30 วัน' },
  { value: 90, label: '90 วัน' },
  { value: 'all', label: 'ทั้งหมด' },
];

const STAGE_OPTIONS: ReadonlyArray<{
  value: 'all' | MeetingStage;
  label: string;
}> = [
  { value: 'all', label: 'ทุก Stage' },
  { value: 'first', label: 'First Meeting' },
  { value: 'proposal', label: 'Proposal' },
];

const CONFIDENCE_LABELS: Record<
  ConfidenceLevel,
  { label: string; badgeClass: string }
> = {
  high: {
    label: 'ความมั่นใจสูง',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  medium: {
    label: 'ความมั่นใจปานกลาง',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  low: {
    label: 'ความมั่นใจต่ำ',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
  },
};

const PILLAR_ORDER: readonly BusinessInsightArea[] = [
  'product',
  'service',
  'pricing',
  'promotion',
] as const;

interface EvidenceDrawerState {
  heading: string;
  subheading: string;
  records: WinLossEvidenceItem[];
}

function recordToEvidenceItem(rec: MeetingRecord): WinLossEvidenceItem {
  return {
    id: rec.id,
    dealId: rec.dealId,
    repId: rec.repId,
    stage: rec.stage,
    stageLabel:
      rec.stage === 'proposal' ? 'Proposal Meeting' : 'First Meeting',
    recordedAt: rec.recordedAt,
    recordedAtBangkok: formatBangkokDate(rec.recordedAt, {
      includeTime: true,
    }),
    durationMin: rec.durationMin,
    summary: rec.mom.summary,
    painPoints: rec.mom.painPoints,
    budget: rec.mom.budget,
    decisionMakers: rec.mom.decisionMakers,
    nextSteps: rec.mom.nextSteps,
    objections: rec.objections.map((o) => ({
      text: o.text,
      category: o.category,
      categoryLabel: OBJECTION_CATEGORY_LABELS[o.category],
    })),
    stuckQuestions: rec.stuckQuestions.map((sq) => ({
      question: sq.question,
      answered: sq.answered,
    })),
    transcriptSnippet: rec.transcript ? rec.transcript.slice(0, 280) : undefined,
  };
}

function TrendPill({ trend }: { trend?: 'up' | 'stable' | 'down' }) {
  if (trend === 'up') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
        <TrendingUp className="h-3 w-3" strokeWidth={1.9} />
        พบบ่อยขึ้น
      </span>
    );
  }
  if (trend === 'down') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
        <TrendingDown className="h-3 w-3" strokeWidth={1.9} />
        แนวโน้มลดลง
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      <Minus className="h-3 w-3" strokeWidth={1.9} />
      ทรงตัว
    </span>
  );
}

export default function InsightsAdvisorPage() {
  const {
    hydrated,
    deals,
    meetingRecords,
    outcomes,
    knowledge,
    actionedInsightIds,
    toggleInsightActioned,
    setOpenDrawer,
  } = useSalesOS();

  const [activeTab, setActiveTab] = useState<InsightsTab>('winloss');
  const [period, setPeriod] = useState<InsightsTimeWindow>('all');
  const [stageFilter, setStageFilter] = useState<'all' | MeetingStage>('all');
  const [resultFilter, setResultFilter] = useState<'all' | 'won' | 'lost'>('all');
  const [query, setQuery] = useState('');
  const [evidenceDrawer, setEvidenceDrawer] =
    useState<EvidenceDrawerState | null>(null);

  // Respect ?tab=business or ?tab=winloss on mount & sidebar clicks
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'brief') {
        setActiveTab('brief');
      } else if (tab === 'business') {
        setActiveTab('business');
      } else if (tab === 'winloss') {
        setActiveTab('winloss');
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
    if (!evidenceDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEvidenceDrawer(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [evidenceDrawer]);

  const handleSelectTab = (tab: InsightsTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const nextUrl =
        tab === 'business' || tab === 'brief'
          ? `${window.location.pathname}?tab=${tab}`
          : window.location.pathname;
      window.history.replaceState(null, '', nextUrl);
      window.dispatchEvent(
        new CustomEvent('cso:navtab', {
          detail: { tab: tab === 'winloss' ? '' : tab },
        })
      );
    }
  };

  const hasActiveFilters =
    period !== 'all' ||
    stageFilter !== 'all' ||
    resultFilter !== 'all' ||
    query.trim().length > 0;

  const resetFilters = () => {
    setPeriod('all');
    setStageFilter('all');
    setResultFilter('all');
    setQuery('');
  };

  const winLoss = useMemo(
    () =>
      analyzeWinLoss({
        outcomes,
        deals,
        meetingRecords,
        filter: {
          days: period,
          stage: stageFilter,
          result: activeTab === 'winloss' ? resultFilter : 'all',
          query,
        },
      }),
    [outcomes, deals, meetingRecords, period, stageFilter, resultFilter, activeTab, query]
  );

  const filteredAdvisorRecords = useMemo(
    () =>
      filterRecordsForAdvisor(meetingRecords, deals, {
        days: period,
        stage: stageFilter,
        query,
      }),
    [meetingRecords, deals, period, stageFilter, query]
  );

  const businessInsights = useMemo(
    () =>
      generateBusinessInsights({
        meetingRecords,
        deals,
        knowledge,
        filter: {
          days: period,
          stage: stageFilter,
          query,
        },
      }),
    [meetingRecords, deals, knowledge, period, stageFilter, query]
  );

  const kbEmpty = useMemo(() => isKnowledgeBaseEmpty(knowledge), [knowledge]);

  const allVisibleInsightIds = useMemo(
    () =>
      PILLAR_ORDER.flatMap((area) =>
        businessInsights[area].cards.map((c) => c.id)
      ),
    [businessInsights]
  );

  const actionedVisibleCount = useMemo(
    () =>
      allVisibleInsightIds.filter((id) => actionedInsightIds.includes(id))
        .length,
    [allVisibleInsightIds, actionedInsightIds]
  );

  const openEvidenceByRecordId = (recordId: string, contextTitle: string) => {
    const rec = meetingRecords.find((r) => r.id === recordId);
    if (!rec) return;
    const deal = deals.find((d) => d.id === rec.dealId);
    setEvidenceDrawer({
      heading: deal?.company ?? `บันทึกประชุม ${rec.id}`,
      subheading: contextTitle,
      records: [recordToEvidenceItem(rec)],
    });
  };

  if (!hydrated) {
    return (
      <div className="min-w-0 space-y-5">
        <div className="h-12 w-full animate-pulse rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        </div>
        <div className="h-80 w-full animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      {/* 3-Tab Switcher: A6 Follow-Up & Win/Loss | A7 One-Page Account Brief | A9 Business Advisor 4 มิติ */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="มุมมองติดตามลูกค้า สรุปบัญชี และกลยุทธ์ธุรกิจ"
          className="flex min-w-0 flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'winloss'}
            onClick={() => handleSelectTab('winloss')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'winloss'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span>Follow-Up &amp; Win/Loss</span>
            <AgentBadge
              agent="A6"
              variant="inline"
              className={
                activeTab === 'winloss'
                  ? 'border-blue-400/60 bg-blue-500/30 text-white'
                  : ''
              }
            />
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'brief'}
            onClick={() => handleSelectTab('brief')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'brief'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span>One-Page Account Brief</span>
            <AgentBadge
              agent="A7"
              variant="inline"
              className={
                activeTab === 'brief'
                  ? 'border-blue-400/60 bg-blue-500/30 text-white'
                  : ''
              }
            />
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'business'}
            onClick={() => handleSelectTab('business')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'business'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span>Business Advisor 4 มิติ</span>
            <AgentBadge
              agent="A9"
              variant="inline"
              className={
                activeTab === 'business'
                  ? 'border-blue-400/60 bg-blue-500/30 text-white'
                  : ''
              }
            />
          </button>
        </div>

        <HelpTip
          title="หน้าติดตามดีล สรุปบัญชี 1 หน้า & ที่ปรึกษาธุรกิจ (A6 / A7 / A9)"
          what="แจ้งเตือนติดตามลูกค้าและวิเคราะห์ปัจจัยชนะ-แพ้ (A6), สรุปข้อมูลลูกค้า 1 หน้า One-Page Account Brief (A7) และข้อเสนอแนะเชิงกลยุทธ์ 4 มิติ Product, Service, Pricing, Promotion (A9) จากบันทึกประชุม A4 จริง"
          when="ใช้ทบทวนแผนการขายรายสัปดาห์หรือรายเดือนโดยอ้างอิงหลักฐาน MoM และ Quote จริง ไม่ใช้การคาดเดา"
          result="เมื่อกลุ่มตัวอย่างน้อยกว่า 3 รายการ (n < 3) ระบบจะขึ้นป้าย Insufficient data ตามจริง และสามารถกด Mark as Actioned เก็บสถานะงานที่ปรับปรุงแล้วได้ทันที"
        />
      </div>

      {/* Shared Filter Bar */}
      {activeTab !== 'brief' ? (
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Filter className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
              ช่วงเวลา:
            </span>
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-0.5">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setPeriod(opt.value)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                    period === opt.value
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <span className="ml-1 text-xs font-medium text-slate-500">
              Stage:
            </span>
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-0.5">
              {STAGE_OPTIONS.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => setStageFilter(st.value)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    stageFilter === st.value
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {activeTab === 'winloss' ? (
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-0.5">
                {(
                  [
                    { value: 'all', label: 'ทั้งหมด' },
                    { value: 'won', label: 'Won' },
                    { value: 'lost', label: 'Lost' },
                  ] as const
                ).map((rf) => (
                  <button
                    key={rf.value}
                    type="button"
                    onClick={() => setResultFilter(rf.value)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      resultFilter === rf.value
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2 lg:max-w-sm">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาบริษัท, ข้อโต้แย้ง, คำถาม หรือเหตุผล..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                ล้างตัวกรอง
              </button>
            ) : null}

            <HelpTip
              title="ตัวกรองหลักฐานจาก A4 Hub"
              what="กรองดีลปิดและบันทึกประชุมตามช่วงเวลา (7/30/90 วัน/ทั้งหมด), Stage การประชุม (First/Proposal) และคำค้นหา"
              when="ใช้เจาะดูปัญหาเฉพาะช่วงเวลา เช่น รอบเสนอราคา 30 วันล่าสุด หรือค้นหาเฉพาะกลุ่มธุรกิจ"
              result="หากตัวกรองแคบจนเหลือน้อยกว่า 3 รายการ ระบบจะแจ้งเตือน Insufficient data โดยไม่เดาสถิติ"
            />
          </div>
        </div>
      </section>
      ) : null}

      {activeTab === 'brief' ? (
        <AccountBriefTemplate />
      ) : activeTab === 'winloss' ? (
        /* =====================================================================
           TAB 1: A6 WIN/LOSS ANALYST
           ===================================================================== */
        <div className="min-w-0 space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:px-6">
            <AgentHeader
              agent="A6"
              title="A6 · Follow-Up & Win/Loss — แจ้งเตือนติดตามลูกค้าและวิเคราะห์ชนะ-แพ้"
              stateBadge={
                winLoss.insufficientData ? (
                  <StateBadge state="Insufficient data" />
                ) : undefined
              }
              rightSlot={
                <Link
                  href="/record"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                >
                  ไปหน้า A4 Record Hub
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
              }
            />

            {winLoss.insufficientData && winLoss.honestyMessage ? (
              <div
                role="status"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                    strokeWidth={1.75}
                  />
                  <span>{winLoss.honestyMessage}</span>
                </div>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    แสดงทุกช่วงเวลา
                  </button>
                ) : null}
              </div>
            ) : null}

            {/* Won vs Lost KPI Strip */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-emerald-800">
                    ดีลปิดสำเร็จ (Won)
                  </span>
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    strokeWidth={1.75}
                  />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                  {formatNumber(winLoss.wonCount)} ดีล
                </p>
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  มูลค่ารวม {formatCompactThb(winLoss.wonValue)} ({formatThb(winLoss.wonValue)})
                </p>
              </div>

              <div className="rounded-xl border border-rose-200/70 bg-rose-50/40 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-rose-800">
                    หลุดดีล (Lost)
                  </span>
                  <XCircle
                    className="h-4 w-4 text-rose-600"
                    strokeWidth={1.75}
                  />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                  {formatNumber(winLoss.lostCount)} ดีล
                </p>
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  มูลค่าที่เสียโอกาส {formatCompactThb(winLoss.lostValue)} ({formatThb(winLoss.lostValue)})
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    อัตราชนะที่มีหลักฐาน (n &gt;= {WIN_LOSS_MIN_SAMPLE})
                  </span>
                  <HelpTip
                    title="เกณฑ์ความซื่อสัตย์ทางสถิติ (n >= 3)"
                    what="คำนวณ Win Rate จากดีลปิดที่บันทึกผลในระบบและเชื่อมโยงกับบันทึกประชุม A4"
                    when="แสดงค่าเปอร์เซ็นต์เฉพาะเมื่อมีดีลปิดตั้งแต่ 3 รายการขึ้นไปในช่วงตัวกรองที่เลือก"
                    result="ป้องกันการตีความผิดจากกลุ่มตัวอย่างขนาดเล็กเกินไป"
                  />
                </div>
                {winLoss.winRatePct !== null ? (
                  <>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {formatNumber(winLoss.winRatePct)}%
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      จาก {formatNumber(winLoss.totalClosed)} ดีลปิด · มีบันทึก A4 ยืนยัน{' '}
                      {formatNumber(winLoss.evidenceLinkedCount)} ดีล
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mt-2 flex items-center gap-2">
                      <StateBadge state="Insufficient data" />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                      ข้อมูลไม่พอ (มี {formatNumber(winLoss.totalClosed)} รายการ)
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Top Win Drivers vs Top Loss Reasons */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Top Win Drivers */}
            <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    ปัจจัยหนุนปิดการขายสำเร็จ (Top Win Drivers)
                  </h3>
                  <HelpTip
                    title="ปัจจัยหนุนปิดดีลสำเร็จ"
                    what="รวบรวมเหตุผลที่ทำให้ลูกค้าตัดสินใจซื้อจาก Deal Outcomes และบันทึกประชุม A4"
                    when="ใช้ขยายผลจุดแข็งของทีมขายไปใช้กับดีลที่กำลังเจรจาอยู่"
                    result="กดรหัสหลักฐาน rec-... เพื่อเปิดอ่านสรุป MoM ต้นทางได้ทันที"
                  />
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  n = {formatNumber(winLoss.wonCount)} ดีลชนะ
                </span>
              </div>

              {winLoss.wonInsufficient ? (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  <span>
                    ข้อมูลไม่พอสรุปสัดส่วน (มี {formatNumber(winLoss.wonCount)} ดีลชนะ · เกณฑ์ n &gt;= 3)
                  </span>
                  <StateBadge state="Insufficient data" />
                </div>
              ) : null}

              {winLoss.topWinDrivers.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  ไม่พบรายการดีลปิดสำเร็จในช่วงตัวกรองที่เลือก
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {winLoss.topWinDrivers.map((drv) => (
                    <li key={drv.id} className="py-3 first:pt-1 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs font-medium leading-relaxed text-slate-800">
                          {drv.label}
                        </p>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                          {formatNumber(drv.count)} ดีล
                        </span>
                      </div>
                      {drv.evidenceRecordIds.length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-400">
                            หลักฐาน A4:
                          </span>
                          {drv.evidenceRecordIds.map((recId) => (
                            <button
                              key={recId}
                              type="button"
                              onClick={() =>
                                openEvidenceByRecordId(recId, drv.label)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <FileText className="h-3 w-3" strokeWidth={1.75} />
                              {recId}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Top Loss Reasons */}
            <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    สาเหตุหลักที่หลุดดีล (Top Loss Reasons)
                  </h3>
                  <HelpTip
                    title="สาเหตุหลักที่หลุดดีล"
                    what="สรุปข้อติดขัดที่ทำให้เสียดีลจากบันทึกปิดดีลและข้อโต้แย้งใน A4"
                    when="ใช้หาจุดรั่วของใบเสนอราคา เงื่อนไขจัดซื้อ หรือเคสอ้างอิงที่ยังขาด"
                    result="กดรหัสหลักฐาน rec-... เพื่อตรวจสอบ Quote ข้อโต้แย้งจริงในห้องประชุม"
                  />
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  n = {formatNumber(winLoss.lostCount)} ดีลแพ้
                </span>
              </div>

              {winLoss.lostInsufficient ? (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  <span>
                    ข้อมูลไม่พอสรุปสัดส่วน (มี {formatNumber(winLoss.lostCount)} ดีลแพ้ · เกณฑ์ n &gt;= 3)
                  </span>
                  <StateBadge state="Insufficient data" />
                </div>
              ) : null}

              {winLoss.topLossReasons.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  ไม่พบรายการหลุดดีลในช่วงตัวกรองที่เลือก
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {winLoss.topLossReasons.map((rsn) => (
                    <li key={rsn.id} className="py-3 first:pt-1 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs font-medium leading-relaxed text-slate-800">
                          {rsn.label}
                        </p>
                        <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
                          {formatNumber(rsn.count)} ดีล
                        </span>
                      </div>
                      {rsn.evidenceRecordIds.length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-400">
                            หลักฐาน A4:
                          </span>
                          {rsn.evidenceRecordIds.map((recId) => (
                            <button
                              key={recId}
                              type="button"
                              onClick={() =>
                                openEvidenceByRecordId(recId, rsn.label)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <FileText className="h-3 w-3" strokeWidth={1.75} />
                              {recId}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Closed Deal Outcomes Table (Desktop) + Mobile Card List */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  ตารางผลลัพธ์ดีลปิดและหลักฐานประชุม (Deal Outcomes & A4 Evidence)
                </h3>
                <HelpTip
                  title="ตารางดีลปิดพร้อมหลักฐาน A4"
                  what="แสดงรายชื่อดีลที่ปิดแล้ว (Won/Lost) มูลค่า วันที่ปิดตามเวลาประเทศไทย (Asia/Bangkok) เหตุผล และลิงก์หลักฐานบันทึกประชุม"
                  when="คลิกปุ่ม ดูหลักฐาน MoM เพื่อเปิดอ่านสรุปการประชุมและข้อโต้แย้งต้นทางแบบละเอียด"
                  result="ตรวจสอบย้อนกลับได้ทุกข้อสรุปโดยไม่ต้องเปิดสลับหลายหน้า"
                />
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                ทั้งหมด {formatNumber(winLoss.rows.length)} รายการ
              </span>
            </div>

            {winLoss.rows.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  ไม่พบข้อมูลดีลปิดที่ตรงกับตัวกรองปัจจุบัน
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  ลองขยายช่วงเวลาเป็น ทั้งหมด หรือบันทึกผลปิดดีลเพิ่มเติมในหน้า Auto-CRM & Pipeline
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      ล้างตัวกรองทั้งหมด
                    </button>
                  ) : null}
                  <Link
                    href="/crm"
                    className="inline-flex h-8 items-center rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    ไปหน้า Pipeline CRM
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[820px] text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                        <th className="px-6 py-3">บริษัท / ผู้ดูแล</th>
                        <th className="px-4 py-3">ผลลัพธ์</th>
                        <th className="px-4 py-3 text-right">มูลค่าดีล</th>
                        <th className="px-4 py-3">วันที่ปิด (เวลาไทย)</th>
                        <th className="px-4 py-3">เหตุผลสำคัญ</th>
                        <th className="px-6 py-3 text-right">หลักฐาน A4</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {winLoss.rows.map((row) => {
                        const isWon = row.result === 'won';
                        return (
                          <tr
                            key={row.dealId}
                            className="align-top transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-6 py-4">
                              <p className="max-w-[220px] truncate text-xs font-semibold text-slate-900">
                                {row.company}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {row.owner} · {row.contactName}
                              </p>
                            </td>
                            <td className="px-4 py-4">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  isWon
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isWon ? 'bg-emerald-500' : 'bg-rose-500'
                                  }`}
                                />
                                {isWon ? 'Won · ปิดสำเร็จ' : 'Lost · หลุดดีล'}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right text-xs font-semibold text-slate-900 tabular-nums">
                              {formatThb(row.value)}
                            </td>
                            <td className="px-4 py-4 text-xs text-slate-600 tabular-nums">
                              {row.closedAtBangkok}
                            </td>
                            <td className="max-w-[290px] px-4 py-4">
                              <div className="flex flex-wrap gap-1.5">
                                {row.reasons.map((reason, idx) => (
                                  <span
                                    key={idx}
                                    className="rounded-lg border border-slate-200/90 bg-slate-50 px-2 py-1 text-[11px] leading-snug text-slate-700"
                                  >
                                    {reason}
                                  </span>
                                ))}
                              </div>
                              {row.note ? (
                                <p className="mt-1.5 text-[11px] text-slate-500">
                                  หมายเหตุ: {row.note}
                                </p>
                              ) : null}
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="inline-flex flex-col items-end gap-1.5">
                                {row.evidenceRecords.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEvidenceDrawer({
                                        heading: row.company,
                                        subheading: `${
                                          isWon ? 'ดีลปิดสำเร็จ' : 'หลุดดีล'
                                        } · ปิดเมื่อ ${row.closedAtBangkok}`,
                                        records: row.evidenceRecords,
                                      })
                                    }
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70"
                                  >
                                    <FileText
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                    />
                                    ดูหลักฐาน MoM ({row.evidenceRecords.length})
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-400">
                                    ไม่มีบันทึก A4 ที่ผูกไว้
                                  </span>
                                )}
                                <Link
                                  href={row.deepLink}
                                  className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-blue-600"
                                >
                                  {row.evidenceRecordIds[0] ?? 'เปิด /record'}
                                  <ArrowUpRight
                                    className="h-3 w-3"
                                    strokeWidth={1.75}
                                  />
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List (<md, zero overflow at 390px) */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {winLoss.rows.map((row) => {
                    const isWon = row.result === 'won';
                    return (
                      <div key={row.dealId} className="space-y-2.5 px-4 py-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {row.company}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                              {row.owner} · ปิด {row.closedAtBangkok}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              isWon
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-rose-200 bg-rose-50 text-rose-700'
                            }`}
                          >
                            {isWon ? 'Won' : 'Lost'}
                          </span>
                        </div>

                        <p className="text-xs font-semibold text-slate-900 tabular-nums">
                          มูลค่า: {formatThb(row.value)}
                        </p>

                        <div className="flex flex-wrap gap-1.5">
                          {row.reasons.map((reason, idx) => (
                            <span
                              key={idx}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] leading-snug text-slate-700"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          {row.evidenceRecords.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setEvidenceDrawer({
                                  heading: row.company,
                                  subheading: `${
                                    isWon ? 'ดีลปิดสำเร็จ' : 'หลุดดีล'
                                  } · ปิดเมื่อ ${row.closedAtBangkok}`,
                                  records: row.evidenceRecords,
                                })
                              }
                              className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 text-xs font-medium text-blue-700"
                            >
                              <FileText
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                              ดูหลักฐาน MoM ({row.evidenceRecords.length})
                            </button>
                          ) : null}
                          <Link
                            href={row.deepLink}
                            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                          >
                            เปิด A4
                            <ArrowUpRight
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        /* =====================================================================
           TAB 3: A9 BUSINESS ADVISOR (4 PILLARS)
           ===================================================================== */
        <div className="min-w-0 space-y-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:px-6">
            <AgentHeader
              agent="A9"
              title="A9 · Business Advisor 4 มิติ — ที่ปรึกษาธุรกิจจากเสียงลูกค้าจริง"
              subtitle="สรุปข้อเสนอแนะเชิงกลยุทธ์ด้าน Product, Service, Pricing และ Promotion จากหลักฐานจริง (n >= 3)"
              stateBadge={
                filteredAdvisorRecords.length < BUSINESS_ADVISOR_MIN_SAMPLE ? (
                  <StateBadge state="Insufficient data" />
                ) : undefined
              }
              rightSlot={
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
                    บันทึกประชุมในตัวกรอง: n ={' '}
                    {formatNumber(filteredAdvisorRecords.length)}
                  </span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 tabular-nums">
                    ดำเนินการแล้ว {formatNumber(actionedVisibleCount)}/
                    {formatNumber(allVisibleInsightIds.length)}
                  </span>
                </div>
              }
            />

            {kbEmpty ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-2.5 text-xs text-amber-900">
                <span>
                  คลังข้อมูลสินค้า (Knowledge Base) ยังว่าง — เพิ่มสเปกสินค้าและ Case Study เพื่อให้ข้อเสนอแนะด้าน Product และ Service เชื่อมโยงเอกสารอ้างอิงได้แม่นยำขึ้น
                </span>
                <button
                  type="button"
                  onClick={() => setOpenDrawer('onboarding')}
                  className="inline-flex h-7 shrink-0 items-center rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                >
                  เพิ่มข้อมูลในคลัง KB
                </button>
              </div>
            ) : null}
          </div>

          {/* 4-Column Strategic Grid: Product / Service / Pricing / Promotion */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {PILLAR_ORDER.map((area) => {
              const meta = BUSINESS_PILLAR_META[area];
              const slot = businessInsights[area];

              return (
                <div
                  key={area}
                  className="flex min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:p-4"
                >
                  {/* Column Header */}
                  <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-200/70 pb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-semibold text-slate-900">
                          {meta.titleEn}
                        </h3>
                        <HelpTip
                          title={`${meta.titleEn} · ${meta.titleTh}`}
                          what={meta.signalHint}
                          when="ระบบสรุปข้อเสนอแนะเฉพาะเมื่อมีหลักฐานจากบันทึกประชุม A4 ตั้งแต่ 3 รายการขึ้นไป (n >= 3)"
                          result="คลิกที่ Quote เพื่อเปิดดูบันทึกประชุมต้นทาง หรือกด Mark as Actioned เมื่อนำไปปรับปรุงแล้ว"
                        />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {meta.titleTh}
                      </p>
                    </div>

                    <span className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                      n={formatNumber(slot.count)}
                    </span>
                  </div>

                  {/* STRICT n >= 3 HONESTY GUARD */}
                  {slot.insufficient ? (
                    <div className="flex flex-1 flex-col justify-between rounded-xl border border-dashed border-slate-300 bg-white p-4">
                      <div>
                        <StateBadge state="Insufficient data" />
                        <p className="mt-2.5 text-xs font-semibold text-slate-900 tabular-nums">
                          ข้อมูลไม่พอ (มี {formatNumber(slot.count)} รายการ)
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          ต้องมีหลักฐานจากบันทึกประชุม A4 ในหมวดนี้อย่างน้อย{' '}
                          {BUSINESS_ADVISOR_MIN_SAMPLE} รายการ ระบบจึงงดคาดเดาข้อเสนอแนะ
                        </p>
                      </div>

                      <div className="mt-4 pt-2">
                        <Link
                          href="/record"
                          className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                        >
                          บันทึกประชุมเพิ่มที่ A4
                          <ArrowUpRight
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                          />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col gap-3.5">
                      {slot.cards.map((card) => {
                        const isActioned = actionedInsightIds.includes(card.id);
                        const confMeta = CONFIDENCE_LABELS[card.confidence];

                        return (
                          <article
                            key={card.id}
                            className={`flex min-w-0 flex-1 flex-col justify-between rounded-xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors ${
                              isActioned
                                ? 'border-emerald-200/90 bg-emerald-50/20'
                                : 'border-slate-200/90 bg-white'
                            }`}
                          >
                            <div className="space-y-3">
                              {/* Badges row */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                                  n={formatNumber(card.evidenceCount)} ประชุม
                                </span>
                                <TrendPill trend={card.trend} />
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${confMeta.badgeClass}`}
                                >
                                  {confMeta.label}
                                </span>
                                {isActioned ? (
                                  <StateBadge state="Actioned" />
                                ) : null}
                              </div>

                              {/* 1-Sentence Finding */}
                              <p className="text-xs font-semibold leading-relaxed text-slate-900">
                                {card.finding}
                              </p>

                              {/* 1-2 Real Verbatim Quote Snippets */}
                              {card.quoteDetails.length > 0 ? (
                                <div className="space-y-2">
                                  {card.quoteDetails.map((qt, qIdx) => (
                                    <button
                                      key={`${qt.recordId}-${qIdx}`}
                                      type="button"
                                      onClick={() =>
                                        openEvidenceByRecordId(
                                          qt.recordId,
                                          `${meta.titleEn}: ${card.finding}`
                                        )
                                      }
                                      className="group block w-full rounded-lg border border-slate-200/80 bg-slate-50/80 p-2.5 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                                    >
                                      <p className="line-clamp-3 text-[11px] leading-relaxed text-slate-700">
                                        &ldquo;{qt.text}&rdquo;
                                      </p>
                                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
                                        <span className="max-w-[140px] truncate font-medium text-slate-700">
                                          {qt.company}
                                        </span>
                                        <span className="font-mono text-blue-600 group-hover:underline tabular-nums">
                                          {qt.recordId} · {qt.recordedAtBangkok}
                                        </span>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              ) : null}

                              {/* Recommended Action */}
                              <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-2.5">
                                <p className="text-[11px] font-semibold text-blue-900">
                                  Action ที่แนะนำ
                                </p>
                                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-700">
                                  {card.action}
                                </p>
                              </div>
                            </div>

                            {/* Mark as Actioned Toggle */}
                            <div className="mt-3.5 border-t border-slate-100 pt-3">
                              <button
                                type="button"
                                aria-pressed={isActioned}
                                onClick={() => toggleInsightActioned(card.id)}
                                className={`inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                                  isActioned
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700'
                                }`}
                              >
                                <Check
                                  className="h-3.5 w-3.5"
                                  strokeWidth={2}
                                />
                                {isActioned
                                  ? 'ดำเนินการแล้ว (Actioned)'
                                  : 'Mark as Actioned'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* Slide-Over A4 MoM Evidence Drawer */}
      {evidenceDrawer ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={() => setEvidenceDrawer(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`หลักฐานบันทึกประชุม ${evidenceDrawer.heading}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[460px]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <AgentBadge agent="A4" variant="inline" />
                  <span className="text-[11px] font-medium text-blue-600">
                    หลักฐานต้นทางจาก Recorder Hub
                  </span>
                </div>
                <h2 className="mt-1 truncate text-base font-semibold text-slate-900">
                  {evidenceDrawer.heading}
                </h2>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                  {evidenceDrawer.subheading}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEvidenceDrawer(null)}
                aria-label="ปิดหน้าต่างหลักฐาน"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
              {evidenceDrawer.records.map((rec) => (
                <div key={rec.id} className="space-y-3.5 py-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                      {rec.id} · {rec.stageLabel}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {rec.recordedAtBangkok}
                      {rec.durationMin ? ` · ${rec.durationMin} นาที` : ''}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      สรุปการประชุม (MoM Summary)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      {rec.summary}
                    </p>
                  </div>

                  {rec.painPoints.length > 0 ? (
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        Pain Points ที่พบจริง
                      </h4>
                      <ul className="mt-1 space-y-1 text-xs text-slate-600">
                        {rec.painPoints.map((pain, idx) => (
                          <li key={idx} className="leading-relaxed">
                            - {pain}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {rec.objections.length > 0 ? (
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        ข้อโต้แย้งของลูกค้า (Objections)
                      </h4>
                      <div className="mt-1.5 space-y-1.5">
                        {rec.objections.map((obj, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-rose-200/70 bg-rose-50/40 p-2.5 text-xs"
                          >
                            <span className="inline-block rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              {obj.categoryLabel}
                            </span>
                            <p className="mt-1 leading-relaxed text-slate-800">
                              {obj.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {rec.stuckQuestions.length > 0 ? (
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        คำถามที่ติดในห้องประชุม (Stuck Questions)
                      </h4>
                      <div className="mt-1.5 space-y-1.5">
                        {rec.stuckQuestions.map((sq, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-2.5 text-xs text-slate-800"
                          >
                            <span className="font-medium text-amber-800">
                              [{sq.answered ? 'ตอบแล้ว' : 'รอคำตอบมาตรฐาน'}]
                            </span>{' '}
                            {sq.question}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {rec.transcriptSnippet ? (
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        ข้อความถอดเสียงตัวอย่าง (Transcript Quote)
                      </h4>
                      <p className="mt-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                        &ldquo;{rec.transcriptSnippet}&rdquo;
                      </p>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200/80 px-5 py-4">
              <Link
                href={
                  evidenceDrawer.records[0]
                    ? `/record?recordId=${encodeURIComponent(
                        evidenceDrawer.records[0].id
                      )}`
                    : '/record'
                }
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                เปิดบันทึกฉบับเต็มในหน้า A4 Record Hub
                <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
