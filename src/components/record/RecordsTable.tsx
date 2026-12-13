'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { useDialogFocus } from '@/components/shell/useDialogFocus';
import { formatThaiDate, STAGE_LABELS } from '@/lib/formatters';
import { TEAM_REPS } from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type { MeetingRecord, MeetingStage } from '@/lib/types';

type StageFilter = 'all' | MeetingStage;

const STAGE_TEXT: Record<MeetingStage, string> = { first: 'First', proposal: 'Proposal' };

export function RecordsTable() {
  const { meetingRecords, deals, t } = useSalesOS();
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [missingDeepLinkMsg, setMissingDeepLinkMsg] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  // Auto-open & scroll when linked via /record?recordId=... from /insights or /team
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const recId = params.get('recordId');
    if (!recId) return;
    const found = meetingRecords.find((r) => r.id === recId);
    if (found) {
      setSelectedId(found.id);
      setMissingDeepLinkMsg(null);
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (meetingRecords.length > 0) {
      setMissingDeepLinkMsg(`ไม่พบบันทึกการประชุมรหัส "${recId}" ใน Workspace นี้`);
    }
  }, [meetingRecords]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...meetingRecords]
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
      .map((r) => {
        const deal = deals.find((d) => d.id === r.dealId);
        const rep = TEAM_REPS.find((x) => x.id === r.repId)?.name ?? deal?.owner ?? '-';
        return {
          record: r,
          customer: deal?.company ?? r.dealId,
          rep,
          status: deal ? STAGE_LABELS[deal.stage] : '-',
        };
      })
      .filter((row) => stageFilter === 'all' || row.record.stage === stageFilter)
      .filter(
        (row) =>
          !q ||
          row.customer.toLowerCase().includes(q) ||
          row.rep.toLowerCase().includes(q) ||
          row.status.toLowerCase().includes(q)
      );
  }, [meetingRecords, deals, query, stageFilter]);

  const selected: MeetingRecord | null =
    meetingRecords.find((r) => r.id === selectedId) ?? null;
  const selectedRow = rows.find((r) => r.record.id === selectedId);
  const selectedMeta =
    selectedRow ??
    (selected
      ? {
          customer: deals.find((d) => d.id === selected.dealId)?.company ?? selected.dealId,
          rep: TEAM_REPS.find((x) => x.id === selected.repId)?.name ?? '-',
          status: '-',
        }
      : null);

  const close = () => setSelectedId(null);
  const dialogRef = useDialogFocus(selected !== null, close);

  const filters: Array<{ id: StageFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'first', label: 'First' },
    { id: 'proposal', label: 'Proposal' },
  ];

  return (
    <section
      ref={sectionRef}
      aria-label={t('a4.table')}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      {missingDeepLinkMsg ? (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs font-medium text-amber-900"
        >
          {missingDeepLinkMsg}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <AgentBadge agent="A4" />
          <h2 className="text-sm font-semibold text-slate-900">{t('a4.table')}</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
            {rows.length}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Stage filter" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={stageFilter === f.id}
                onClick={() => setStageFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  stageFilter === f.id ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('a4.search')}
              aria-label={t('a4.search')}
              className="h-8 w-44 rounded-xl border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none sm:w-56"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
              <th className="px-5 py-2.5">Date</th>
              <th className="px-3 py-2.5">Customer</th>
              <th className="px-3 py-2.5">Stage</th>
              <th className="px-3 py-2.5">Rep</th>
              <th className="px-5 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                  -
                </td>
              </tr>
            ) : (
              rows.map(({ record, customer, rep, status }) => (
                <tr
                  key={record.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`${customer} ${STAGE_TEXT[record.stage]}`}
                  onClick={() => setSelectedId(record.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(record.id);
                    }
                  }}
                  className="cursor-pointer transition-colors hover:bg-blue-50/40 focus:bg-blue-50/40 focus:outline-none"
                >
                  <td className="px-5 py-2.5 whitespace-nowrap text-slate-600 tabular-nums">
                    {formatThaiDate(record.recordedAt, { short: true })}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{customer}</td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                      {STAGE_TEXT[record.stage]}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{rep}</td>
                  <td className="px-5 py-2.5 text-slate-600">{status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected && selectedMeta ? (
        <>
          <div className="fixed inset-0 z-40 bg-slate-900/25" onClick={close} aria-hidden="true" />
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedMeta.customer} ${STAGE_TEXT[selected.stage]}`}
            className="cso-slide-in-right fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl focus:outline-none"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {formatThaiDate(selected.recordedAt, { short: true })} · {STAGE_TEXT[selected.stage]} · {selectedMeta.rep}
                </p>
                <h3 className="mt-0.5 truncate text-base font-semibold text-slate-900">{selectedMeta.customer}</h3>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
              <div>
                <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">MoM</p>
                <p className="leading-relaxed text-slate-700">{selected.mom.summary || '-'}</p>
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Pain Points</p>
                {selected.mom.painPoints.length ? (
                  <ul className="space-y-1 text-slate-700">
                    {selected.mom.painPoints.map((p, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-400">-</p>
                )}
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Next Step</p>
                {selected.mom.nextSteps.length ? (
                  <ul className="space-y-1 text-slate-700">
                    {selected.mom.nextSteps.map((p, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-400">-</p>
                )}
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Transcript</p>
                {selected.transcript ? (
                  <pre className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-sans text-[11.5px] leading-relaxed whitespace-pre-wrap text-slate-700">
                    {selected.transcript}
                  </pre>
                ) : (
                  <p className="text-slate-400">No transcript stored for this record.</p>
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
