'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  Flame,
  Globe,
  Headphones,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AgentBadge, AgentHeader } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { PipelineIntelligenceCard } from '@/components/dashboard/PipelineIntelligenceCard';
import { SalesAnalyticsBento } from '@/components/dashboard/SalesAnalyticsBento';
import { useDialogFocus } from '@/components/shell/useDialogFocus';
import {
  deriveTeamCoachingProfiles,
  summarizeTeamCoaching,
} from '@/lib/agents/coaching';
import { analyzeWinLoss } from '@/lib/agents/winloss';
import { weightedForecast } from '@/lib/forecast';
import {
  computeForecastGrid,
  selectWeeklyInspectionDeals,
  type DealHealthRiskKind,
} from '@/lib/salesIntelligence';
import { INDUSTRY_PRESETS } from '@/lib/industryPresets';
import { MONTHLY_STATS, WEEKLY_STATS } from '@/lib/mock-data';
import {
  isKnowledgeBaseEmpty,
  selectAgentHubCounts,
  selectStuckQuestions,
} from '@/lib/selectors';
import { useSalesOS } from '@/lib/store';
import { TeamPerformancePanel } from '@/components/dashboard/TeamPerformancePanel';
import type {
  AgentId,
  BusinessPersona,
  Deal,
  IndustryPreset,
  LeadTemp,
} from '@/lib/types';
import {
  STAGE_LABELS,
  TEMP_META,
  downloadTextFile,
  escapeCsvCell,
  formatCompactThb,
  formatNumber,
  formatPercent,
  formatThaiDate,
  formatThb,
} from '@/lib/formatters';

const PILLAR_BAR_COLORS: Record<'people' | 'price' | 'product', string> = {
  people: 'bg-blue-600',
  price: 'bg-sky-500',
  product: 'bg-slate-400',
};

const RISK_BADGE_META: Record<
  DealHealthRiskKind,
  { label: string; className: string }
