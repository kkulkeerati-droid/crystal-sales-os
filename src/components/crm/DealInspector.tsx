'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowRightLeft,
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Headphones,
  MessageSquareReply,
  PhoneCall,
  Plus,
  StickyNote,
  X,
} from 'lucide-react';
import { AgentBadge, AgentHeader, StateBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { buildCompleteDraftChanges } from '@/lib/agents/crmMapper';
import { dealAgingStatus } from '@/lib/forecast';
import {
  LOSS_REASON_LABELS,
  STAGE_LABELS,
  TEMP_META,
  downloadDealIcs,
  formatThaiDate,
} from '@/lib/formatters';
import {
  REVIVAL_TAB_LABELS,
  revivalTemplates,
  type RevivalDayKey,
} from '@/lib/revival';
import type {
  ActivityKind,
  BantFlags,
  BusinessPersona,
  CrmDraft,
  Deal,
  DealStage,
  IndustryPreset,
  LeadTemp,
} from '@/lib/types';
import { BantPills, DealAgingBadge } from './DealBadges';

type ToneKey = 'formal' | 'friendly' | 'direct';

const ALL_STAGES: readonly DealStage[] = [
  'new',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

const REVIVAL_TABS: readonly RevivalDayKey[] = ['day3', 'day7', 'day14'];

function getProductSuggestion(
  deal: Deal,
  persona: BusinessPersona,
  preset: IndustryPreset
) {
  const brand = persona.companyName.trim() || preset.persona.companyName;
  const suggestion = preset.productSuggestion;
  const baseline = Math.max(1, preset.defaultDealValue);

  let packageName = suggestion.recommendedName;
  if (deal.value < baseline * 0.65) {
    packageName = suggestion.standardName;
  } else if (deal.value >= baseline * 1.45) {
    packageName = suggestion.enterpriseName;
  }

  const customValue = persona.uniqueValue.trim();
  const fitReason = customValue
    ? `${suggestion.fitReason} (จุดขาย ${brand}: ${customValue})`
    : suggestion.fitReason;

  return {
    packageName,
    fitReason,
    caseStudyTitle: suggestion.caseStudyTitle,
    caseStudyOutcome: suggestion.caseStudyOutcome,
  };
}

function ActivityIcon({ kind }: { kind: ActivityKind }) {
  if (kind === 'stage_change') {
    return (
      <ArrowRightLeft
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600"
        strokeWidth={1.75}
      />
    );
  }
  if (kind === 'followup') {
    return (
      <PhoneCall
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
        strokeWidth={1.75}
      />
    );
  }
  if (kind === 'revival_copied') {
    return (
      <MessageSquareReply
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
        strokeWidth={1.75}
      />
    );
  }
  return (
    <StickyNote
      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
      strokeWidth={1.75}
    />
  );
}

export interface DealInspectorProps {
  deal: Deal;
  persona: BusinessPersona;
  activePreset: IndustryPreset;
  isLossModalOpen: boolean;
  crmDrafts?: CrmDraft[];
  onApplyCrmDraft?: (draftId: string) => boolean;
  onDismissCrmDraft?: (draftId: string) => void;
  onClose: () => void;
  onUpdateDeal: (id: string, patch: Partial<Deal>) => void;
  onRequestStageChange: (deal: Deal, targetStage: DealStage) => void;
  onLogActivity: (id: string, kind: ActivityKind, text: string) => void;
  onMarkContacted: (id: string) => void;
  onSendToRolePlay: (deal: Deal) => void;
  onCopyText: (text: string) => Promise<void>;
  onNotify: (message: string) => void;
}

export function DealInspector({
  deal,
  persona,
  activePreset,
  isLossModalOpen,
  crmDrafts = [],
  onApplyCrmDraft,
  onDismissCrmDraft,
  onClose,
  onUpdateDeal,
  onRequestStageChange,
  onLogActivity,
  onMarkContacted,
  onSendToRolePlay,
  onCopyText,
  onNotify,
}: DealInspectorProps) {
  const [activeTone, setActiveTone] = useState<ToneKey>('friendly');
  const [copiedAction, setCopiedAction] = useState(false);
  const [revivalTab, setRevivalTab] = useState<RevivalDayKey>('day3');
  const [copiedRevival, setCopiedRevival] = useState(false);
  const [activityText, setActivityText] = useState('');

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setActiveTone('friendly');
    setCopiedAction(false);
    setCopiedRevival(false);
    setActivityText('');
  }, [deal.id]);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const raf = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(raf);
      previousFocusRef.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLossModalOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLossModalOpen, onClose]);

  const productSuggestion = useMemo(
    () => getProductSuggestion(deal, persona, activePreset),
    [deal, persona, activePreset]
  );

  const aging = useMemo(() => dealAgingStatus(deal), [deal]);
  const revivals = useMemo(() => revivalTemplates(deal), [deal]);
  const showRevival = deal.stage !== 'won' && deal.stage !== 'lost';
  const latestActivities = useMemo(
    () => (Array.isArray(deal.activities) ? deal.activities.slice(0, 10) : []),
    [deal.activities]
  );

  const handleToggleBant = (key: keyof BantFlags) => {
    const current: BantFlags = deal.bant ?? {
      budget: false,
      authority: false,
      need: false,
      timeline: false,
    };
    onUpdateDeal(deal.id, {
      bant: { ...current, [key]: !current[key] },
    });
  };

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = activityText.trim();
    if (!trimmed) return;
    onLogActivity(deal.id, 'note', trimmed);
    setActivityText('');
    onNotify('บันทึกกิจกรรมลงไทม์ไลน์ของดีลแล้ว');
  };

  const handleCopyRevival = async () => {
    const msg = revivals[revivalTab];
    await onCopyText(msg);
    onLogActivity(
      deal.id,
      'revival_copied',
      `คัดลอกข้อความติดตาม: ${REVIVAL_TAB_LABELS[revivalTab]}`
    );
    setCopiedRevival(true);
    window.setTimeout(() => setCopiedRevival(false), 1800);
    onNotify('คัดลอกข้อความติดตามและบันทึกกิจกรรมแล้ว');
  };

  const handleCopyNextAction = async () => {
    await onCopyText(deal.nextBestActions[activeTone]);
    setCopiedAction(true);
    window.setTimeout(() => setCopiedAction(false), 1800);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`รายละเอียดดีล ${deal.company}`}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[100vw] flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[440px]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${TEMP_META[deal.temp].badge}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${TEMP_META[deal.temp].dot}`}
                />
                {TEMP_META[deal.temp].label}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {STAGE_LABELS[deal.stage]}
              </span>
              <DealAgingBadge deal={deal} />
            </div>
            <h2 className="mt-2 truncate text-base font-semibold text-slate-900">
              {deal.company}
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {deal.contactName} ({deal.contactRole}) · {deal.phone}
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง Inspector"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-w-0 flex-1 divide-y divide-slate-100 overflow-x-hidden overflow-y-auto px-5">
          {/* A5 Auto-CRM Draft Diff Drawer Section */}
          {crmDrafts.length > 0 ? (
            <section className="space-y-3 py-4">
              {crmDrafts.slice(0, 3).map((draft) => {
                const diffRows = buildCompleteDraftChanges(draft, deal);
                const isPending = draft.status === 'draft';
                return (
                  <div
                    key={draft.id}
                    className={`space-y-3 rounded-xl border p-3.5 ${
                      isPending
                        ? 'border-amber-200 bg-amber-50/50'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <AgentHeader
                      agent="A5"
                      title="A5 · Auto-CRM Draft Diff"
                      subtitle={draft.summary}
                      stateBadge={<StateBadge state={draft.status} />}
                    />

                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <table className="w-full text-left text-[11px]">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 text-slate-500">
                            <th className="px-2.5 py-1.5 font-medium">ฟิลด์</th>
                            <th className="px-2.5 py-1.5 font-medium">ก่อน (Before)</th>
                            <th className="px-2.5 py-1.5 font-medium">หลัง (After)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {diffRows.map((ch) => (
                            <tr key={ch.field}>
                              <td className="px-2.5 py-1.5 align-top font-semibold text-slate-800">
                                {ch.label}
                              </td>
                              <td className="px-2.5 py-1.5 align-top break-words text-slate-500">
                                {ch.before}
                              </td>
                              <td className="px-2.5 py-1.5 align-top break-words font-medium text-blue-700">
                                {ch.after}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {isPending ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onApplyCrmDraft?.(draft.id);
                            if (ok) {
                              onNotify(
                                'ยืนยันอัปเดต CRM จากร่าง A5 เรียบร้อยแล้ว'
                              );
                            }
                          }}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          ยืนยันอัปเดต CRM (Apply)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDismissCrmDraft?.(draft.id);
                            onNotify('ข้ามร่างอัปเดต A5 นี้แล้ว');
                          }}
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                        >
                          ข้ามร่างนี้ (Dismiss)
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        สถานะ: {draft.status === 'applied' ? 'อัปเดตลง CRM แล้ว' : 'ข้ามร่างนี้แล้ว'}
                        {draft.appliedAt
                          ? ` (${formatThaiDate(draft.appliedAt, { includeTime: true })})`
                          : ''}
                      </p>
                    )}
                  </div>
                );
              })}
            </section>
          ) : null}

          {/* Loss Reason Banner when Lost */}
          {deal.stage === 'lost' && deal.lossReason ? (
            <div className="py-4">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-rose-800">
                  เหตุผลที่หลุดดีล: {LOSS_REASON_LABELS[deal.lossReason]}
                </p>
                {deal.lossNote ? (
                  <p className="mt-1 text-rose-700">{deal.lossNote}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Editable Deal Fields */}
          <section className="space-y-3 py-4">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                แก้ไขข้อมูลดีล
              </h3>
              <HelpTip
                title="แก้ไขรายละเอียดดีลแบบเรียลไทม์"
                what="ปรับขั้นตอน มูลค่า ระดับความพร้อม ผู้ดูแล วันติดตามถัดไป และโน้ตสำคัญได้ทันที"
                when="ใช้หลังคุยกับลูกค้าหรือเมื่อมีความคืบหน้าของดีล"
                result="บันทึกอัตโนมัติลงเบราว์เซอร์และรีเซ็ตตัวนับอายุดีล (updatedAt) ทันที"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="inspector-stage"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  ขั้นตอน (Stage)
                </label>
                <select
                  id="inspector-stage"
                  value={deal.stage}
                  onChange={(e) => {
                    const nextStage = e.target.value as DealStage;
                    if (nextStage === deal.stage) return;
                    onRequestStageChange(deal, nextStage);
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {ALL_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {STAGE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="inspector-temp"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  ระดับความพร้อม (Temp)
                </label>
                <select
                  id="inspector-temp"
                  value={deal.temp}
                  onChange={(e) =>
                    onUpdateDeal(deal.id, { temp: e.target.value as LeadTemp })
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  <option value="hot">Hot</option>
                  <option value="warm">Warm</option>
                  <option value="cold">Cold</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="inspector-value"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  มูลค่าดีล (บาท)
                </label>
                <input
                  id="inspector-value"
                  type="number"
                  min={0}
                  step={1000}
                  value={deal.value}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    onUpdateDeal(deal.id, {
                      value: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                    });
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="inspector-owner"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  ผู้ดูแล (Owner)
                </label>
                <input
                  id="inspector-owner"
                  type="text"
                  value={deal.owner}
                  onChange={(e) =>
                    onUpdateDeal(deal.id, { owner: e.target.value })
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="col-span-2">
                <label
                  htmlFor="inspector-followup"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  วันติดตามถัดไป ({formatThaiDate(deal.nextFollowUpDate)})
                </label>
                <input
                  id="inspector-followup"
                  type="date"
                  value={deal.nextFollowUpDate || ''}
                  onChange={(e) =>
                    onUpdateDeal(deal.id, {
                      nextFollowUpDate: e.target.value,
                      isOverdue: false,
                    })
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="col-span-2">
                <label
                  htmlFor="inspector-notes"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  บันทึกเพิ่มเติม (Notes)
                </label>
                <textarea
                  id="inspector-notes"
                  rows={2}
                  value={deal.notes ?? ''}
                  onChange={(e) =>
                    onUpdateDeal(deal.id, { notes: e.target.value })
                  }
                  placeholder="สรุปเงื่อนไขพิเศษ ผู้มีอำนาจ หรือจุดที่ต้องเตรียมก่อนคุยรอบหน้า..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Interactive BANT Qualification */}
          <section className="py-4">
            <div className="mb-2.5 flex items-center gap-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                BANT Qualification
              </h3>
              <HelpTip
                title="เช็กลิสต์คัดกรอง BANT"
                what="กดเปิด/ปิดองค์ประกอบ 4 ด้าน: งบประมาณ (B), อำนาจตัดสินใจ (A), ความต้องการ (N), และกรอบเวลา (T)"
                when="ใช้ประเมินความพร้อมของดีลระหว่างการโทร Discovery หรือก่อนส่งใบเสนอราคา"
                result="อัปเดตสัญลักษณ์ B A N T บนตารางและการ์ด Kanban ทันที"
              />
            </div>
            <BantPills
              bant={deal.bant}
              interactive
              showLabels
              onToggle={handleToggleBant}
            />
          </section>

          {/* Anti-Ghosting Revival */}
          {showRevival ? (
            <section className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    ติดตามดีลที่เงียบ (Anti-Ghosting)
                  </h3>
                  <HelpTip
                    title="ชุดข้อความติดตามดีลที่เงียบ"
                    what="ข้อความสำเร็จรูป 3 ระยะ (วันที่ 3 / 7 / 14) ที่เติมชื่อผู้ติดต่อและชื่อบริษัทให้อัตโนมัติ"
                    when="ใช้เมื่อดีลค้างเกิน 7 วัน หรือลูกค้าอ่านไม่ตอบหลังส่งใบเสนอราคา"
                    result="กดคัดลอกเพื่อนำไปวางใน LINE/อีเมล พร้อมบันทึกกิจกรรม revival_copied อัตโนมัติ"
                  />
                </div>
                {aging.level === 'warn' || aging.level === 'danger' ? (
                  <DealAgingBadge deal={deal} />
                ) : null}
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                {REVIVAL_TABS.map((tabKey) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setRevivalTab(tabKey)}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      revivalTab === tabKey
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tabKey === 'day3'
                      ? 'วันที่ 3'
                      : tabKey === 'day7'
                      ? 'วันที่ 7'
                      : 'วันที่ 14'}
                  </button>
                ))}
              </div>

              <p className="mt-2 text-[11px] font-medium text-slate-500">
                {REVIVAL_TAB_LABELS[revivalTab]}
              </p>
              <p className="mt-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                {revivals[revivalTab]}
              </p>

              <button
                type="button"
                onClick={() => void handleCopyRevival()}
                className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70"
              >
                {copiedRevival ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                    คัดลอกและบันทึกกิจกรรมแล้ว
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                    คัดลอกข้อความติดตาม
                  </>
                )}
              </button>
            </section>
          ) : null}

          {/* Activity Log */}
          <section className="py-4">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                บันทึกกิจกรรม (ล่าสุด 10 รายการ)
              </h3>
              <HelpTip
                title="ไทม์ไลน์กิจกรรมของดีล"
                what="จดบันทึกผลการโทร นัดหมาย และเก็บประวัติการเปลี่ยนขั้นหรือคัดลอกข้อความติดตาม"
                when="ใช้บันทึกทุกครั้งหลังจบสายหรือส่งเอกสาร เพื่อให้ทีมติดตามต่อได้ไม่ตกหล่น"
                result="เพิ่มรายการใหม่ด้านบนสุดและรีเซ็ตเวลาอัปเดตของดีลอัตโนมัติ"
              />
            </div>

            <form onSubmit={handleAddActivity} className="mt-2.5 space-y-2">
              <textarea
                rows={2}
                value={activityText}
                onChange={(e) => setActivityText(e.target.value)}
                placeholder="เช่น โทรคุยกับฝ่ายจัดซื้อ ขอส่งใบเสนอราคาฉบับแก้ไขภายในวันพฤหัส..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!activityText.trim()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  เพิ่มบันทึก
                </button>
              </div>
            </form>

            <div className="mt-3 space-y-2">
              {latestActivities.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-400">
                  ยังไม่มีบันทึกกิจกรรมสำหรับดีลนี้
                </p>
              ) : (
                latestActivities.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <ActivityIcon kind={act.kind} />
                    <div className="min-w-0 flex-1">
                      <p className="leading-relaxed text-slate-700">{act.text}</p>
                      <p className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                        {formatThaiDate(act.at, { includeTime: true })}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Pre-Meeting Brief */}
          <section className="py-4">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                Pre-Meeting Brief
              </h3>
              <HelpTip
                title="Pre-Meeting Brief"
                what="สรุปบริบทสำคัญและ Pain Point ของลูกค้าก่อนโทรหรือเข้าพบ"
                when="อ่านทบทวน 30 วินาทีก่อนเริ่มคุยกับลูกค้า"
                result="ช่วยให้เปิดบทสนทนาได้ตรงจุดโดยไม่ต้องไล่อ่านประวัติยาว"
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">
              {deal.preMeetingBrief}
            </p>
            {deal.painPoints.length > 0 ? (
              <ul className="mt-2.5 space-y-1.5">
                {deal.painPoints.map((pt, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-xs leading-relaxed text-slate-600"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            {deal.prepBrief ? (
              <div className="mt-3 space-y-2 rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <AgentBadge agent="A2" />
                    <span className="font-semibold text-slate-900">
                      Brief ที่ผูกจาก A2
                    </span>
                  </div>
                  <Link
                    href={`/prep?dealId=${encodeURIComponent(deal.id)}`}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    เปิด Brief เต็ม
                    <ArrowRight className="h-3 w-3" strokeWidth={2} />
                  </Link>
                </div>
                {deal.prepBrief.url ? (
                  <p className="text-[11px] text-slate-500">
                    เว็บไซต์: {deal.prepBrief.url}
                  </p>
                ) : null}
                <p className="text-[11px] text-slate-600">
                  ประเด็นคำถามแนะนำ ({deal.prepBrief.questionsToAsk.length} ข้อ):{' '}
                  {deal.prepBrief.questionsToAsk[0]?.text || '-'}
                </p>
              </div>
            ) : null}
          </section>

          {/* Product Suggestion & Case Study */}
          <section className="py-4">
            <div className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                Product Suggestion & Case Study
              </h3>
            </div>
            <p className="mt-2 text-sm font-semibold text-blue-700">
              {productSuggestion.packageName}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {productSuggestion.fitReason}
            </p>
            <div className="mt-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
              <p className="text-xs font-semibold text-slate-800">
                {productSuggestion.caseStudyTitle}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {productSuggestion.caseStudyOutcome}
              </p>
            </div>
          </section>

          {/* Next Best Action (3 Tones) */}
          <section className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                Next Best Action
              </h3>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'formal', label: 'ทางการ' },
                    { id: 'friendly', label: 'เป็นกันเอง' },
                    { id: 'direct', label: 'ตรงประเด็น' },
                  ] as const
                ).map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => setActiveTone(tone.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activeTone === tone.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {tone.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-2.5 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              {deal.nextBestActions[activeTone]}
            </p>

            <button
              type="button"
              onClick={() => void handleCopyNextAction()}
              className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              {copiedAction ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                  คัดลอกข้อความแล้ว
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                  คัดลอกข้อความ
                </>
              )}
            </button>
          </section>

          {/* Objection & Rebuttal */}
          <section className="py-4">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              Objection & Rebuttal
            </h3>
            <p className="mt-2 text-xs font-medium text-rose-700">
              ข้อโต้แย้ง: {deal.objection}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
              {deal.rebuttal}
            </p>
            <button
              type="button"
              onClick={() => onSendToRolePlay(deal)}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70"
            >
              <Headphones className="h-3.5 w-3.5" strokeWidth={1.75} />
              ซ้อมแก้มือข้อโต้แย้งนี้ใน Role-Play
            </button>
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-5 py-3.5">
          <button
            type="button"
            onClick={() => downloadDealIcs(deal)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <CalendarPlus className="h-4 w-4" strokeWidth={1.75} />
            นัดในปฏิทิน (.ics)
          </button>

          <button
            type="button"
            onClick={() => {
              onMarkContacted(deal.id);
              onNotify(`อัปเดตสถานะติดต่อ ${deal.company} แล้ว`);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
            บันทึกว่าติดต่อแล้ว
          </button>
        </div>
      </aside>
    </>
  );
}
