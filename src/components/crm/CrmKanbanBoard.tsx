'use client';

import React, { useState } from 'react';
import { GripVertical } from 'lucide-react';
import {
  LOSS_REASON_LABELS,
  STAGE_LABELS,
  TEMP_META,
  formatCompactThb,
  formatThaiDate,
  formatThb,
} from '@/lib/formatters';
import type { Deal, DealStage } from '@/lib/types';
import { BantPills, DealAgingBadge } from './DealBadges';

const ALL_STAGES: readonly DealStage[] = [
  'new',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

interface KanbanColumnDef {
  id: 'new' | 'discovery' | 'proposal' | 'negotiation' | 'closed';
  title: string;
  stages: readonly DealStage[];
  defaultDropStage: DealStage;
}

const KANBAN_COLUMNS: readonly KanbanColumnDef[] = [
  { id: 'new', title: STAGE_LABELS.new, stages: ['new'], defaultDropStage: 'new' },
  {
    id: 'discovery',
    title: STAGE_LABELS.discovery,
    stages: ['discovery'],
    defaultDropStage: 'discovery',
  },
  {
    id: 'proposal',
    title: STAGE_LABELS.proposal,
    stages: ['proposal'],
    defaultDropStage: 'proposal',
  },
  {
    id: 'negotiation',
    title: STAGE_LABELS.negotiation,
    stages: ['negotiation'],
    defaultDropStage: 'negotiation',
  },
  {
    id: 'closed',
    title: 'ปิดดีล (Won / Lost)',
    stages: ['won', 'lost'],
    defaultDropStage: 'won',
  },
];

export interface CrmKanbanBoardProps {
  deals: Deal[];
  selectedDealId: string | null;
  onSelectDeal: (dealId: string) => void;
  onRequestStageChange: (deal: Deal, targetStage: DealStage) => void;
}

export function CrmKanbanBoard({
  deals,
  selectedDealId,
  onSelectDeal,
  onRequestStageChange,
}: CrmKanbanBoardProps) {
  const [draggingDealId, setDraggingDealId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DealStage | null>(null);

  const handleDropOnStage = (e: React.DragEvent, targetStage: DealStage) => {
    e.preventDefault();
    const dealId = e.dataTransfer.getData('text/plain') || draggingDealId;
    setDraggingDealId(null);
    setDropTarget(null);
    if (!dealId) return;
    const found = deals.find((d) => d.id === dealId);
    if (!found || found.stage === targetStage) return;
    onRequestStageChange(found, targetStage);
  };

  return (
    <div
      className="w-full max-w-full min-w-0 overflow-hidden"
      style={{ contain: 'layout paint' }}
    >
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain snap-x snap-mandatory pb-2">
        <div className="flex gap-3.5 pr-1">
        {KANBAN_COLUMNS.map((col) => {
          const colDeals = deals.filter((d) => col.stages.includes(d.stage));
          const colValue =
            col.id === 'closed'
              ? colDeals
                  .filter((d) => d.stage === 'won')
                  .reduce((sum, d) => sum + (Number.isFinite(d.value) ? d.value : 0), 0)
              : colDeals.reduce(
                  (sum, d) => sum + (Number.isFinite(d.value) ? d.value : 0),
                  0
                );
          const wonCount =
            col.id === 'closed'
              ? colDeals.filter((d) => d.stage === 'won').length
              : 0;
          const lostCount =
            col.id === 'closed'
              ? colDeals.filter((d) => d.stage === 'lost').length
              : 0;

          const isSingleTargetHighlighted =
            col.id !== 'closed' && dropTarget === col.defaultDropStage;

          return (
            <section
              key={col.id}
              aria-label={`คอลัมน์ ${col.title}`}
              onDragOver={(e) => {
                if (col.id === 'closed') return;
                e.preventDefault();
                setDropTarget(col.defaultDropStage);
              }}
              onDragLeave={() => {
                if (col.id !== 'closed' && dropTarget === col.defaultDropStage) {
                  setDropTarget(null);
                }
              }}
              onDrop={(e) => {
                if (col.id === 'closed') return;
                handleDropOnStage(e, col.defaultDropStage);
              }}
              className={`flex w-[280px] shrink-0 snap-start flex-col rounded-2xl border bg-slate-50/70 transition-colors ${
                isSingleTargetHighlighted
                  ? 'border-blue-400 bg-blue-50/40'
                  : 'border-slate-200/80'
              }`}
            >
              {/* Column Header */}
              <div className="border-b border-slate-200/70 bg-white/90 px-3.5 py-3 first:rounded-t-2xl">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate text-xs font-semibold text-slate-900">
                    {col.title}
                  </h3>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                    {colDeals.length}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>
                    {col.id === 'closed'
                      ? `ชนะ ${wonCount} · หลุด ${lostCount}`
                      : 'มูลค่ารวม'}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {formatCompactThb(colValue)}
                  </span>
                </div>
              </div>

              {/* Dual Drop Zones for Closed Column during Desktop Drag */}
              {col.id === 'closed' && draggingDealId ? (
                <div className="grid grid-cols-2 gap-2 px-2.5 pt-2.5">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTarget('won');
                    }}
                    onDragLeave={() => {
                      if (dropTarget === 'won') setDropTarget(null);
                    }}
                    onDrop={(e) => handleDropOnStage(e, 'won')}
                    className={`rounded-xl border border-dashed px-2 py-2.5 text-center text-[11px] font-semibold transition-colors ${
                      dropTarget === 'won'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-emerald-300 bg-white text-emerald-700'
                    }`}
                  >
                    วางเพื่อปิดการขาย (Won)
                  </div>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTarget('lost');
                    }}
                    onDragLeave={() => {
                      if (dropTarget === 'lost') setDropTarget(null);
                    }}
                    onDrop={(e) => handleDropOnStage(e, 'lost')}
                    className={`rounded-xl border border-dashed px-2 py-2.5 text-center text-[11px] font-semibold transition-colors ${
                      dropTarget === 'lost'
                        ? 'border-rose-500 bg-rose-50 text-rose-800'
                        : 'border-rose-300 bg-white text-rose-700'
                    }`}
                  >
                    วางเพื่อหลุดดีล (Lost)
                  </div>
                </div>
              ) : null}

              {/* Cards List */}
              <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                {colDeals.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200/90 px-3 py-8 text-center text-[11px] text-slate-400">
                    ยังไม่มีดีลในขั้นนี้
                  </div>
                ) : (
                  colDeals.map((deal) => {
                    const tempInfo = TEMP_META[deal.temp];
                    const isSelected = deal.id === selectedDealId;
                    return (
                      <article
                        key={deal.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingDealId(deal.id);
                          e.dataTransfer.setData('text/plain', deal.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingDealId(null);
                          setDropTarget(null);
                        }}
                        onClick={() => onSelectDeal(deal.id)}
                        className={`cursor-pointer rounded-xl border bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-blue-300 ${
                          isSelected
                            ? 'border-blue-500 ring-2 ring-blue-500/15'
                            : 'border-slate-200/90'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {deal.company}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {deal.contactName}
                            </p>
                          </div>
                          <GripVertical
                            className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-slate-300 md:block"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 tabular-nums">
                            {formatThb(deal.value)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${tempInfo.badge}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                            />
                            {tempInfo.label}
                          </span>
                        </div>

                        {/* Stage badge for Won/Lost column + Aging */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {deal.stage === 'won' ? (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              {STAGE_LABELS.won}
                            </span>
                          ) : null}
                          {deal.stage === 'lost' ? (
                            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              {deal.lossReason
                                ? `หลุดดีล · ${LOSS_REASON_LABELS[deal.lossReason]}`
                                : STAGE_LABELS.lost}
                            </span>
                          ) : null}
                          <DealAgingBadge deal={deal} />
                        </div>

                        {/* Follow-up date + Read-only BANT */}
                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            นัด: {formatThaiDate(deal.nextFollowUpDate)}
                          </span>
                          <BantPills bant={deal.bant} />
                        </div>

                        {/* Mobile-friendly & Desktop Stage Select */}
                        <div
                          className="mt-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <label className="sr-only" htmlFor={`stage-${deal.id}`}>
                            ย้ายขั้นตอนดีล {deal.company}
                          </label>
                          <select
                            id={`stage-${deal.id}`}
                            value={deal.stage}
                            onChange={(e) => {
                              const nextStage = e.target.value as DealStage;
                              if (nextStage === deal.stage) return;
                              onRequestStageChange(deal, nextStage);
                            }}
                            className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                          >
                            {ALL_STAGES.map((st) => (
                              <option key={st} value={st}>
                                ขั้น: {STAGE_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
        </div>
      </div>
    </div>
  );
}
