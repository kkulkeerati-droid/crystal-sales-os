'use client';

import React, { useMemo } from 'react';
import {
  Headphones,
  History,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { formatBangkokDate } from '@/lib/agents/winloss';
import {
  formatDuration,
  formatNumber,
} from '@/lib/formatters';
import type { RoleplayRecord, TeamRep } from '@/lib/types';

export interface RoleplayProgressSectionProps {
  roleplayHistory: RoleplayRecord[];
  industryId: string;
  industryLabel: string;
  reps: TeamRep[];
  onStartRoleplay: () => void;
}

interface UserProgressRow {
  userId: string;
  displayName: string;
  roleLabel: string;
  initials: string;
  sessions: number;
  avgScore: number;
  latestScore: number;
  latestAt: string;
  delta: number | null;
}

function resolveUserMeta(
  userId: string,
  reps: TeamRep[]
): { displayName: string; roleLabel: string; initials: string } {
  const matched = reps.find((r) => r.id === userId);
  if (matched) {
    return {
      displayName: matched.name,
      roleLabel: matched.role,
      initials: matched.avatarInitials,
    };
  }
  if (userId === 'rep-me') {
    return {
      displayName: 'คุณ (ผู้ใช้งานปัจจุบัน)',
      roleLabel: 'Self Practice',
      initials: 'คุณ',
    };
  }
  const clean = userId.replace(/^rep-/, '').trim() || 'ผู้ขาย';
  return {
    displayName: clean,
    roleLabel: 'Sales Rep',
    initials: clean.slice(0, 2).toUpperCase(),
  };
}

function TrendBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
        <Minus className="h-3 w-3" strokeWidth={2} />
        รอบแรก
      </span>
    );
  }
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
        <TrendingUp className="h-3 w-3" strokeWidth={2} />
        +{formatNumber(delta)}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums">
        <TrendingDown className="h-3 w-3" strokeWidth={2} />
        {formatNumber(delta)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
      <Minus className="h-3 w-3" strokeWidth={2} />
      0
    </span>
  );
}

