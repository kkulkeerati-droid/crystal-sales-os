'use client';

import React from 'react';
import { AGENT_MAP } from '@/lib/agents';
import type { AgentId } from '@/lib/types';

export interface AgentBadgeProps {
  agent: AgentId;
  secondaryAgent?: AgentId;
  variant?: 'nav' | 'header' | 'inline';
  size?: 'sm' | 'md';
  active?: boolean;
  className?: string;
}

export function AgentBadge({
  agent,
  secondaryAgent,
  variant = 'header',
  size = 'sm',
  active = false,
  className = '',
}: AgentBadgeProps) {
  const label = secondaryAgent ? `${agent}·${secondaryAgent}` : agent;

  const sizeClass =
    size === 'md'
      ? 'px-2 py-0.5 text-[11px] leading-4'
      : 'px-1.5 py-0.5 text-[11px] leading-none';

  const variantClass =
    variant === 'nav'
      ? active
        ? 'border-blue-200 bg-transparent text-blue-700'
        : 'border-slate-200/90 bg-transparent text-slate-400 group-hover:border-slate-300 group-hover:text-slate-600'
      : 'border-slate-200 bg-slate-50/60 text-slate-600';

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md border font-mono font-medium tracking-tight tabular-nums ${sizeClass} ${variantClass} ${className}`.trim()}
    >
      {label}
    </span>
  );
}

export interface AgentHeaderProps {
  agent: AgentId;
  title?: string;
  subtitle?: string;
  stateBadge?: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}

export function AgentHeader({
  agent,
  title,
  subtitle,
  stateBadge,
  rightSlot,
  className = '',
}: AgentHeaderProps) {
  const def = AGENT_MAP[agent];
  const headingText = title ?? `${def.code} · ${def.nameEn} — ${def.nameTh}`;
  const descText = subtitle ?? def.description;

  return (
    <div
      className={`flex flex-wrap items-start justify-between gap-2 ${className}`.trim()}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <AgentBadge agent={agent} variant="header" size="sm" />
          <h2 className="text-sm font-semibold tracking-tight text-slate-900 sm:text-[15px]">
            {headingText}
          </h2>
          {stateBadge}
        </div>
        {descText ? (
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {descText}
          </p>
        ) : null}
      </div>
      {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
    </div>
  );
}

export type StateBadgeValue =
  | 'draft'
  | 'applied'
  | 'insufficient'
  | 'pending'
  | 'actioned'
  | 'dismissed'
  | 'Draft'
  | 'Applied'
  | 'Insufficient data'
  | 'Pending'
  | 'Actioned'
  | 'Dismissed';

export interface StateBadgeProps {
  state: StateBadgeValue;
  label?: string;
  className?: string;
}

const STATE_STYLES: Record<
  'draft' | 'applied' | 'insufficient' | 'pending' | 'actioned' | 'dismissed',
  { defaultLabel: string; badgeClass: string; dotClass: string }
> = {
  draft: {
    defaultLabel: 'Draft',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  pending: {
    defaultLabel: 'Pending',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  applied: {
    defaultLabel: 'Applied',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
  actioned: {
    defaultLabel: 'Actioned',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
  insufficient: {
    defaultLabel: 'Insufficient data',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
    dotClass: 'bg-slate-400',
  },
  dismissed: {
    defaultLabel: 'Dismissed',
    badgeClass: 'border-slate-200 bg-slate-50 text-slate-500',
    dotClass: 'bg-slate-400',
  },
};

function normalizeStateKey(
  state: StateBadgeValue
): 'draft' | 'applied' | 'insufficient' | 'pending' | 'actioned' | 'dismissed' {
  const lower = state.toLowerCase();
  if (lower.startsWith('insufficient')) return 'insufficient';
  if (lower === 'applied') return 'applied';
  if (lower === 'actioned') return 'actioned';
  if (lower === 'pending') return 'pending';
  if (lower === 'dismissed') return 'dismissed';
  return 'draft';
}

export function StateBadge({ state, label, className = '' }: StateBadgeProps) {
  const key = normalizeStateKey(state);
  const meta = STATE_STYLES[key];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${meta.badgeClass} ${className}`.trim()}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      <span>{label ?? meta.defaultLabel}</span>
    </span>
  );
}
