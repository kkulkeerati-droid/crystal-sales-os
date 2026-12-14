'use client';

import React, { useMemo, useState } from 'react';
import { BarChart3, Filter } from 'lucide-react';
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
import { sourceAttribution, stageFunnel } from '@/lib/forecast';
import {
  formatCompactThb,
  formatNumber,
  formatPercent,
} from '@/lib/formatters';
import type { Deal } from '@/lib/types';

type IntelligenceTab = 'source' | 'funnel';

export interface PipelineIntelligenceCardProps {
  deals: Deal[];
  mounted: boolean;
}

export function PipelineIntelligenceCard({
  deals,
  mounted,
}: PipelineIntelligenceCardProps) {
  const [activeTab, setActiveTab] = useState<IntelligenceTab>('source');

  const sourceData = useMemo(() => sourceAttribution(deals), [deals]);
  const funnelData = useMemo(() => stageFunnel(deals), [deals]);
  const lostCount = useMemo(
    () => deals.filter((d) => d.stage === 'lost').length,
    [deals]
  );

  const chartHeight = Math.max(190, Math.min(300, sourceData.length * 42 + 24));

  return (
    <section
      aria-label="วิเคราะห์แหล่งที่มาและ Funnel ของดีล"
      className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Pipeline Intelligence
          </h2>
          <HelpTip
            title="วิเคราะห์แหล่งที่มาและ Funnel 5 ขั้น"
            what="สลับดูสัดส่วนแหล่งที่มาของ Lead (เช่น Inbound, Referral, Outbound) และอัตราเปลี่ยนผ่านใน Funnel 5 ขั้น"
            when="ใช้วิเคราะห์ว่าช่องทางใดสร้างดีลคุณภาพและดีลไปติดขัดที่ขั้นตอนไหน"
            result="สลับแท็บ แหล่งที่มา | Funnel เพื่อดูกราฟและตัวเลข % Conversion ได้ทันที"
          />
        </div>

        <div
          role="tablist"
          aria-label="สลับมุมมอง Pipeline Intelligence"
          className="inline-flex rounded-xl border border-[#E2E8F0] bg-slate-50 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'source'}
            onClick={() => setActiveTab('source')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'source'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" strokeWidth={1.75} />
            แหล่งที่มา
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'funnel'}
            onClick={() => setActiveTab('funnel')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'funnel'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Filter className="h-3.5 w-3.5" strokeWidth={1.75} />
            Funnel
          </button>
        </div>
      </div>

      {activeTab === 'source' ? (
        <div className="mt-5">
          {sourceData.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
              ยังไม่มีข้อมูลดีลสำหรับวิเคราะห์แหล่งที่มา
            </p>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
              <div
                className="w-full min-w-0 overflow-hidden md:col-span-7"
                style={{ height: `${chartHeight}px` }}
              >
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={sourceData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke="#F1F5F9"
                      />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                      />
                      <YAxis
                        type="category"
                        dataKey="source"
                        width={96}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#334155', fontSize: 12 }}
                      />
                      <Tooltip
                        cursor={{ fill: '#F8FAFC' }}
                        formatter={(value) => [
                          `${formatNumber(Number(value ?? 0))} ดีล`,
                          'จำนวนดีล',
                        ]}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: '12px',
                          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="จำนวนดีล"
                        fill="#2563EB"
                        radius={[0, 6, 6, 0]}
                        barSize={18}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full animate-pulse rounded-xl bg-slate-50" />
                )}
              </div>

              <div className="min-w-0 divide-y divide-slate-100 rounded-xl border border-[#E2E8F0] bg-slate-50/50 px-4 py-1 md:col-span-5">
                {sourceData.map((item) => (
                  <div
                    key={item.source}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {item.source}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {formatNumber(item.count)} ดีล ({formatPercent(item.pct, 1)})
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-semibold text-slate-900">
                        {formatCompactThb(item.value)}
                      </p>
                      {item.wonCount > 0 ? (
                        <p className="text-[11px] font-medium text-emerald-600">
                          Won {formatNumber(item.wonCount)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {funnelData.map((row, idx) => (
            <div
              key={row.stage}
              className="rounded-xl border border-[#E2E8F0] bg-slate-50/40 px-3.5 py-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-50 text-[11px] font-semibold text-blue-700 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {row.label}
                  </span>
                  <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80 tabular-nums">
                    อยู่ขั้นนี้ {formatNumber(row.count)} · ผ่านถึงขั้นนี้{' '}
                    {formatNumber(row.reachedCount)}
                  </span>
                </div>

                <div className="flex items-center gap-3 tabular-nums">
                  <span className="font-semibold text-slate-900">
                    {formatCompactThb(row.value)}
                  </span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                    {formatPercent(row.conversionPct, 1)} จากทั้งหมด
                  </span>
                  {idx > 0 ? (
                    <span className="hidden text-[11px] text-slate-500 sm:inline">
                      ({formatPercent(row.stepConversionPct, 1)} จากขั้นก่อน)
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${Math.max(row.conversionPct, row.reachedCount > 0 ? 4 : 0)}%` }}
                />
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 tabular-nums">
            <span>
              คำนวณจากดีลทั้งหมด {formatNumber(deals.length)} รายการ (5 ขั้นหลัก)
            </span>
            {lostCount > 0 ? (
              <span>หลุดดีล (Lost): {formatNumber(lostCount)} รายการ</span>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
