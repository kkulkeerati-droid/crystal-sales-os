'use client';

import React, { useMemo } from 'react';
import { Trophy } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import {
  formatCompactThb,
  formatNumber,
  formatPercent,
} from '@/lib/formatters';
import { useSalesOS } from '@/lib/store';
import type { Deal } from '@/lib/types';

interface RepRow {
  owner: string;
  total: number;
  won: number;
  active: number;
  closedRevenue: number;
  winRate: number;
}

export function buildLeaderboard(deals: Deal[]): RepRow[] {
  const map = new Map<string, RepRow>();
  for (const d of deals) {
    const owner = d.owner?.trim() || '-';
    const row =
      map.get(owner) ??
      { owner, total: 0, won: 0, active: 0, closedRevenue: 0, winRate: 0 };
    row.total += 1;
    if (d.stage === 'won') {
      row.won += 1;
      row.closedRevenue += Number.isFinite(d.value) ? d.value : 0;
    } else if (d.stage !== 'lost') {
      row.active += 1;
    }
    map.set(owner, row);
  }
  const rows = [...map.values()];
  for (const r of rows) r.winRate = r.total > 0 ? (r.won / r.total) * 100 : 0;
  return rows.sort(
    (a, b) => b.closedRevenue - a.closedRevenue || b.winRate - a.winRate
  );
}

export function TeamPerformancePanel() {
  const { deals, t } = useSalesOS();
  const rows = useMemo(() => buildLeaderboard(deals), [deals]);
  const totals = useMemo(() => {
    const total = deals.length;
    const won = deals.filter((d) => d.stage === 'won').length;
    const active = deals.filter(
      (d) => d.stage !== 'won' && d.stage !== 'lost'
    ).length;
    const revenue = deals
      .filter((d) => d.stage === 'won')
      .reduce((sum, d) => sum + (Number.isFinite(d.value) ? d.value : 0), 0);
    return { total, won, active, revenue, winRate: total ? (won / total) * 100 : 0 };
  }, [deals]);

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
  ];

  return (
    <section
      aria-label={t('a1.teamTitle')}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t('a1.teamTitle')}</h2>
            <p className="text-xs text-slate-500">{t('a1.teamSub')}</p>
          </div>
        </div>
        <AgentBadge agent="A1" variant="inline" />
      </div>

      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 p-4 sm:grid-cols-3 sm:p-5">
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
                <th className="px-3 py-3 text-right">{t('kpi.won')}</th>
                <th className="px-5 py-3 text-right sm:px-6">{t('kpi.active')}</th>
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
                  <td className="px-3 py-3 text-right text-slate-600 tabular-nums">{formatNumber(r.won)}</td>
                  <td className="px-5 py-3 text-right text-slate-600 tabular-nums sm:px-6">
                    {formatNumber(r.active)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