export function RoleplayProgressSection({
  roleplayHistory,
  industryId,
  industryLabel,
  reps,
  onStartRoleplay,
}: RoleplayProgressSectionProps) {
  const filteredRecords = useMemo(
    () =>
      roleplayHistory
        .filter((rec) => rec.industryId === industryId)
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    [roleplayHistory, industryId]
  );

  const userRows = useMemo<UserProgressRow[]>(() => {
    const grouped = new Map<string, RoleplayRecord[]>();
    for (const rec of filteredRecords) {
      const list = grouped.get(rec.userId) ?? [];
      list.push(rec);
      grouped.set(rec.userId, list);
    }

    const rows: UserProgressRow[] = [];
    grouped.forEach((records, userId) => {
      const chrono = [...records].sort(
        (a, b) => Date.parse(a.at) - Date.parse(b.at)
      );
      const sessions = chrono.length;
      const avgScore = Math.round(
        chrono.reduce((sum, r) => sum + r.score, 0) / sessions
      );
      const latest = chrono[chrono.length - 1];

      let delta: number | null = null;
      if (sessions >= 2) {
        const earlier = chrono.slice(0, -1);
        const earlierAvg =
          earlier.reduce((sum, r) => sum + r.score, 0) / earlier.length;
        delta = Math.round(latest.score - earlierAvg);
      }

      const meta = resolveUserMeta(userId, reps);
      rows.push({
        userId,
        displayName: meta.displayName,
        roleLabel: meta.roleLabel,
        initials: meta.initials,
        sessions,
        avgScore,
        latestScore: latest.score,
        latestAt: latest.at,
        delta,
      });
    });

    return rows.sort(
      (a, b) => b.avgScore - a.avgScore || b.sessions - a.sessions
    );
  }, [filteredRecords, reps]);

  const recentRuns = useMemo(
    () => filteredRecords.slice(0, 6),
    [filteredRecords]
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <History
              className="h-4 w-4 shrink-0 text-blue-600"
              strokeWidth={1.75}
            />
            <h2 className="text-sm font-semibold text-slate-900">
              Role-Play Progress & History ({industryLabel})
            </h2>
            <AgentBadge agent="A10" variant="inline" />
            <HelpTip
              title="ความก้าวหน้าและประวัติ Role-Play (A10)"
              what="สรุปคะแนนเฉลี่ย จำนวนเซสชัน และแนวโน้มเทียบช่วงก่อนหน้าของแต่ละผู้ขายในอุตสาหกรรมที่เลือก"
              when="ใช้ติดตามว่าทีมพัฒนาขึ้นหลังซ้อมแก้มือหรือไม่ โดยข้อมูลทั้งหมดเก็บในเครื่องนี้ (เบราว์เซอร์นี้) เท่านั้น ไม่ซิงก์ข้ามอุปกรณ์"
              result="หากต้องการย้ายข้อมูลไปเครื่องอื่น สามารถส่งออกไฟล์สำรอง .json ได้จากเมนูตั้งค่า"
            />
          </div>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            กรองตามอุตสาหกรรมปัจจุบัน · ทั้งหมด {formatNumber(filteredRecords.length)}{' '}
            เซสชัน (เวลาประเทศไทย Asia/Bangkok · เก็บเฉพาะในเครื่องนี้)
          </p>
        </div>

        <button
          type="button"
          onClick={onStartRoleplay}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70"
        >
          <Headphones className="h-3.5 w-3.5" strokeWidth={1.75} />
          เข้าห้องซ้อม Role-Play
        </button>
      </div>

      {userRows.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            ยังไม่มีประวัติการซ้อม Role-Play ในอุตสาหกรรม {industryLabel}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            ซ้อมและกดบันทึกเซสชันในหน้า Role-Play Studio เพื่อดูคะแนนเฉลี่ยและแนวโน้มพัฒนาการที่นี่
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                  <th className="px-6 py-3">ผู้ขาย / ผู้ใช้งาน</th>
                  <th className="px-4 py-3 text-right">คะแนนเฉลี่ย</th>
                  <th className="px-4 py-3 text-right">คะแนนล่าสุด</th>
                  <th className="px-4 py-3 text-right">จำนวนเซสชัน</th>
                  <th className="px-4 py-3">แนวโน้มเทียบช่วงก่อน</th>
                  <th className="px-6 py-3 text-right">ซ้อมล่าสุด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {userRows.map((row) => (
                  <tr
                    key={row.userId}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                          {row.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {row.displayName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {row.roleLabel}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      <span
                        className={`text-xs font-semibold ${
                          row.avgScore >= 80
                            ? 'text-emerald-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {formatNumber(row.avgScore)} / 100
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs font-medium text-slate-700 tabular-nums">
                      {formatNumber(row.latestScore)} / 100
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs text-slate-600 tabular-nums">
                      {formatNumber(row.sessions)} รอบ
                    </td>
                    <td className="px-4 py-3.5">
                      <TrendBadge delta={row.delta} />
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs text-slate-500 tabular-nums">
                      {formatBangkokDate(row.latestAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (<md, zero overflow at 390px) */}
          <div className="divide-y divide-slate-100 md:hidden">
            {userRows.map((row) => (
              <div key={row.userId} className="space-y-2.5 px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                      {row.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {row.displayName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.roleLabel} · {formatNumber(row.sessions)} รอบ
                      </p>
                    </div>
                  </div>
                  <TrendBadge delta={row.delta} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs tabular-nums">
                  <span>
                    เฉลี่ย{' '}
                    <strong className="text-slate-900">
                      {formatNumber(row.avgScore)}/100
                    </strong>
                  </span>
                  <span>
                    ล่าสุด{' '}
                    <strong className="text-slate-900">
                      {formatNumber(row.latestScore)}/100
                    </strong>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {formatBangkokDate(row.latestAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Compact Recent Session Log */}
          <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3.5 sm:px-6">
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              บันทึกรอบซ้อมล่าสุด ({formatNumber(recentRuns.length)} รายการ)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {recentRuns.map((rec) => {
                const meta = resolveUserMeta(rec.userId, reps);
                return (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">
                        {meta.displayName}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatBangkokDate(rec.at)}
                        {rec.durationSec
                          ? ` · ${formatDuration(rec.durationSec)}`
                          : ''}
                        {rec.objectionsHandled !== undefined
                          ? ` · ตอบโต้แย้ง ${formatNumber(rec.objectionsHandled)}`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        rec.score >= 80
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {formatNumber(rec.score)}/100
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
