'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  Check,
  Download,
  Flame,
  TrendingUp,
  Wallet,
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
import { HelpTip } from '@/components/HelpTip';
import { MONTHLY_STATS, WEEKLY_STATS } from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type { LeadTemp } from '@/lib/types';
import {
  STAGE_LABELS,
  TEMP_META,
  downloadTextFile,
  formatCompactThb,
  formatThb,
} from '@/lib/formatters';

export default function DashboardPage() {
  const { deals, exportMktAudienceCsv, setOpenDrawer } = useSalesOS();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [selectedTemp, setSelectedTemp] = useState<LeadTemp | 'all'>('all');
  const [exportedLabel, setExportedLabel] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const chartData = period === 'weekly' ? WEEKLY_STATS : MONTHLY_STATS;

  const metrics = useMemo(() => {
    const activeDeals = deals.filter((d) => d.stage !== 'lost');
    const totalPipeline = activeDeals.reduce((sum, d) => sum + d.value, 0);
    const hotDeals = activeDeals.filter((d) => d.temp === 'hot');
    const warmDeals = activeDeals.filter((d) => d.temp === 'warm');
    const coldDeals = activeDeals.filter((d) => d.temp === 'cold');
    const overdueCount = activeDeals.filter((d) => d.isOverdue).length;

    const totalLeads = chartData.reduce((s, item) => s + item.leads, 0);
    const totalWon = chartData.reduce((s, item) => s + item.won, 0);
    const winRate = totalLeads > 0 ? (totalWon / totalLeads) * 100 : 0;

    return {
      activeCount: activeDeals.length,
      totalPipeline,
      hotDeals,
      warmDeals,
      coldDeals,
      hotValue: hotDeals.reduce((s, d) => s + d.value, 0),
      warmValue: warmDeals.reduce((s, d) => s + d.value, 0),
      coldValue: coldDeals.reduce((s, d) => s + d.value, 0),
      overdueCount,
      winRate,
      totalWon,
    };
  }, [deals, chartData]);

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

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards */}
      <section
        aria-label="ตัวชี้วัดหลัก"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                มูลค่า Pipeline รวม
              </span>
              <HelpTip
                title="มูลค่า Pipeline รวม"
                what="ยอดรวมมูลค่าดีลทั้งหมดที่กำลังดำเนินการอยู่"
                when="ใช้ประเมินเป้ายอดขายรวมของทีมในเดือนนี้"
                result="อัปเดตอัตโนมัติทันทีเมื่อมีการเพิ่มหรือแก้ไขดีลใน CRM"
              />
            </div>
            <Wallet className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCompactThb(metrics.totalPipeline)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.activeCount} ดีลกำลังติดตาม
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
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
            {metrics.hotDeals.length} ดีลความสำคัญสูง
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">
                อัตราปิดการขาย
              </span>
              <HelpTip
                title="อัตราปิดการขาย (Win Rate)"
                what="สัดส่วนดีลที่ปิดการขายสำเร็จเทียบกับจำนวน Lead ทั้งหมด"
                when="ใช้ติดตามคุณภาพการคัดกรอง Lead และการปิดการขาย"
                result="เปลี่ยนค่าตามช่วงเวลา รายสัปดาห์ / รายเดือน ที่เลือกบนกราฟ"
              />
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.winRate.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            ปิดแล้ว {metrics.totalWon} ดีล ({period === 'weekly' ? '4 สัปดาห์' : '4 เดือน'})
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOpenDrawer('notices')}
          className="group rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-blue-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              นัดติดตามเร่งด่วน
            </span>
            <BellRing
              className={`h-4 w-4 ${
                metrics.overdueCount > 0 ? 'text-rose-500' : 'text-slate-400'
              }`}
              strokeWidth={1.75}
            />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.overdueCount} รายการ
          </p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-600 group-hover:underline">
            เปิดศูนย์แจ้งเตือน
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </p>
        </button>
      </section>

      {/* Main Analytics Grid: BarChart (8 cols) + Funnel & MKT Export (4 cols) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recharts BarChart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Pipeline Velocity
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

          <div className="h-[280px] w-full min-w-0">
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
                  />
                  <Bar
                    dataKey="won"
                    name="Won"
                    fill="#10B981"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="followUp"
                    name="Follow-Up"
                    fill="#38BDF8"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="lost"
                    name="Lost"
                    fill="#CBD5E1"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-50" />
            )}
          </div>
        </div>

        {/* Funnel Breakdown + Sale <-> MKT Export */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Funnel Breakdown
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
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <span>Sale</span>
                <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                <span>MKT Audience Sync</span>
              </span>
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

      {/* Priority Follow-Up Snapshot */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Priority Deals
            </h2>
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
            จัดการทั้งหมดใน Pipeline CRM
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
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
                        {deal.nextFollowUpDate}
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
    </div>
  );
}
