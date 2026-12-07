'use client';

import React, { useMemo } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { formatNumber, formatThaiDate } from '@/lib/formatters';
import type { RoleplayRecord } from '@/lib/types';

export interface RoleplaySummaryStripProps {
  records: RoleplayRecord[];
  industryLabel: string;
  currentScore: number;
  hasActiveTurns: boolean;
}

export function RoleplaySummaryStrip({
  records,
  industryLabel,
  currentScore,
  hasActiveTurns,
}: RoleplaySummaryStripProps) {
  // Oldest -> newest, up to 15 sessions
  const chronological = useMemo(() => {
    const sorted = [...records].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    return sorted.slice(-15);
  }, [records]);

  const latestRecord = chronological[chronological.length - 1] ?? null;
  const previousRecord =
    chronological.length >= 2 ? chronological[chronological.length - 2] : null;

  const displayScore = latestRecord
    ? latestRecord.score
    : hasActiveTurns
    ? currentScore
    : null;

  const delta =
    latestRecord && previousRecord
      ? latestRecord.score - previousRecord.score
      : null;

  const avgScore = useMemo(() => {
    if (chronological.length === 0) return null;
    const sum = chronological.reduce((acc, r) => acc + r.score, 0);
    return Math.round(sum / chronological.length);
  }, [chronological]);

  // Build compact SVG sparkline coordinates (viewBox 220 x 44)
  const spark = useMemo(() => {
    if (chronological.length === 0) return null;
    const width = 220;
    const height = 44;
    const padX = 8;
    const padY = 6;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const points = chronological.map((rec, idx) => {
      const x =
        chronological.length === 1
          ? width / 2
          : padX + (idx / (chronological.length - 1)) * innerW;
      const clamped = Math.max(0, Math.min(100, rec.score));
      const y = padY + ((100 - clamped) / 100) * innerH;
      return { x, y, score: rec.score, at: rec.at, id: rec.id };
    });

    const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const passLineY = padY + ((100 - 80) / 100) * innerH;

    return { width, height, points, polyline, passLineY };
  }, [chronological]);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-xs font-semibold text-slate-900">
              สรุปพัฒนาการ Role-Play · {industryLabel}
            </h2>
            <HelpTip
              title="แถบสรุปและกราฟแนวโน้ม Role-Play"
              what="แสดงคะแนนล่าสุด ค่าเฉลี่ย และกราฟเส้นย้อนหลังสูงสุด 15 เซสชันในอุตสาหกรรมที่เลือก"
              when="ใช้ติดตามความก้าวหน้าทุกครั้งที่จบการซ้อมและบันทึกเซสชัน"
              result="ข้อมูลเก็บไว้ในเบราว์เซอร์เครื่องนี้เท่านั้นและอัปเดตทันทีเมื่อบันทึกเซสชันใหม่"
            />
          </div>

          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] text-slate-500">คะแนนล่าสุด</span>
              <span className="text-xl font-semibold text-slate-900 tabular-nums">
                {displayScore !== null ? formatNumber(displayScore) : '-'}
              </span>
              <span className="text-xs text-slate-400">/ 100</span>
            </div>

            {delta !== null ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  delta > 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : delta < 0
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {delta > 0 ? (
                  <TrendingUp className="h-3 w-3" strokeWidth={2} />
                ) : delta < 0 ? (
                  <TrendingDown className="h-3 w-3" strokeWidth={2} />
                ) : (
                  <Minus className="h-3 w-3" strokeWidth={2} />
                )}
                {delta > 0 ? `+${delta}` : delta} เทียบรอบก่อน
              </span>
            ) : null}

            <span className="text-xs text-slate-500 tabular-nums">
              สะสม {formatNumber(chronological.length)} เซสชัน
              {avgScore !== null ? ` · เฉลี่ย ${formatNumber(avgScore)}` : ''}
            </span>

            {latestRecord ? (
              <span className="text-[11px] text-slate-400 tabular-nums">
                ล่าสุด {formatThaiDate(latestRecord.at)}
              </span>
            ) : null}
          </div>
        </div>

        {/* Compact Sparkline (up to 15 sessions) */}
        <div className="flex shrink-0 items-center gap-2.5">
          {spark ? (
            <div className="w-full sm:w-[220px]">
              <svg
                viewBox={`0 0 ${spark.width} ${spark.height}`}
                className="h-11 w-full overflow-visible"
                role="img"
                aria-label={`แนวโน้มคะแนน Role-Play ${chronological.length} เซสชัน`}
              >
                <line
                  x1={8}
                  x2={spark.width - 8}
                  y1={spark.passLineY}
                  y2={spark.passLineY}
                  stroke="#CBD5E1"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                {spark.points.length > 1 ? (
                  <polyline
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={spark.polyline}
                  />
                ) : null}
                {spark.points.map((pt, idx) => {
                  const isLast = idx === spark.points.length - 1;
                  return (
                    <circle
                      key={pt.id}
                      cx={pt.x}
                      cy={pt.y}
                      r={isLast ? 3.5 : 2.2}
                      fill={pt.score >= 80 ? '#10B981' : '#2563EB'}
                    >
                      <title>{`${pt.score}/100 (${formatThaiDate(pt.at)})`}</title>
                    </circle>
                  );
                })}
              </svg>
              <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                <span>เก่าสุด</span>
                <span>เส้นประ = เกณฑ์ 80</span>
                <span>ล่าสุด</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 px-3 py-2 text-[11px] text-slate-400">
              บันทึกเซสชันแรกเพื่อดูกราฟแนวโน้ม
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
