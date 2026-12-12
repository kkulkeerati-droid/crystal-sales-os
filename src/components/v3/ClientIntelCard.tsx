'use client';

import React from 'react';
import { Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { useSalesOS } from '@/lib/store';
import type { ClientIntel } from '@/lib/v3/intel';

interface Props {
  intel: ClientIntel | null;
  loading: boolean;
  error: string | null;
  onGenerate: () => void;
}

function Block({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{title}</p>
      <ul className="space-y-1 text-xs text-slate-700">
        {items.map((x, i) => (
          <li key={i} className="flex items-start gap-1.5">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
            <span className="break-words">{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ClientIntelCard({ intel, loading, error, onGenerate }: Props) {
  const { t } = useSalesOS();
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AgentBadge agent="A2" />
          <h2 className="text-sm font-semibold text-slate-900">Client Intel</h2>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
          ) : intel ? (
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
          ) : (
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
          )}
          {intel ? t('a2.regenerate') : t('a2.generate')}
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}

      {intel ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              {intel.sourceLabel}
            </span>
            <span className="truncate text-[11px] text-slate-400">{intel.fanpageUrl}</span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Block title={t('a2.products')} items={intel.products} />
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{t('a2.price')}</p>
              <p className="text-sm font-semibold text-slate-900 tabular-nums">{intel.priceRange}</p>
            </div>
            <Block title={t('a2.selling')} items={intel.sellingPoints} />
            <Block title={t('a2.insights')} items={intel.insights} />
          </div>
        </>
      ) : (
        <p className="text-xs leading-relaxed text-slate-500">
          {loading ? '...' : t('a2.generate') + ': ' + t('a2.fanpage')}
        </p>
      )}
    </section>
  );
}
