'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { GraduationCap, Sparkles, Wand2 } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { matchProductsAndCaseStudies } from '@/lib/agents/matcher';
import { formatNumber, formatThaiDate } from '@/lib/formatters';
import { useSalesOS } from '@/lib/store';
import { computeKnowledgeLevel, findIntel, loadIntelMap } from '@/lib/v3/intel';

interface Props {
  /** Deal to match. If omitted the highest-value active deal is used (zero input). */
  dealId?: string;
}

export function KnowledgeLevelBadge() {
  const { meetingRecords, deals, t } = useSalesOS();
  const kl = useMemo(() => computeKnowledgeLevel(meetingRecords, deals), [meetingRecords, deals]);
  return (
    <span
      title={t('a3.learned')}
      className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 tabular-nums"
    >
      <GraduationCap className="h-3.5 w-3.5" strokeWidth={1.75} />
      {t('a3.level')}: Lv {kl.level}
      <span className="text-blue-500">
        ({formatNumber(kl.recordCount)} {t('a3.learned')})
      </span>
    </span>
  );
}

export function AutoMatchPanel({ dealId }: Props) {
  const { deals, persona, activePreset, knowledge, meetingRecords, locale, t } = useSalesOS();

  const deal = useMemo(() => {
    const explicit = dealId ? deals.find((d) => d.id === dealId) : undefined;
    if (explicit) return explicit;
    return [...deals]
      .filter((d) => d.stage !== 'won' && d.stage !== 'lost')
      .sort((a, b) => b.value - a.value)[0];
  }, [deals, dealId]);

  const [intelMap, setIntelMap] = useState(() => ({}) as ReturnType<typeof loadIntelMap>);
  useEffect(() => {
    setIntelMap(loadIntelMap());
  }, [deal?.company]);
  const intel = useMemo(
    () => (deal ? findIntel(intelMap, deal.company) : undefined),
    [deal, intelMap]
  );
  const kl = useMemo(() => computeKnowledgeLevel(meetingRecords, deals), [meetingRecords, deals]);

  const signals = useMemo(() => {
    const list: string[] = [];
    if (deal) list.push(...deal.painPoints);
    list.push(...kl.topPains);
    if (intel) list.push(...intel.insights);
    const uniq = [...new Set(list.map((x) => x.trim()).filter(Boolean))].slice(0, 8);
    return uniq.length > 0 ? uniq : [activePreset.coldEmail.hookPainFallback];
  }, [deal, intel, kl.topPains, activePreset.coldEmail.hookPainFallback]);

  const result = useMemo(
    () =>
      matchProductsAndCaseStudies({
        painPoints: signals,
        deal: deal ?? null,
        notes: intel ? `${intel.products.join(' ')} ${intel.sellingPoints.join(' ')}` : '',
        persona,
        preset: activePreset,
        knowledge,
      }),
    [signals, deal, intel, persona, activePreset, knowledge]
  );

  const top = result.products.slice(0, 3);
  const stageWord = (s: string) => (s === 'first' ? 'First' : 'Proposal');

  return (
    <section
      aria-label={t('a3.title')}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AgentBadge agent="A3" />
          <h2 className="text-sm font-semibold text-slate-900">{t('a3.title')}</h2>
        </div>
        <KnowledgeLevelBadge />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <Wand2 className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
        <span>
          {deal ? deal.company : '-'}
          {' · '}
          A2 {intel ? 'Intel' : '(no intel yet)'} + Knowledge Base ({formatNumber(knowledge.productFiles.length)} files, {formatNumber(knowledge.caseStudies.length)} cases)
        </span>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <Sparkles className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
          {result.recommendedTierName}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{result.recommendedTierReason}</p>
      </div>

      <ul className="space-y-2">
        {top.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">{p.name}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{p.reason}</p>
            </div>
            <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 tabular-nums">
              {formatNumber(p.score)}
            </span>
          </li>
        ))}
      </ul>

      <div className="space-y-1.5 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold">{t('a3.level')}</span>
          <span className="tabular-nums">
            Lv {kl.level}
            {kl.recordsToNext > 0 ? ` · +${kl.recordsToNext} A4 records to Lv ${kl.level + 1}` : ' · MAX'}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-blue-600" style={{ width: `${kl.progressPct}%` }} />
        </div>
        {kl.changelog.length > 0 ? (
          <ul className="space-y-0.5 pt-1 text-[11px] text-slate-500">
            {kl.changelog.map((c) => (
              <li key={c.recordId} className="truncate">
                {locale === 'th' ? 'เรียนรู้จากประชุม' : 'Learned from meeting'} {c.company} ({stageWord(c.stage)}){' · '}
                <span className="tabular-nums">{formatThaiDate(c.at, { short: true })}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
