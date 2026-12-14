'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BarChart3,
  Flame,
  PieChart as PieChartIcon,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HelpTip } from '@/components/HelpTip';
import type {
  RepCoachingProfile,
  TeamCoachingSummary,
} from '@/lib/agents/coaching';
import { formatCompactThb, formatNumber } from '@/lib/formatters';
import { MONTHLY_STATS, WEEKLY_STATS } from '@/lib/mock-data';
import type { Deal } from '@/lib/types';

interface SalesAnalyticsBentoProps {
  mounted: boolean;
  deals: Deal[];
  coachingProfiles: RepCoachingProfile[];
  teamSummary: TeamCoachingSummary;
}

const SKILL_PALETTE = [
  { key: 'discovery', label: 'Discovery', th: 'ค้นหาปัญหา', color: '#1D4ED8' },
  { key: 'objection', label: 'Objection', th: 'รับมือข้อโต้แย้ง', color: '#0EA5E9' },
  { key: 'closing', label: 'Closing', th: 'ปิดนัด/ปิดดีล', color: '#10B981' },
  { key: 'rapport', label: 'Rapport', th: 'สร้างความไว้ใจ', color: '#6366F1' },
] as const;

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-800 bg-[#09090B]/95 px-3.5 py-2.5 text-white shadow-xl backdrop-blur">
      <p className="text-[11px] font-medium text-slate-400">{label}</p>
      <div className="mt-1.5 space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.dataKey ?? idx}`}
            className="flex items-center justify-between gap-4 text-xs tabular-nums"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-200">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || '#3B82F6' }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-white">
              {entry.dataKey === 'revenue'
                ? formatCompactThb(Number(entry.value ?? 0))
                : `${formatNumber(Number(entry.value ?? 0))} ดีล`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RepScoreTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: {
      name: string;
      role: string;
      score: number;
      weakSkill: string;
      records: number;
    };
  }>;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;
  return (
    <div className="rounded-xl border border-slate-800 bg-[#09090B]/95 px-3.5 py-2.5 text-white shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-white">
          {item.name} ({item.role})
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
            item.score >= 80
              ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-blue-500/20 text-blue-300'
          }`}
        >
          {item.score}/100
        </span>
      </div>
      <p className="mt-1 text-[11px] text-slate-300">
        จุดที่ควรเสริม: {item.weakSkill}
      </p>
      <p className="mt-0.5 text-[10.5px] text-slate-400 tabular-nums">
        อ้างอิงบันทึก A4: {formatNumber(item.records)} คอล
      </p>
    </div>
  );
}

export function SalesAnalyticsBento({
  mounted,
  deals,
  coachingProfiles,
  teamSummary,
}: SalesAnalyticsBentoProps) {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('monthly');

  const trendData = period === 'weekly' ? WEEKLY_STATS : MONTHLY_STATS;

  const hasWonDeals = useMemo(
    () => deals.some((d) => d.stage === 'won'),
    [deals]
  );

  const trendSummary = useMemo(() => {
    const latest = trendData[trendData.length - 1];
    const prev = trendData[trendData.length - 2];
    const totalRev = trendData.reduce((s, d) => s + d.revenue, 0);
    const totalWon = trendData.reduce((s, d) => s + d.won, 0);
    const growthPct =
      prev && prev.revenue > 0
        ? Math.round(((latest.revenue - prev.revenue) / prev.revenue) * 100)
        : 0;
    return {
      latestRev: latest?.revenue ?? 0,
      totalRev,
      totalWon,
      growthPct,
    };
  }, [trendData]);

  const skillDonutData = useMemo(() => {
    return SKILL_PALETTE.map((item) => ({
      ...item,
      value: Math.max(1, Math.round(teamSummary.teamSkillAverages[item.key])),
    }));
  }, [teamSummary.teamSkillAverages]);

  const weakestSkillKey = useMemo(() => {
    const sorted = [...skillDonutData].sort((a, b) => a.value - b.value);
    return sorted[0]?.key ?? 'closing';
  }, [skillDonutData]);

  const repBarData = useMemo(() => {
    return coachingProfiles.map((p) => {
      const weak = p.weakestSkills[0];
      return {
        name: p.rep.name,
        role: p.rep.role,
        score: p.overallSkillAvg,
        records: p.a4RecordCount,
        weakSkill: weak ? `${weak.shortLabel} (${weak.score})` : '-',
        pass: p.overallSkillAvg >= 80,
      };
    });
  }, [coachingProfiles]);

  const dealPulse = useMemo(() => {
    const active = deals.filter((d) => d.stage !== 'lost');
    const totalCount = Math.max(active.length, 1);
    const hot = active.filter((d) => d.temp === 'hot');
    const warm = active.filter((d) => d.temp === 'warm');
    const cold = active.filter((d) => d.temp === 'cold');
    const totalVal = active.reduce((s, d) => s + d.value, 0);

    return {
      totalActive: active.length,
      totalVal,
      segments: [
        {
          id: 'hot',
          label: 'Hot พร้อมปิด',
          count: hot.length,
          value: hot.reduce((s, d) => s + d.value, 0),
          pct: Math.round((hot.length / totalCount) * 100),
          dotClass: 'bg-[#1D4ED8]',
          barClass: 'bg-[#1D4ED8]',
          badgeClass: 'bg-blue-50 text-[#1D4ED8] border-blue-200',
        },
        {
          id: 'warm',
          label: 'Warm กำลังติดตาม',
          count: warm.length,
          value: warm.reduce((s, d) => s + d.value, 0),
          pct: Math.round((warm.length / totalCount) * 100),
          dotClass: 'bg-sky-400',
          barClass: 'bg-sky-400',
          badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        },
        {
          id: 'cold',
          label: 'Cold ดูแลต่อเนื่อง',
          count: cold.length,
          value: cold.reduce((s, d) => s + d.value, 0),
          pct: Math.round((cold.length / totalCount) * 100),
          dotClass: 'bg-slate-300',
          barClass: 'bg-slate-300',
          badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
        },
      ],
    };
  }, [deals]);

  return (
    <section
      aria-label="กราฟวิเคราะห์ผลงานทีมขายแบบภาพรวม"
      className="space-y-4"
    >
      {/* Row 1: Smooth Spline Trend (7 cols) + 4-Skill Donut Ring (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Card 1: Smooth Revenue & Deal Momentum Spline Chart */}
        <div className="flex min-w-0 flex-col justify-between rounded-[22px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                  <TrendingUp className="h-4 w-4" strokeWidth={2} />
                </span>
                <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                  แนวโน้มมูลค่าปิดดีล &amp; โมเมนตัมทีมขาย
                </h2>
                <HelpTip
                  title="กราฟแนวโน้มมูลค่าปิดดีล"
                  what="แสดงภาพรวมการเติบโตของยอดขายและจำนวนดีลที่ปิดได้แบบเส้นโค้งเรียบ (Spline Area) สลับดูรายสัปดาห์หรือรายเดือนได้"
                  when="ใช้เปิดดูตอนเช้าหรือประชุมทีมขายเพื่อเห็นจังหวะขึ้น-ลงของยอดขายทันทีใน 3 วินาที"
                  result="วางเมาส์บนจุดกราฟเพื่อดูยอดขายและจำนวนดีลปิดชนะของแต่ละช่วงเวลา"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-baseline gap-2.5 tabular-nums">
                <span className="text-3xl font-semibold tracking-tight text-slate-950">
                  {formatCompactThb(trendSummary.latestRev)}
                </span>
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {trendSummary.growthPct >= 0 ? '+' : ''}
                  {trendSummary.growthPct}% ช่วงล่าสุด
                </span>
                <span className="text-xs text-slate-500">
                  ปิดชนะสะสม {formatNumber(trendSummary.totalWon)} ดีล
                </span>
                {!hasWonDeals ? (
                  <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                    แนวโน้มตัวอย่าง Sandbox
                  </span>
                ) : null}
              </div>
            </div>

            {/* Clean Segmented Period Pill */}
            <div
              role="group"
              aria-label="เลือกช่วงเวลากราฟ"
              className="inline-flex rounded-xl border border-[#E2E8F0] bg-slate-50 p-0.5"
            >
              <button
                type="button"
                aria-pressed={period === 'weekly'}
                onClick={() => setPeriod('weekly')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                  period === 'weekly'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                รายสัปดาห์
              </button>
              <button
                type="button"
                aria-pressed={period === 'monthly'}
                onClick={() => setPeriod('monthly')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                  period === 'monthly'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                รายเดือน
              </button>
            </div>
          </div>

          {/* Smooth Area Chart */}
          <div className="mt-4 h-[230px] w-full min-w-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="csoRevGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1D4ED8" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#1D4ED8" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="#F1F5F9"
                    strokeDasharray="4 4"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748B', fontSize: 11.5 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    tickFormatter={(v: number) =>
                      v >= 1_000_000
                        ? `${(v / 1_000_000).toFixed(1)}M`
                        : v >= 1_000
                        ? `${Math.round(v / 1_000)}K`
                        : String(v)
                    }
                  />
                  <Tooltip content={<TrendTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="ยอดปิดดีล"
                    stroke="#1D4ED8"
                    strokeWidth={2.75}
                    fill="url(#csoRevGrad)"
                    dot={{
                      r: 4,
                      fill: '#FFFFFF',
                      stroke: '#1D4ED8',
                      strokeWidth: 2.25,
                    }}
                    activeDot={{
                      r: 6,
                      fill: '#1D4ED8',
                      stroke: '#FFFFFF',
                      strokeWidth: 2.5,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-2xl bg-slate-100/70" />
            )}
          </div>
        </div>

        {/* Card 2: Editorial 4-Skill Donut Ring */}
        <div className="flex min-w-0 flex-col justify-between rounded-[22px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <PieChartIcon className="h-4 w-4" strokeWidth={2} />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                    สมดุลทักษะทีมขาย 4 แกน
                  </h2>
                  <HelpTip
                    title="โดนัทสมดุลทักษะทีม 4 แกน (A4)"
                    what="แสดงคะแนนเฉลี่ยทั้งทีมใน 4 ทักษะหลัก (Discovery, Objection, Closing, Rapport) จากบันทึกประชุม A4 จริง"
                    when="ใช้ดูภาพรวมว่าทักษะใดของทีมยังเป็นจุดอ่อนที่ควรหยิบมาโค้ชก่อน"
                    result="ตัวเลขตรงกลางคือคะแนนเฉลี่ยรวมของทีม และจุดที่อ่อนที่สุดจะถูกเน้นสีอำพันไว้ด้านล่าง"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  คำนวณสดจากบันทึกประชุม A4 ({formatNumber(teamSummary.totalA4Records)} คอล)
                </p>
              </div>
            </div>
            <span className="rounded-full border border-[#E2E8F0] bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
              ผ่าน {formatNumber(teamSummary.passCount)}/{formatNumber(coachingProfiles.length)}
            </span>
          </div>

          {/* Donut with Center KPI */}
          <div className="relative mx-auto my-2 h-[185px] w-full max-w-[230px]">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={skillDonutData}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={82}
                    paddingAngle={4}
                    cornerRadius={8}
                    stroke="none"
                  >
                    {skillDonutData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => [`${val}/100`, 'คะแนนเฉลี่ย']}
                    contentStyle={{
                      backgroundColor: '#09090B',
                      borderColor: '#1E293B',
                      borderRadius: '12px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: '#FFFFFF' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="mx-auto h-40 w-40 animate-pulse rounded-full bg-slate-100" />
            )}

            {/* Centered Metric */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-semibold tracking-tight text-slate-950 tabular-nums">
                {formatNumber(teamSummary.avgScore)}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                / 100 เฉลี่ยทีม
              </span>
            </div>
          </div>

          {/* Clean 2x2 Legend Pills */}
          <div className="grid grid-cols-2 gap-2">
            {skillDonutData.map((s) => {
              const isWeakest = s.key === weakestSkillKey;
              return (
                <div
                  key={s.key}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                    isWeakest
                      ? 'border-amber-200 bg-amber-50/60'
                      : 'border-[#E2E8F0] bg-slate-50/70'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate text-[11.5px] font-medium text-slate-700">
                      {s.label}
                    </span>
                  </div>
                  <span
                    className={`ml-1 text-xs font-semibold tabular-nums ${
                      isWeakest ? 'text-amber-800' : 'text-slate-900'
                    }`}
                  >
                    {s.value}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Rep Score Pill Bars (7 cols) + Deal Temperature Pulse (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Card 3: Individual Rep Score Pill Bar Chart with Target 80 Line */}
        <div className="flex min-w-0 flex-col justify-between rounded-[22px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
                <BarChart3 className="h-4 w-4" strokeWidth={2} />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                    คะแนนการคุยจริงรายบุคคล (เทียบเกณฑ์ผ่าน 80)
                  </h2>
                  <HelpTip
                    title="กราฟแท่งคะแนนเซลส์รายคน"
                    what="เปรียบเทียบคะแนนเฉลี่ยจากบันทึกประชุม A4 ของเซลส์แต่ละคนเทียบกับเส้นเกณฑ์ผ่าน 80 คะแนน"
                    when="ใช้จัดลำดับว่าใครพร้อมปิดดีลใหญ่ (สีน้ำเงินเข้ม) และใครควรส่งซ้อม Role-Play (A10) ก่อน"
                    result="วางเมาส์บนแท่งกราฟเพื่อดูจุดอ่อนและจำนวนบันทึกประชุมของแต่ละคน"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  แท่งสีน้ำเงินเข้ม = ผ่านเกณฑ์ 80+ · สีฟ้า/เทา = แนะนำซ้อม Role-Play (A10)
                </p>
              </div>
            </div>
            <Link
              href="/roleplay"
              className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-[#1D4ED8]"
            >
              ซ้อม Role-Play (A10)
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
            </Link>
          </div>

          <div className="mt-4 h-[195px] w-full min-w-0">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={repBarData}
                  margin={{ top: 14, right: 12, left: -18, bottom: 0 }}
                  barCategoryGap="28%"
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#F1F5F9"
                    strokeDasharray="4 4"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#334155', fontSize: 12, fontWeight: 500 }}
                    dy={6}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 80, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F8FAFC', radius: 10 }}
                    content={<RepScoreTooltip />}
                  />
                  <ReferenceLine
                    y={80}
                    stroke="#10B981"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                    label={{
                      value: 'เกณฑ์ 80',
                      position: 'insideTopRight',
                      fill: '#059669',
                      fontSize: 10.5,
                      fontWeight: 600,
                    }}
                  />
                  <Bar
                    dataKey="score"
                    radius={[10, 10, 4, 4]}
                    maxBarSize={44}
                  >
                    {repBarData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.score >= 80
                            ? '#1D4ED8'
                            : entry.score >= 70
                            ? '#38BDF8'
                            : '#CBD5E1'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-2xl bg-slate-100/70" />
            )}
          </div>
        </div>

        {/* Card 4: Minimalist Deal Temperature Pulse */}
        <div className="flex min-w-0 flex-col justify-between rounded-[22px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6 lg:col-span-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                  <Flame className="h-4 w-4" strokeWidth={2} />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                      สัดส่วนคุณภาพดีลในมือ
                    </h2>
                    <HelpTip
                      title="สัดส่วนคุณภาพดีล (Hot / Warm / Cold)"
                      what="สรุปจำนวนและมูลค่าดีลที่ยังเปิดอยู่ทั้งหมด แบ่งตามระดับความพร้อมในการปิดการขาย"
                      when="ใช้ตรวจสมดุลของโอกาสขายว่ามีดีล Hot เพียงพอสำหรับปิดยอดเดือนนี้หรือไม่"
                      result="คลิกเปิดหน้า Auto-CRM เพื่อกรองหรืออัปเดตรายชื่อดีลแต่ละกลุ่มทันที"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    กำลังดูแล {formatNumber(dealPulse.totalActive)} ดีล · มูลค่ารวม{' '}
                    {formatCompactThb(dealPulse.totalVal)}
                  </p>
                </div>
              </div>
              <Link
                href="/crm"
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1D4ED8] hover:underline"
              >
                เปิด CRM
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
              </Link>
            </div>

            {/* Segmented Proportion Pill Bar */}
            <div className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100 p-0.5">
              {dealPulse.segments.map((seg) =>
                seg.pct > 0 ? (
                  <div
                    key={seg.id}
                    style={{ width: `${seg.pct}%` }}
                    className={`h-full first:rounded-l-full last:rounded-r-full transition-all duration-500 ${seg.barClass}`}
                    title={`${seg.label}: ${seg.count} ดีล (${seg.pct}%)`}
                  />
                ) : null
              )}
            </div>

            {/* Clean Stacked Stat Rows */}
            <div className="mt-5 space-y-2.5">
              {dealPulse.totalActive === 0 ? (
                <p className="rounded-xl border border-dashed border-[#E2E8F0] px-4 py-6 text-center text-xs text-slate-500">
                  ยังไม่มีดีลที่กำลังดูแลใน Pipeline
                </p>
              ) : (
                dealPulse.segments.map((seg) => (
                  <div
                    key={seg.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-slate-50/60 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${seg.dotClass}`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {seg.label}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatNumber(seg.count)} ดีล · {seg.pct}%
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${seg.badgeClass}`}
                    >
                      {formatCompactThb(seg.value)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