> = {
  logging_gap: {
    label: 'Logging Gap',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  neglected_deal: {
    label: 'Neglected Deal',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  single_threaded: {
    label: 'Single-Threaded',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  velocity_slip: {
    label: 'Velocity Slip',
    className: 'border-orange-200 bg-orange-50 text-orange-800',
  },
  healthy: {
    label: 'Healthy',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

function getHealthScorePillClass(score: number): string {
  if (score >= 75) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (score >= 50) {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
  return 'border-rose-200 bg-rose-50 text-rose-700';
}

function renderRiskIcon(kind: DealHealthRiskKind) {
  switch (kind) {
    case 'logging_gap':
      return <ClipboardCheck className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
    case 'neglected_deal':
      return <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
    case 'single_threaded':
      return <Users className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
    case 'velocity_slip':
      return <Clock className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
    default:
      return <ShieldCheck className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
  }
}

function buildWebsiteIntel(
  deal: Deal,
  preset: IndustryPreset,
  persona: BusinessPersona
): string {
  const domain = deal.email.includes('@') ? deal.email.split('@')[1] : 'corporate-site.co.th';
  const focus = persona.industry.trim() || preset.label;
  return `${domain} (${focus}) — ${preset.websiteIntelHint}`;
}

export default function DashboardPage() {
  const {
    deals,
    persona,
    activePreset,
    applyPreset,
    exportMktAudienceCsv,
    setOpenDrawer,
    knowledge,
    meetingRecords,
    crmDrafts,
    outcomes,
    coachingPlans,
    roleplayHistory,
    actionedInsightIds,
    crmMode,
    t,
  } = useSalesOS();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [selectedTemp, setSelectedTemp] = useState<LeadTemp | 'all'>('all');
  const [exportedLabel, setExportedLabel] = useState<string | null>(null);
  const [showBriefModal, setShowBriefModal] = useState(false);
  const [briefDownloaded, setBriefDownloaded] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showLegacy, setShowLegacy] = useState(false);
  const [showInspectionList, setShowInspectionList] = useState(true);
  const [crmPipelineOverride, setCrmPipelineOverride] = useState<
    boolean | null
  >(null);
  const showCrmPipeline = crmPipelineOverride ?? crmMode === 'native';

  useEffect(() => {
    setMounted(true);
  }, []);

  const briefModalRef = useDialogFocus(showBriefModal, () =>
    setShowBriefModal(false)
  );

  const chartData = period === 'weekly' ? WEEKLY_STATS : MONTHLY_STATS;

  const forecast = useMemo(() => weightedForecast(deals), [deals]);
  const forecastGrid = useMemo(() => computeForecastGrid(deals), [deals]);
  const weeklyInspectionDeals = useMemo(
    () => selectWeeklyInspectionDeals(deals, 8),
    [deals]
  );

  const metrics = useMemo(() => {
    const activeDeals = deals.filter((d) => d.stage !== 'lost');
    const hotDeals = activeDeals.filter((d) => d.temp === 'hot');
    const warmDeals = activeDeals.filter((d) => d.temp === 'warm');
    const coldDeals = activeDeals.filter((d) => d.temp === 'cold');
    const overdueCount = activeDeals.filter(
      (d) => d.stage !== 'won' && d.isOverdue
    ).length;

    return {
      activeCount: activeDeals.length,
      hotDeals,
      warmDeals,
      coldDeals,
      hotValue: hotDeals.reduce((s, d) => s + d.value, 0),
      warmValue: warmDeals.reduce((s, d) => s + d.value, 0),
      coldValue: coldDeals.reduce((s, d) => s + d.value, 0),
      overdueCount,
    };
  }, [deals]);

  const funnelRows = useMemo(() => {
    const total = Math.max(metrics.activeCount, 1);
    return [
      {
        temp: 'hot' as const,
        label: 'Hot Ready',
        count: metrics.hotDeals.length,
        value: metrics.hotValue,
        pct: Math.round((metrics.hotDeals.length / total) * 100),
        barClass: 'bg-blue-600',
      },
      {
        temp: 'warm' as const,
        label: 'Warm Nurture',
        count: metrics.warmDeals.length,
        value: metrics.warmValue,
        pct: Math.round((metrics.warmDeals.length / total) * 100),
        barClass: 'bg-sky-400',
      },
      {
        temp: 'cold' as const,
        label: 'Cold Outreach',
        count: metrics.coldDeals.length,
        value: metrics.coldValue,
        pct: Math.round((metrics.coldDeals.length / total) * 100),
        barClass: 'bg-slate-300',
      },
    ];
  }, [metrics]);

  const priorityDeals = useMemo(() => {
    const list =
      selectedTemp === 'all'
        ? deals
        : deals.filter((d) => d.temp === selectedTemp);
    return [...list]
      .sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || b.value - a.value)
      .slice(0, 4);
  }, [deals, selectedTemp]);

  const masterBriefRows = useMemo(
    () =>
      deals.map((deal) => ({
        deal,
        websiteIntel: buildWebsiteIntel(deal, activePreset, persona),
        meetingSummary: `${deal.preMeetingBrief} | ข้อโต้แย้ง: ${deal.objection}`,
      })),
    [deals, activePreset, persona]
  );

  const lossPillars = activePreset.lossPillars;

  const kbEmpty = useMemo(() => isKnowledgeBaseEmpty(knowledge), [knowledge]);

  const hubCounts = useMemo(
    () =>
      selectAgentHubCounts({
        deals,
        meetingRecords,
        crmDrafts,
        outcomes,
        coachingPlans,
        knowledge,
        roleplayHistory,
        actionedInsightIds,
      }),
    [
      deals,
      meetingRecords,
      crmDrafts,
      outcomes,
      coachingPlans,
      knowledge,
      roleplayHistory,
      actionedInsightIds,
    ]
  );

  const coachingProfiles = useMemo(
    () =>
      deriveTeamCoachingProfiles({
        meetingRecords,
        coachingPlans,
        deals,
        activePreset,
      }),
    [meetingRecords, coachingPlans, deals, activePreset]
  );

  const teamSummary = useMemo(
    () => summarizeTeamCoaching(coachingProfiles),
    [coachingProfiles]
  );

  const winLossSummary = useMemo(
    () =>
      analyzeWinLoss({
        outcomes,
        deals,
        meetingRecords,
      }),
    [outcomes, deals, meetingRecords]
  );

  const unansweredStuck = useMemo(
    () => selectStuckQuestions(meetingRecords, { unansweredOnly: true }),
    [meetingRecords]
  );

  const topImprovements = useMemo(() => {
    const items: Array<{
      id: string;
      agent: AgentId;
      title: string;
      detail: string;
      evidenceLabel: string;
      recordIds: string[];
      href: string;
      ctaLabel: string;
    }> = [];

    // Item 1: Pending A5 CRM Drafts or Unanswered A9 Stuck Questions
    if (hubCounts.pendingDrafts > 0) {
      const pendingDrafts = crmDrafts.filter((d) => d.status === 'draft');
      const recIds = Array.from(new Set(pendingDrafts.map((d) => d.recordId)));
      items.push({
        id: 'imp-crm-drafts',
        agent: 'A5',
        title: `อนุมัติร่างอัปเดต CRM ค้างตรวจ (${formatNumber(hubCounts.pendingDrafts)} รายการ)`,
        detail:
          'มีบันทึกประชุมจาก A4 ที่สร้างร่างอัปเดต Stage, BANT และวันติดตามแล้ว รอทีมตรวจ Diff และกด Apply เพื่อไม่ให้ Pipeline คลาดเคลื่อน',
        evidenceLabel: `หลักฐาน A4: ${recIds.slice(0, 2).join(', ') || 'บันทึกประชุมล่าสุด'}`,
        recordIds: recIds,
        href: '/crm',
        ctaLabel: 'ตรวจร่าง A5 ใน CRM',
      });
    } else if (unansweredStuck.length > 0) {
      const recIds = Array.from(
        new Set(unansweredStuck.map((q) => q.recordId))
      );
      items.push({
        id: 'imp-stuck-questions',
        agent: 'A8',
        title: `ปิดช่องว่างคำถามที่เซลส์ยังตอบไม่ได้ (${formatNumber(unansweredStuck.length)} ข้อ)`,
        detail: `คำถามล่าสุดที่ติดในห้องประชุม: "${unansweredStuck[0].question}" — ควรเพิ่มคำตอบมาตรฐานเข้าคลัง KB และให้ทีมทำ Quiz`,
        evidenceLabel: `หลักฐาน A4: ${recIds.slice(0, 2).join(', ')}`,
        recordIds: recIds,
        href: '/team?tab=quiz',
        ctaLabel: 'เปิดคลังข้อสอบสินค้า',
      });
    } else {
      items.push({
        id: 'imp-record-hub',
        agent: 'A4',
        title: 'เพิ่มบันทึกประชุมเข้าสู่ A4 Data Hub อย่างต่อเนื่อง',
        detail:
          'ทุกการบันทึก First/Proposal Meeting จะสร้างร่าง A5, อัปเดตแผนโค้ช A8 และสะสมหลักฐานให้ A6/A9 อัตโนมัติ',
        evidenceLabel: `บันทึกใน Hub ปัจจุบัน: ${formatNumber(meetingRecords.length)} รายการ`,
        recordIds: meetingRecords.slice(0, 2).map((r) => r.id),
        href: '/record',
        ctaLabel: 'บันทึกประชุมใหม่ (A4)',
      });
    }

    // Item 2: Top Loss Driver from A6 Win/Loss or Unanswered Stuck Questions
    const topLoss = winLossSummary.topLossReasons[0];
    if (topLoss) {
      items.push({
        id: 'imp-winloss-driver',
        agent: 'A6',
        title: `ลดสาเหตุหลุดดีลหลัก: ${topLoss.label}`,
        detail: topLoss.sampleQuote
          ? `พบใน ${formatNumber(topLoss.count)} ดีลที่ปิดแพ้ (มูลค่ารวม ${formatCompactThb(topLoss.totalValue)}) — ตัวอย่างจากห้องประชุม: "${topLoss.sampleQuote.slice(0, 88)}"`
          : `พบซ้ำใน ${formatNumber(topLoss.count)} ดีลที่ปิดแพ้ ควรตรวจสอบข้อเสนอและเงื่อนไขในหน้า Insights`,
        evidenceLabel:
          topLoss.evidenceRecordIds.length > 0
            ? `หลักฐาน A4 (${topLoss.evidenceRecordIds.length}): ${topLoss.evidenceRecordIds.slice(0, 2).join(', ')}`
            : `n=${topLoss.count} ดีลปิดแพ้`,
        recordIds: topLoss.evidenceRecordIds,
        href: '/insights?tab=winloss',
        ctaLabel: 'วิเคราะห์ Win/Loss & A9',
      });
    } else {
      items.push({
        id: 'imp-winloss-empty',
        agent: 'A9',
        title: 'ติดตามดีลค้างกำหนดและเก็บเหตุผลแพ้-ชนะให้ครบ',
        detail: `ขณะนี้มีดีลเลยกำหนด ${formatNumber(metrics.overdueCount)} รายการ ควรอัปเดตสถานะใน CRM เพื่อสร้างฐานข้อมูลวิเคราะห์ A6/A9`,
        evidenceLabel: `ดีลปิดแล้ว ${formatNumber(winLossSummary.totalClosed)} รายการ`,
        recordIds: [],
        href: '/insights?tab=business',
        ctaLabel: 'เปิดหน้า Insights (A6/A9)',
      });
    }

    // Item 3: Weakest Rep/Skill from A8 Coaching Profiles or Unanswered Questions
    const weakestProfile = [...coachingProfiles].sort(
      (a, b) => a.overallSkillAvg - b.overallSkillAvg
    )[0];
    if (weakestProfile) {
      const weakSkill = weakestProfile.weakestSkills[0];
      items.push({
        id: 'imp-rep-coaching',
        agent: 'A8',
        title: `โค้ชเร่งด่วน: ${weakestProfile.rep.name} (${weakestProfile.rep.role}) — ${weakSkill.shortLabel} ${weakSkill.score}/100`,
        detail: `แผน 30 วันแรก: ${weakestProfile.plan.d30[0] ?? weakestProfile.rep.coachingFocus}`,
        evidenceLabel:
          weakestProfile.basedOnRecordIds.length > 0
            ? `หลักฐาน A4 (${weakestProfile.basedOnRecordIds.length}): ${weakestProfile.basedOnRecordIds.slice(0, 2).join(', ')}`
            : `จากคะแนนทีมปัจจุบัน ${weakestProfile.overallSkillAvg}/100`,
        recordIds: weakestProfile.basedOnRecordIds,
        href: weakestProfile.rep.status === 'NEEDS_DRILL' ? '/roleplay' : '/team?tab=coaching',
        ctaLabel:
          weakestProfile.rep.status === 'NEEDS_DRILL'
            ? 'ส่งซ้อม Role-Play (A10)'
            : 'เปิดแผนโค้ช 30-60-90 (A8)',
      });
    } else if (unansweredStuck.length > 0) {
      items.push({
        id: 'imp-stuck-fallback',
        agent: 'A8',
        title: `คำถามลูกค้าค้างตอบ (${formatNumber(unansweredStuck.length)} ข้อ)`,
        detail: unansweredStuck[0].question,
        evidenceLabel: `หลักฐาน A4: ${unansweredStuck[0].recordId}`,
        recordIds: [unansweredStuck[0].recordId],
        href: '/team?tab=quiz',
        ctaLabel: 'เปิดคลังข้อสอบสินค้า',
      });
    }

    return items.slice(0, 3);
  }, [
    coachingProfiles,
    crmDrafts,
    hubCounts.pendingDrafts,
    meetingRecords,
    metrics.overdueCount,
    unansweredStuck,
    winLossSummary,
  ]);

  const handleExportMkt = () => {
    const csv = exportMktAudienceCsv(selectedTemp);
    const suffix = selectedTemp === 'all' ? 'all' : selectedTemp;
    downloadTextFile(
      `crystal-mkt-audience-${suffix}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    const labelMap: Record<LeadTemp | 'all', string> = {
      all: 'ทุกกลุ่ม',
      hot: 'Hot',
      warm: 'Warm',
      cold: 'Cold',
    };
    setExportedLabel(`ส่งออก CSV (${labelMap[selectedTemp]}) แล้ว`);
    window.setTimeout(() => setExportedLabel(null), 2200);
  };

  const handleDownloadMasterBriefCsv = () => {
    const headers = [
      'Company',
      'ContactName',
      'Role',
      'LeadTemp',
      'Stage',
      'ValueTHB',
      'Owner',
      'WebsiteIntel',
      'PastMeetingsMasterBrief',
      'KeyObjection',
      'NextFollowUp',
    ];
    const rows = masterBriefRows.map(({ deal, websiteIntel, meetingSummary }) =>
      [
        escapeCsvCell(deal.company),
        escapeCsvCell(deal.contactName),
        escapeCsvCell(deal.contactRole),
        escapeCsvCell(deal.temp.toUpperCase()),
        escapeCsvCell(STAGE_LABELS[deal.stage]),
        escapeCsvCell(deal.value),
        escapeCsvCell(deal.owner),
        escapeCsvCell(websiteIntel),
        escapeCsvCell(meetingSummary),
        escapeCsvCell(deal.objection),
        escapeCsvCell(deal.nextFollowUpDate),
      ].join(',')
    );
    const csvContent = `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
    downloadTextFile(
      'master_account_brief_sheet.csv',
      csvContent,
      'text/csv;charset=utf-8'
    );
    setBriefDownloaded(true);
    window.setTimeout(() => setBriefDownloaded(false), 2400);
  };

  return (
    <div className="space-y-6 pb-24">
      {/* A1 Sales Performance & Coaching Header + Obsidian Executive Summary Strip */}
      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-4 sm:px-6">
          <AgentHeader
            agent="A1"
            title="A1 · Sales Performance & Coaching — Dashboard พัฒนาเซลล์"
            subtitle={
              showCrmPipeline
                ? 'มุมมองพัฒนาทีมขายจากบันทึกประชุม A4 + การ์ดมูลค่า CRM Pipeline (A5 Add-on)'
                : 'โฟกัสผลงานทีมขาย การโค้ช และคะแนนการคุยจริงจาก A4 (แยกการ์ด CRM Pipeline เพื่อไม่ซ้ำซ้อนกับ Salesforce / HubSpot)'
            }
            rightSlot={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showCrmPipeline}
                    onClick={() => setCrmPipelineOverride(!showCrmPipeline)}
                    className={`inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                      showCrmPipeline
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-[#E2E8F0] bg-white text-slate-700 hover:border-blue-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`inline-flex h-3.5 w-6 items-center rounded-full p-0.5 transition-colors ${
                        showCrmPipeline
                          ? 'justify-end bg-blue-600'
                          : 'justify-start bg-slate-300'
                      }`}
                    >
                      <span className="h-2.5 w-2.5 rounded-full bg-white shadow-xs" />
                    </span>
                    <span>แสดง CRM Pipeline (A5 Add-on)</span>
                  </button>
                  <HelpTip
                    title="ทำไม A1 แยก Sales Performance ออกจาก CRM Pipeline?"
                    what="บริษัทที่มี CRM อยู่แล้ว (เช่น Salesforce หรือ HubSpot) มักดูมูลค่า Pipeline ใน CRM หลักอยู่แล้ว หน้า A1 จึงเน้นพัฒนาทักษะเซลล์ คะแนนคอล A4 และแผนโค้ชเป็นค่าเริ่มต้น"
                    when="กดเปิดสวิตช์นี้เมื่อใช้ A5 Auto-CRM (Native) หรือต้องการดู Pipeline Value, Funnel และ Priority Deals บนหน้านี้ชั่วคราว"
                    result="ซ่อน/แสดงการ์ด Pipeline Value และ Funnel ได้ทันทีใน 1 คลิก (เปิดอัตโนมัติเมื่อตั้งค่าโหมด Native CRM)"
                  />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                  {t('kpi.meetings')}: {formatNumber(hubCounts.totalRecords)}
                </span>
                <Link
                  href="/record"
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  {t('nav.record.label')}
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
              </div>
            }
          />
        </div>

        {/* Subtle Obsidian #09090B Executive Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#09090B] px-4 py-2.5 text-[11.5px] text-slate-300 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {persona.companyName.trim() || activePreset.persona.companyName}
            </span>
            <span className="text-slate-400">
              กลุ่มธุรกิจ: <span className="text-slate-200">{activePreset.label}</span>
            </span>
            <span className="tabular-nums text-slate-400">
              คะแนนเฉลี่ยทีม{' '}
              <span className="font-semibold text-white">
                {formatNumber(teamSummary.avgScore)}/100
              </span>
            </span>
            <span className="tabular-nums text-slate-400">
              พร้อมลงสนาม{' '}
              <span className="font-semibold text-white">
                {formatNumber(teamSummary.passCount)}/{formatNumber(coachingProfiles.length)} คน
              </span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="text-slate-400">
              Pipeline ในมือ{' '}
              <span className="font-semibold text-white">
                {forecast.total > 0 ? formatCompactThb(forecast.total) : '--'}
              </span>
            </span>
            {forecast.byStage.won.count === 0 ? (
              <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                ข้อมูลตัวอย่าง Sandbox
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {/* Top 4 Executive KPIs + Single Canonical Team Performance & Coaching Leaderboard */}
      <TeamPerformancePanel
        coachingProfiles={coachingProfiles}
        teamSummary={teamSummary}
        deals={deals}
        meetingRecords={meetingRecords}
      />

      {/* A1 Pinterest-Style Executive Visual Analytics Bento */}
      <SalesAnalyticsBento
        mounted={mounted}
        deals={deals}
        coachingProfiles={coachingProfiles}
        teamSummary={teamSummary}
      />

      {/* Honest Empty Knowledge Base Warning Banner */}
      {kbEmpty ? (
        <section
          role="status"
          aria-label="แจ้งเตือนคลังความรู้ยังว่าง"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/90 px-4 py-3 text-amber-950 sm:px-5"
        >
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0"
              strokeWidth={1.75}
            />
            <div className="min-w-0 text-xs leading-relaxed">
              <span className="font-semibold">
                KB ยังว่าง: A3/A9 จะแม่นยำน้อยลง
              </span>{' '}
              — เพิ่มเว็บไซต์ สเปกสินค้า (.txt/.md/.csv) และ Case Study ของธุรกิจคุณเพื่อให้ Agent จับคู่สินค้าและออกข้อสอบตรงบริบทจริง
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpenDrawer('onboarding')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100/70"
          >
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
            เพิ่มสเปกสินค้า &amp; Case Study
          </button>
        </section>
      ) : null}

      {/* Sleek Active Industry Persona Switcher Strip */}
      <section
        aria-label="โปรไฟล์ธุรกิจที่กำลังใช้งาน"
        className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] sm:px-5"
      >
        <div className="flex min-w-0 max-w-full flex-1 items-start gap-2.5 sm:items-center">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Building2 className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-900">
                {persona.companyName.trim() || activePreset.persona.companyName}
              </span>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                {activePreset.label}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                {activePreset.taxBadge}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {persona.productService.trim() || activePreset.persona.productService}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <label htmlFor="dash-industry-select" className="sr-only">
            สลับอุตสาหกรรม ({INDUSTRY_PRESETS.length} ธุรกิจ)
          </label>
          <select
            id="dash-industry-select"
            value={activePreset.id}
            onChange={(e) => applyPreset(e.target.value, true)}
            className="h-9 w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none sm:w-auto sm:max-w-[230px]"
          >
            {INDUSTRY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.order}. {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOpenDrawer('notices')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 tabular-nums"
          >
            <BellRing
              className={`h-3.5 w-3.5 ${
                metrics.overdueCount > 0 ? 'text-rose-500' : 'text-slate-400'
              }`}
              strokeWidth={1.75}
            />
            ติดตามเร่งด่วน ({formatNumber(metrics.overdueCount)})
          </button>
          <button
            type="button"
            onClick={() => setOpenDrawer('persona')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
            ปรับ Persona เต็ม
          </button>
          <HelpTip
            title={`สลับ ${INDUSTRY_PRESETS.length} อุตสาหกรรมไทย`}
            what={`เลือกจำลองข้อมูลทั้งระบบให้ตรงกับธุรกิจจริงของคุณทั้ง ${INDUSTRY_PRESETS.length} กลุ่ม (คลินิก, ทันตกรรม, รร.นานาชาติ, กฎหมาย, เกษตร, แฟรนไชส์, EV ฯลฯ)`}
            when="ใช้เปลี่ยนบริบททันทีเมื่อเริ่มใช้งานหรือต้องการเดโมให้ทีม/ลูกค้าแต่ละสาย"
            result="เปลี่ยนทั้งดีล CRM, ข้อโต้แย้ง, โครงสร้างใบเสนอราคา/ภาษี, สคริปต์ซ้อมขาย และข้อสอบสินค้าใน 1 คลิก"
          />
        </div>
      </section>

      {/* Top 4 CRM Pipeline KPI Cards (A5 Add-on — hidden by default in Companion CRM mode) */}
      {showCrmPipeline ? (
      <section
        aria-label="ตัวชี้วัดหลัก CRM Pipeline"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                {t('kpi.pipeline')}
              </span>
              <HelpTip
                title="มูลค่า Pipeline รวม"
                what="ยอดรวมมูลค่าดีลทั้งหมดที่ยังดำเนินการอยู่ (ไม่รวมดีลที่ Lost)"
                when="ใช้ประเมินมูลค่ารวมของโอกาสขายในมือทีมตอนนี้"
                result="อัปเดตอัตโนมัติทันทีเมื่อมีการเพิ่มหรือแก้ไขดีลใน CRM"
              />
            </div>
            <Wallet className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCompactThb(forecast.total)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {formatNumber(metrics.activeCount)} ดีลกำลังติดตาม
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                {t('kpi.weighted')}
              </span>
              <HelpTip
                title="Weighted Forecast (คาดการณ์ยอดถ่วงน้ำหนัก)"
                what="คำนวณมูลค่าดีลคูณด้วยน้ำหนักโอกาสปิดตามขั้น: New 10% · Discovery 25% · Proposal 50% · Negotiation 75% · Won 100% · Lost 0%"
                when="ใช้ประเมินยอดขายที่น่าจะเกิดขึ้นจริงแทนการดู Pipeline ดิบ"
                result="อัปเดตอัตโนมัติตามขั้นดีลและมูลค่าปัจจุบันใน CRM"
              />
            </div>
            <Scale className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCompactThb(forecast.weighted)}
          </p>
          <p className="mt-1 text-xs text-slate-500">ถ่วงน้ำหนักตามขั้น</p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                Hot Deals พร้อมปิด
              </span>
              <HelpTip
                title="Hot Deals พร้อมปิด"
                what="จำนวนและมูลค่าดีลที่มีโอกาสปิดการขายสูงที่สุด"
                when="ใช้จัดลำดับความสำคัญโทรติดตามก่อนกลุ่มอื่น"
                result="ช่วยให้ทีมโฟกัสดีลที่พร้อมเซ็นสัญญาในสัปดาห์นี้"
              />
            </div>
            <Flame className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCompactThb(metrics.hotValue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {formatNumber(metrics.hotDeals.length)} ดีลความสำคัญสูง
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                {t('kpi.winRate')}
              </span>
              <HelpTip
                title="อัตราปิดการขาย (Win Rate)"
                what="สัดส่วนดีลที่ปิดการขายสำเร็จ (Won) เทียบกับจำนวนดีลทั้งหมดในระบบ"
                when="ใช้ติดตามประสิทธิภาพการคัดกรองและการปิดการขายจริงของทีม"
                result="อัปเดตทันทีเมื่อมีการเปลี่ยนสถานะดีลเป็น Won หรือ Lost ใน CRM"
              />
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {forecast.byStage.won.count > 0
                ? formatPercent(forecast.winRate, 1)
                : '--'}
            </p>
            {forecast.byStage.won.count === 0 ? (
              <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                ข้อมูลตัวอย่าง Sandbox
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {forecast.byStage.won.count > 0
              ? `ปิดชนะ ${formatNumber(forecast.byStage.won.count)} จาก ${formatNumber(deals.length)} ดีล`
              : `กำลังดูแล ${formatNumber(metrics.activeCount)} ดีลในมือ`}
          </p>
        </div>
      </section>
      ) : null}

      {/* Top 3 Evidence-Backed Improvement Actions */}
      <section
        aria-label={t('a1.improve3')}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 text-[#1D4ED8]"
              strokeWidth={1.75}
            />
            <h2 className="text-sm font-semibold text-slate-900">
              {t('a1.improve3')}
            </h2>
            <HelpTip
              title="ประเด็นควรปรับ 3 ข้อจากหลักฐานจริง"
              what="ดึงข้อมูลสดจากร่าง A5 ค้างตรวจ, สาเหตุหลุดดีล A6, คำถามที่ติดใน A9 และคะแนนทักษะต่ำสุดจาก A8"
              when="ใช้กำหนด Action แรกของวันโดยไม่ต้องเดาเอง"
              result="คลิกลิงก์ของแต่ละข้อเพื่อเข้าไปจัดการต่อในหน้า Agent ที่เกี่ยวข้องทันที"
            />
          </div>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            3 priority actions
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {topImprovements.map((item, idx) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-slate-50/50 p-4"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                    {idx + 1}
                  </span>
                  <AgentBadge agent={item.agent} variant="inline" />
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {item.title}
                  </p>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {item.detail}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0]/80 pt-3">
                <span className="rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono text-[10.5px] text-slate-500 tabular-nums">
                  {item.evidenceLabel}
                </span>
                <Link
                  href={item.href}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  {item.ctaLabel}
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Executive 45-Min Weekly Pipeline Inspection & Forecast Grid */}
      <section
        aria-label="โหมดตรวจ Pipeline รายสัปดาห์ (45 นาที) & Forecast Grid"
        className="min-w-0 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Activity className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
            <h2 className="text-sm font-semibold text-slate-900">
              โหมดตรวจ Pipeline รายสัปดาห์ (45 นาที) &amp; Forecast Grid
            </h2>
            <HelpTip
              title="โหมดตรวจ Pipeline รายสัปดาห์ (45 นาที)"
              what="สรุปตัวเลขคาดการณ์ยอดขาย 4 ระดับ (Commit, Best Case, AI Predicted, At-Risk Value) พร้อมคัดดีลที่คะแนนสุขภาพต่ำสุด 6-8 ดีลแรกมาซักถามในประชุมประจำสัปดาห์"
              when="ใช้เปิดนำประชุม Weekly Pipeline Review 45 นาที เพื่อตัดสินใจให้ไวว่าดีลไหนจะปิดจริงและดีลไหนต้องช่วยแก้จุดติดขัด"
              result="เห็นมูลค่าเสี่ยงและสาเหตุหลักรายดีล (Logging Gap, Neglected Deal, Single-Threaded, Velocity Slip) พร้อมกดเข้าไปจัดการใน A5 CRM ได้ทันที"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 tabular-nums sm:inline-flex">
              <Clock className="h-3 w-3 text-slate-400" strokeWidth={1.75} />
              Closed Won: {formatThb(forecastGrid.closedWon)}
            </span>
            <button
              type="button"
              onClick={() => setShowInspectionList((v) => !v)}
              aria-expanded={showInspectionList}
              aria-controls="weekly-inspection-list"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-slate-50"
            >
              <span>
                {showInspectionList
                  ? 'ซ่อนรายชื่อดีลเสี่ยง'
                  : `ดูดีลเสี่ยง Top ${weeklyInspectionDeals.length}`}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  showInspectionList ? 'rotate-180' : ''
                }`}
                strokeWidth={1.75}
              />
            </button>
          </div>
        </div>

        {/* Forecast Grid: 4 Executive Metric Tiles */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/40 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Commit
              </span>
              <ShieldCheck
                className="h-4 w-4 text-emerald-600"
                strokeWidth={1.75}
              />
            </div>
            <p className="mt-2.5 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatThb(forecastGrid.commit)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              ดีลขั้นเจรจา / มั่นใจปิดตามแผน
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Best Case
              </span>
              <Target className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
            </div>
            <p className="mt-2.5 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatThb(forecastGrid.bestCase)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              ดีลขั้นเสนอราคา / กรณีดีที่สุด
            </p>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wide text-blue-700 uppercase">
                AI Predicted
              </span>
              <TrendingUp
                className="h-4 w-4 text-blue-600"
                strokeWidth={1.75}
              />
            </div>
            <p className="mt-2.5 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatThb(forecastGrid.aiPredicted)}
            </p>
            <p className="mt-1 text-[11px] text-blue-700/80 tabular-nums">
              Pipeline ทั่วไป {formatThb(forecastGrid.pipeline)}
            </p>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              forecastGrid.atRiskValue > 0
                ? 'border-rose-200/90 bg-rose-50/40'
                : 'border-[#E2E8F0] bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-semibold tracking-wide uppercase ${
                  forecastGrid.atRiskValue > 0
                    ? 'text-rose-700'
                    : 'text-slate-500'
                }`}
              >
                At-Risk Value
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  forecastGrid.atRiskValue > 0
                    ? 'text-rose-600'
                    : 'text-slate-400'
                }`}
                strokeWidth={1.75}
              />
            </div>
            <p
              className={`mt-2.5 text-xl font-semibold tracking-tight tabular-nums ${
                forecastGrid.atRiskValue > 0
                  ? 'text-rose-900'
                  : 'text-slate-900'
              }`}
            >
              {formatThb(forecastGrid.atRiskValue)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              มูลค่าดีลเสี่ยงหรือ Health &lt; 60
            </p>
          </div>
        </div>

        {/* Collapsible Top 6-8 At-Risk Deals List */}
        {showInspectionList ? (
          <div id="weekly-inspection-list">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Top {weeklyInspectionDeals.length} ดีลเสี่ยงสูงสุดประจำสัปดาห์
                </h3>
                <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                  เรียงจาก Health Score ต่ำสุด → มูลค่าสูงสุด
                </span>
              </div>
              <Link
                href="/crm"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                เปิดหน้า A5 CRM ทั้งหมด
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            </div>

            {weeklyInspectionDeals.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500">
                ยังไม่มีดีลที่เปิดอยู่สำหรับตรวจในสัปดาห์นี้
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {weeklyInspectionDeals.map(({ deal, health }) => {
                    const riskMeta = RISK_BADGE_META[health.riskKind];
                    const scoreClass = getHealthScorePillClass(health.score);
                    return (
                      <div key={deal.id} className="space-y-2.5 px-5 py-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {deal.company}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {deal.owner} · {STAGE_LABELS[deal.stage]}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${scoreClass}`}
                          >
                            {health.score}/100
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${riskMeta.className}`}
                          >
                            {renderRiskIcon(health.riskKind)}
                            {riskMeta.label}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 tabular-nums">
                            {formatThb(deal.value)}
                          </span>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-600">
                          {health.reasons[0] ?? health.riskLabel}
                        </p>

                        <Link
                          href="/crm"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700"
                        >
                          ตรวจใน A5 CRM
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </Link>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (md+) */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                        <th className="px-6 py-2.5">บริษัท / ผู้ดูแล</th>
                        <th className="px-4 py-2.5 text-right">มูลค่า</th>
                        <th className="px-4 py-2.5 text-center">CRM Health</th>
                        <th className="px-4 py-2.5">สัญญาณเสี่ยง</th>
                        <th className="px-4 py-2.5">สาเหตุหลัก</th>
                        <th className="px-6 py-2.5 text-right">ตรวจสอบ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {weeklyInspectionDeals.map(({ deal, health }) => {
                        const riskMeta = RISK_BADGE_META[health.riskKind];
                        const scoreClass = getHealthScorePillClass(health.score);
                        return (
                          <tr
                            key={deal.id}
                            className="transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-6 py-3">
                              <p className="font-semibold text-slate-900">
                                {deal.company}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {deal.owner} · {STAGE_LABELS[deal.stage]}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                              {formatThb(deal.value)}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${scoreClass}`}
                              >
                                {health.score}/100
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${riskMeta.className}`}
                              >
                                {renderRiskIcon(health.riskKind)}
                                {riskMeta.label}
                              </span>
                            </td>
                            <td className="max-w-[260px] px-4 py-3 text-slate-600">
                              <p className="line-clamp-1">
                                {health.reasons[0] ?? health.riskLabel}
                              </p>
                            </td>
                            <td className="px-6 py-3 text-right whitespace-nowrap">
                              <Link
                                href="/crm"
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                              >
                                ตรวจดีล
                                <ArrowUpRight
                                  className="h-3 w-3"
                                  strokeWidth={1.75}
                                />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        ) : null}
      </section>

      {/* CRM Pipeline Intelligence & Velocity (A5 Add-on) */}
      {showCrmPipeline ? (
        <>
          {/* 1 Compact Tabbed Pipeline Intelligence Card (แหล่งที่มา | Funnel) */}
          <PipelineIntelligenceCard deals={deals} mounted={mounted} />

          {/* Legacy Pipeline Velocity & Funnel drawer (collapsed by default) */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
            <button
              type="button"
              onClick={() => setShowLegacy((v) => !v)}
              aria-expanded={showLegacy}
              aria-controls="legacy-pipeline-drawer"
              className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-slate-50 sm:px-5"
            >
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span className="text-sm font-semibold text-slate-900">
                  {t('a1.legacyToggle')}
                </span>
                <span className="text-xs text-slate-500">{t('a1.legacyHint')}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-600">
                {showLegacy ? t('a1.legacyHide') : t('a1.legacyShow')}
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showLegacy ? 'rotate-180' : ''}`}
                  strokeWidth={1.75}
                />
              </span>
            </button>
          </section>
          {showLegacy ? (
        <div id="legacy-pipeline-drawer" className="space-y-6">
      {/* Main Analytics Grid: BarChart (8 cols) + Funnel & MKT Export (4 cols) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recharts BarChart */}
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                {t('a1.velocity')}
              </h2>
              <HelpTip
                title="กราฟ Pipeline Velocity"
                what="แสดงแนวโน้มจำนวน Leads, Won, Follow-Up และ Lost แยกตามรอบเวลา"
                when="ใช้เปรียบเทียบประสิทธิภาพการปิดการขายระหว่างสัปดาห์หรือเดือน"
                result="สลับดูข้อมูลแบบรายสัปดาห์และรายเดือนได้ทันที"
              />
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'weekly', label: 'รายสัปดาห์' },
                  { id: 'monthly', label: 'รายเดือน' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriod(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    period === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Crisp Inline Legend */}
          <div className="mb-4 flex flex-wrap items-center gap-5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
              Leads
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Won
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" />
              Follow-Up
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" />
              Lost
            </span>
          </div>

          <div className="h-[270px] w-full min-w-0 overflow-hidden">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={chartData}
                  margin={{ top: 6, right: 8, left: -16, bottom: 0 }}
                  barGap={4}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#F1F5F9"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    dy={6}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F8FAFC' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '12px',
                      boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="leads"
                    name="Leads"
                    fill="#2563EB"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="won"
                    name="Won"
                    fill="#10B981"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="followUp"
                    name="Follow-Up"
                    fill="#38BDF8"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="lost"
                    name="Lost"
                    fill="#CBD5E1"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-50" />
            )}
          </div>
        </div>

        {/* Funnel Breakdown + Sale <-> MKT Export */}
        <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  {t('a1.funnel')}
                </h2>
                <HelpTip
                  title="สัดส่วน Funnel Hot / Warm / Cold"
                  what="แยกดีลตามระดับความพร้อมซื้อและมูลค่ารวมของแต่ละกลุ่ม"
                  when="คลิกเลือกกลุ่มที่ต้องการกรองดูหรือส่งออกให้ทีมการตลาด"
                  result="กรองตารางด้านล่างและกำหนดกลุ่มเป้าหมายสำหรับปุ่ม Export CSV"
                />
              </div>
              {selectedTemp !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setSelectedTemp('all')}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  ดูทั้งหมด
                </button>
              ) : null}
            </div>

            <div className="mt-5 space-y-4">
              {funnelRows.map((row) => {
                const isSelected = selectedTemp === row.temp;
                return (
                  <button
                    key={row.temp}
                    type="button"
                    onClick={() =>
                      setSelectedTemp((prev) =>
                        prev === row.temp ? 'all' : row.temp
                      )
                    }
                    className={`w-full rounded-xl p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 ring-1 ring-blue-200'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {row.label}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {row.count} ดีล · {formatCompactThb(row.value)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                        style={{ width: `${Math.max(row.pct, 6)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sale <-> MKT 1-Click CSV Export */}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <span>Sale</span>
                  <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                  <span>MKT Audience Sync</span>
                </span>
                <HelpTip
                  title="ส่งออกรายชื่อ CSV ให้ทีม MKT"
                  what="สร้างไฟล์ UTF-8 CSV แยกกลุ่มลูกค้า Hot / Warm / Cold หรือทั้งหมดพร้อมช่องทางที่มา"
                  when="ใช้ส่งรายชื่อให้ทีมการตลาดทำ Retargeting หรือยิงโฆษณาตรงกลุ่ม"
                  result="ดาวน์โหลดไฟล์ crystal-mkt-audience-*.csv ทันที"
                />
              </div>
              <span className="text-[11px] text-slate-400">UTF-8 CSV</span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'hot', label: 'Hot' },
                  { id: 'warm', label: 'Warm' },
                  { id: 'cold', label: 'Cold' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSelectedTemp(pill.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedTemp === pill.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportMkt}
              className="mt-3.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
            >
              {exportedLabel ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={2} />
                  {exportedLabel}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" strokeWidth={1.75} />
                  Export CSV ให้ทีม MKT
                </>
              )}
            </button>
          </div>
        </div>
      </section>
        </div>
      ) : null}
        </>
      ) : null}

      {/* Stage 6 & Stage 7 Row: 3-Pillar Loss Root-Cause Diagnosis + Master Customer Brief Sheet */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Stage 6: 3-Pillar Loss Root-Cause Diagnosis */}
        <div className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)] lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-slate-900">
                {t('a1.lossDiagnosis')}
              </h2>
              <HelpTip
                title="วิเคราะห์สาเหตุปิดดีลไม่ได้ 3 แกน"
                what="แยกต้นตอของดีลที่หลุดหรือชะงักออกเป็น 3 สาเหตุหลัก: ที่คน, ที่ราคา และที่สินค้า"
                when="ใช้สรุปในประชุมบริหารเพื่อสั่งแก้ให้ตรงจุดโดยไม่โทษมั่ว"
                result="เห็นสัดส่วน % และแนวทางแก้ไขพร้อมลิงก์ส่งทีมซ้อมได้ทันที"
              />
            </div>
            <span className="text-xs text-slate-400 tabular-nums">รวม 100%</span>
          </div>

          <div className="mt-5 divide-y divide-slate-100">
            {lossPillars.map((pillar) => (
              <div key={pillar.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {pillar.label}
                    </span>
                    <span className="text-xs font-semibold text-blue-600 tabular-nums">
                      {pillar.pct}%
                    </span>
                  </div>
                  <Link
                    href={pillar.actionHref}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                  >
                    {pillar.id === 'people' ? (
                      <Headphones className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : null}
                    {pillar.actionLabel}
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Link>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${PILLAR_BAR_COLORS[pillar.id]}`}
                    style={{ width: `${pillar.pct}%` }}
                  />
                </div>

                <p className="mt-1.5 text-xs text-slate-500">
                  {pillar.diagnosis}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Stage 7: Master Account Brief + Website Intel -> Sheet Export */}
        <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)] lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  {t('a1.masterBrief')}
                </h2>
                <HelpTip
                  title="สรุป Master Brief + ข้อมูลเว็บลงชีท"
                  what="รวมสรุปการประชุมที่ผ่านมาทุกครั้ง ผสานข้อมูลเว็บไซต์ลูกค้าและสถานะดีลเป็นไฟล์ชีทเดียว"
                  when="ใช้ก่อนเข้าพบผู้บริหารหรือส่งมอบบัญชีลูกค้าข้ามทีม"
                  result="เปิดดูตารางพรีวิวและดาวน์โหลดไฟล์ master_account_brief_sheet.csv พร้อมเปิดใน Google Sheets / Excel"
                />
              </div>
              <Globe className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              รวมประวัติการประชุม MoM + ข้อมูลธุรกิจจากเว็บไซต์ + สถานะล่าสุดของลูกค้าทั้ง{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {deals.length} บัญชี
              </span>{' '}
              พร้อมส่งลง Google Sheets / Excel ใน 1 คลิก
            </p>

            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
              {masterBriefRows.slice(0, 3).map(({ deal, websiteIntel }) => (
                <div key={deal.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-slate-800">
                      {deal.company}
                    </p>
                    <span className="shrink-0 text-[11px] font-medium text-slate-500 tabular-nums">
                      {formatCompactThb(deal.value)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    {websiteIntel}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row">
            <button
              type="button"
              onClick={() => setShowBriefModal(true)}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
            >
              <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
              สรุป Master Brief + ข้อมูลเว็บลงชีท
            </button>
          </div>
        </div>
      </section>

      {/* Priority Follow-Up Snapshot (A5 CRM Add-on) */}
      {showCrmPipeline ? (
      <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {t('a1.priorityDeals')}
            </h2>
            <HelpTip
              title="ดีลเร่งด่วนที่ต้องติดตาม"
              what="จัดอันดับ 4 ดีลสำคัญสุดตามสถานะเลยกำหนดและมูลค่าดีล"
              when="ใช้เช็กรายชื่อที่ควรติดต่อก่อนในแต่ละวัน"
              result="กดจัดการทั้งหมดเพื่อเข้าไปแก้ไขสถานะหรือบันทึกกิจกรรมใน CRM"
            />
            {selectedTemp !== 'all' ? (
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 uppercase">
                {selectedTemp}
              </span>
            ) : null}
          </div>
          <Link
            href="/crm"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
          >
            {t('a1.manageCrm')}
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
        </div>

        {/* Mobile Card List (< md) — Zero 390px Horizontal Overflow */}
        <div className="divide-y divide-slate-100 md:hidden">
          {priorityDeals.map((deal) => {
            const tempInfo = TEMP_META[deal.temp];
            return (
              <div key={deal.id} className="space-y-2 px-5 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {deal.company}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {deal.contactName} · {deal.owner}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tempInfo.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`} />
                    {tempInfo.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    {STAGE_LABELS[deal.stage]}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatThb(deal.value)}
                  </span>
                </div>

                <p
                  className={`text-[11px] tabular-nums ${
                    deal.isOverdue
                      ? 'font-semibold text-rose-600'
                      : 'text-slate-500'
                  }`}
                >
                  ติดตามถัดไป: {formatThaiDate(deal.nextFollowUpDate)}
                  {deal.isOverdue ? ' (เลยกำหนด)' : ''}
                </p>
              </div>
            );
          })}
        </div>

        {/* Desktop Table (md+) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                <th className="px-6 py-3">บริษัท / ผู้ติดต่อ</th>
                <th className="px-4 py-3">สถานะ</th>
                <th className="px-4 py-3">ขั้นตอน</th>
                <th className="px-4 py-3 text-right">มูลค่า</th>
                <th className="px-6 py-3 text-right">ติดตามถัดไป</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {priorityDeals.map((deal) => {
                const tempInfo = TEMP_META[deal.temp];
                return (
                  <tr
                    key={deal.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{deal.company}</p>
                      <p className="text-xs text-slate-500">
                        {deal.contactName} · {deal.owner}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tempInfo.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`} />
                        {tempInfo.label}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {STAGE_LABELS[deal.stage]}
                    </td>
                    <td className="px-4 py-3.5 text-right text-sm font-semibold text-slate-900 tabular-nums">
                      {formatThb(deal.value)}
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs tabular-nums">
                      <span
                        className={
                          deal.isOverdue
                            ? 'font-semibold text-rose-600'
                            : 'text-slate-500'
                        }
                      >
                        {formatThaiDate(deal.nextFollowUpDate)}
                        {deal.isOverdue ? ' (เลยกำหนด)' : ''}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      ) : null}

      {/* Stage 7 Master Account Brief Preview & CSV Export Modal */}
      {showBriefModal ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={() => setShowBriefModal(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Master Customer Brief Sheet"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div
              ref={briefModalRef}
              tabIndex={-1}
              className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none"
            >
              <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
                <div>
                  <p className="text-[11px] font-medium text-blue-600">
                    Stage 7 · Master Sheet Export
                  </p>
                  <h2 className="text-base font-semibold text-slate-900">
                    สรุป Master Brief + ข้อมูลเว็บลงชีท ({deals.length} บัญชี)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBriefModal(false)}
                  aria-label="ปิดหน้าต่าง Master Brief"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="divide-y divide-slate-100">
                  {masterBriefRows.map(({ deal, websiteIntel }) => (
                    <div key={deal.id} className="py-3.5 first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {deal.company}
                        </p>
                        <span className="text-xs font-semibold text-slate-700 tabular-nums">
                          {formatThb(deal.value)} · {STAGE_LABELS[deal.stage]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-blue-700">
                        ข้อมูลเว็บ: {websiteIntel}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        สรุปประชุมล่าสุด: {deal.preMeetingBrief}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 px-6 py-4">
                <span className="text-xs text-slate-500">
                  ไฟล์: master_account_brief_sheet.csv (UTF-8 BOM พร้อมเปิดใน Google Sheets / Excel)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBriefModal(false)}
                    className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    ปิด
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMasterBriefCsv}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs hover:opacity-95"
                  >
                    {briefDownloaded ? (
                      <>
                        <Check className="h-4 w-4" strokeWidth={2} />
                        ดาวน์โหลด CSV แล้ว
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" strokeWidth={1.75} />
                        ดาวน์โหลด Master Brief CSV
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
