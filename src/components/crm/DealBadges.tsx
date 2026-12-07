'use client';

import React from 'react';
import { Clock } from 'lucide-react';
import { dealAgingStatus } from '@/lib/forecast';
import type { BantFlags, Deal } from '@/lib/types';

export interface DealAgingBadgeProps {
  deal: Deal;
  showNormal?: boolean;
}

export function DealAgingBadge({ deal, showNormal = false }: DealAgingBadgeProps) {
  const status = dealAgingStatus(deal);
  if (status.level === 'none') {
    return null;
  }

  if (status.level === 'normal') {
    if (!showNormal || status.days <= 0) {
      return null;
    }
    return (
      <span
        data-aging-level="normal"
        className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums"
      >
        <Clock className="h-3 w-3 shrink-0 text-slate-400" strokeWidth={1.75} />
        {status.label}
      </span>
    );
  }

  const toneClass =
    status.level === 'danger'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-amber-200 bg-amber-50 text-amber-800';

  const iconClass =
    status.level === 'danger' ? 'text-rose-600' : 'text-amber-600';

  return (
    <span
      data-aging-level={status.level}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${toneClass}`}
    >
      <Clock className={`h-3 w-3 shrink-0 ${iconClass}`} strokeWidth={1.75} />
      {status.label}
    </span>
  );
}

const BANT_ITEMS: ReadonlyArray<{
  key: keyof BantFlags;
  code: string;
  label: string;
}> = [
  { key: 'budget', code: 'B', label: 'Budget (มีงบประมาณ)' },
  { key: 'authority', code: 'A', label: 'Authority (มีอำนาจตัดสินใจ)' },
  { key: 'need', code: 'N', label: 'Need (มีความต้องการชัดเจน)' },
  { key: 'timeline', code: 'T', label: 'Timeline (มีกรอบเวลาชัดเจน)' },
];

export interface BantPillsProps {
  bant?: BantFlags;
  interactive?: boolean;
  onToggle?: (key: keyof BantFlags) => void;
  showLabels?: boolean;
}

export function BantPills({
  bant,
  interactive = false,
  onToggle,
  showLabels = false,
}: BantPillsProps) {
  const flags: BantFlags = bant ?? {
    budget: false,
    authority: false,
    need: false,
    timeline: false,
  };

  if (interactive && onToggle) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {BANT_ITEMS.map((item) => {
          const active = Boolean(flags[item.key]);
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(item.key)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-50/70 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-400'
                }`}
              >
                {item.code}
              </span>
              <span className="truncate">
                {showLabels ? item.label : item.key.toUpperCase()}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-1"
      aria-label="สถานะคัดกรอง BANT"
    >
      {BANT_ITEMS.map((item) => {
        const active = Boolean(flags[item.key]);
        return (
          <span
            key={item.key}
            title={item.label}
            className={`inline-flex h-5 w-5 items-center justify-center rounded border text-[10px] font-semibold ${
              active
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            }`}
          >
            {item.code}
          </span>
        );
      })}
    </div>
  );
}
