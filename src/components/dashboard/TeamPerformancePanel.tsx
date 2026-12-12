'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, BellRing, Trophy } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import {
  formatCompactThb,
  formatNumber,
  formatPercent,
  localTodayIsoDate,
} from '@/lib/formatters';
import { useSalesOS } from '@/lib/store';
import type { Deal } from '@/lib/types';
import { buildFollowUpAlerts, countUrgentAlerts } from '@/lib/v3/followUp';
import {
  buildCoachingFixes,
  buildRepPerformance,
  buildTeamTotals,
  sortReps,
  type RepSortKey,
} from '@/lib/v4/teamPerformance';

/** Kept for backwards compatibility with earlier imports. */
export function buildLeaderboard(deals: Deal[]) {
  return sortReps(buildRepPerformance(deals, []), 'closedRevenue');
}

const SORT_KEYS: RepSortKey[] = ['closedRevenue', 'winRate', 'callScore'];

export function TeamPerformancePanel() {
  const { deals, meetingRecords, t } = useSalesOS();
  const [sortKey, setSortKey] = useState<RepSortKey>('closedRevenue');

  const rows = useMemo(
    () => sortReps(buildRepPerformance(deals, meetingRecords), sortKey),
    [deals, meetingRecords, sortKey]
  );
  const totals = useMemo(
    () => buildTeamTotals(deals, meetingRecords),
    [deals, meetingRecords]
  );
  const alerts = useMemo(
    () => buildFollowUpAlerts(deals, localTodayIsoDate(0)),
    [deals]
  );
  const urgent = countUrgentAlerts(alerts);
  const fixes = useMemo(
    () => buildCoachingFixes(deals, meetingRecords, alerts),
    [deals, meetingRecords, alerts]
  );

  const cards: Array<{ label: string; value: string; sub: string }> = [
    {
      label: t('kpi.closedRevenue'),
      value: formatCompactThb(totals.revenue),
      sub: `${formatNumber(totals.won)} ${t('kpi.won')}`,
    },
    {
      label: t('kpi.winRate'),
      value: formatPercent(totals.winRate, 1),
      sub: `${formatNumber(totals.won)} / ${formatNumber(totals.total)} ${t('kpi.deals')}`,
    },
    {
      label: t('kpi.activeDeals'),
      value: formatNumber(totals.active),
      sub: `${formatNumber(rows.length)} ${t('kpi.rep')}`,
    },
    {
      label: t('kpi.meetings'),
      value: formatNumber(totals.meetings),
      sub: t('kpi.meetingsSub'),
    },
  ];

  const sortLabel: Record<RepSortKey, string> = {
    closedRevenue: t('kpi.closedRevenue'),
    winRate: t('kpi.winRate'),
    callScore: t('kpi.callScore'),
  };

  const fixText = (f: (typeof fixes)[number]): string => {
    const company = f.company ?? '-';
    if (f.skill === 'followup') {
      return f.metric > 0
        ? t('a1.fixFollow', { n: formatNumber(f.metric), company })
        : t('a1.fixFollowNone');
    }
    return t('a1.fixSkill', {
      skill: t(`skill.${f.skill}`),
      n: Math.round(f.metric),
      company,
    });
  };

  return (
    <section
      aria-label={t('a1.cmdTitle')}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t('a1.cmdTitle')}</h2>
            <p className="text-xs text-slate-500">{t('a1.cmdSub')}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/crm"
            className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-700 tabular-nums transition-colors hover:bg-slate-100"
          >
            <BellRing
              className={`h-3.5 w-3.5 ${urgent > 0 ? 'text-blue-600' : 'text-slate-400'}`}
              strokeWidth={1.75}
            />
            {t('a1.urgent')}: {formatNumber(urgent)}
          </Link>
          <AgentBadge agent="A1" variant="inline" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-b border-slate-100 p-4 sm:p-5 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
            <p className="text-xs font-medium text-slate-500">{c.label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {c.value}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 sm:px-6">
        <h3 className="text-xs font-semibold text-slate-900">{t('kpi.teamLeaderboard')}</h3>
        <div role="group" aria-label={t('kpi.sortBy')} className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-[11px] text-slate-400">{t('kpi.sortBy')}</span>
          {SORT_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={sortKey === k}
              onClick={() => setSortKey(k)}
              className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                sortKey === k
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {sortLabel[k]}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-6 py-8 text-center text-xs text-slate-500">{t('a1.noDeals')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{t('kpi.teamLeaderboard')}</caption>
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                <th className="px-5 py-3 sm:px-6">{t('kpi.rank')}</th>
                <th className="px-3 py-3">{t('kpi.rep')}</th>
                <th className="px-3 py-3 text-right">{t('kpi.closedRevenue')}</th>
                <th className="px-3 py-3 text-right">{t('kpi.winRate')}</th>
                <th className="px-3 py-3 text-right">{t('kpi.callScore')}</th>
                <th className="px-3 py-3 text-right">{t('kpi.active')}</th>
                <th className="px-5 py-3 text-right sm:px-6">{t('kpi.coach')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {rows.map((r, i) => (
                <tr key={r.owner} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-mono text-slate-500 tabular-nums sm:px-6">{i + 1}</td>
                  <td className="px-3 py-3 font-semibold text-slate-900">{r.owner}</td>
                  <td className="px-3 py-3 text-right font-semibold text-slate-900 tabular-nums">
                    {formatCompactThb(r.closedRevenue)}
                  </td>
                  <td className="px-3 py-3 text-right text-slate-700 tabular-nums">
                    {formatPercent(r.winRate, 1)}
                  </td>
                  <td className="px-3 py-3 text-right text-slate-700 tabular-nums">
                    {r.callScore === null ? t('kpi.noScore') : formatNumber(Math.round(r.callScore))}
                  </td>
                  <td className="px-3 py-3 text-right text-slate-600 tabular-nums">
                    {formatNumber(r.active)}
                  </td>
                  <td className="px-5 py-3 text-right sm:px-6">
                    <Link
                      href={r.repId ? `/team?tab=coaching&rep=${encodeURIComponent(r.repId)}` : '/team?tab=coaching'}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800"
                    >
                      {t('kpi.coachAction')}
                      <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="border-t border-slate-100 p-4 sm:p-5">
        <h3 className="text-xs font-semibold text-slate-900">{t('a1.fixTitle')}</h3>
        <p className="mb-3 text-[11px] text-slate-500">{t('a1.fixSub')}</p>
        {fixes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
            {t('a1.fixEmpty')}
          </p>
        ) : (
          <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {fixes.map((f, i) => (
              <li key={f.id} className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-4">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                    {f.skill === 'followup' ? ' / A6' : ' / A4'}
                  </span>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{fixText(f)}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-3">
                  {f.skill === 'followup' ? (
                    <Link href="/crm" className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800">
                      {t('a1.fixOpenCrm')}
                      <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
                    </Link>
                  ) : null}
                  {f.recordId ? (
                    <Link href="/record" className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800">
                      {t('a1.fixOpenRecord')}
                      <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
                    </Link>
                  ) : null}
                  {f.skill !== 'followup' ? (
                    <Link
                      href={f.repId ? `/team?tab=coaching&rep=${encodeURIComponent(f.repId)}` : '/team?tab=coaching'}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800"
                    >
                      {t('a1.fixOpenCoach')}
                      <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
