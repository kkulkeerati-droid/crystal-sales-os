'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Copy, CornerDownLeft, Search, X } from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { buildRoleplayScenariosFromHub } from '@/lib/agents/roleplay';
import {
  buildObjectionCheatSheet,
  type ObjectionCheatItem,
} from '@/lib/objections';
import type {
  BusinessPersona,
  CoachingPlan,
  Deal,
  IndustryPreset,
  MeetingRecord,
} from '@/lib/types';

export interface ObjectionCheatSheetProps {
  persona: BusinessPersona;
  activePreset: IndustryPreset;
  meetingRecords?: MeetingRecord[];
  coachingPlans?: CoachingPlan[];
  deals?: Deal[];
  onCopyText: (text: string) => Promise<void>;
  onInsertReply?: (text: string) => void;
}

interface ExtendedCheatItem extends Omit<ObjectionCheatItem, 'source'> {
  source: 'a4' | 'persona' | 'preset';
  recordId?: string;
}

export function ObjectionCheatSheet({
  persona,
  activePreset,
  meetingRecords = [],
  coachingPlans = [],
  deals = [],
  onCopyText,
  onInsertReply,
}: ObjectionCheatSheetProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const items = useMemo<ExtendedCheatItem[]>(() => {
    const baseItems: ExtendedCheatItem[] = buildObjectionCheatSheet(
      persona,
      activePreset
    );

    if (meetingRecords.length === 0) return baseItems;

    const hubScenarios = buildRoleplayScenariosFromHub({
      meetingRecords,
      coachingPlans,
      deals,
      activePreset,
    }).slice(0, 4);

    const a4Items: ExtendedCheatItem[] = hubScenarios.map((sc) => ({
      id: `cheat-${sc.id}`,
      category: sc.objectionToPractice,
      rebuttal: sc.rebuttalCoachHint,
      source: 'a4',
      recordId: sc.recordId,
    }));

    return [...a4Items, ...baseItems];
  }, [persona, activePreset, meetingRecords, coachingPlans, deals]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.category.toLowerCase().includes(q) ||
        item.rebuttal.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  const handleCopy = async (id: string, text: string) => {
    await onCopyText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="relative inline-flex items-center gap-1">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
          open
            ? 'border-blue-300 bg-blue-50 text-blue-700'
            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700'
        }`}
      >
        <BookOpen className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
        ตัวช่วยตอบข้อโต้แย้ง
      </button>
      <HelpTip
        title="ตัวช่วยตอบข้อโต้แย้ง (Live Cheat Sheet)"
        what="รวมข้อโต้แย้งจากบันทึกประชุมจริง A4 (ปกปิดชื่อตาม PDPA) ร่วมกับข้อโต้แย้งยอดฮิตของอุตสาหกรรมและ Business Persona"
        when="เปิดดูได้ทันทีระหว่างซ้อม Role-Play เมื่อติดคำถามยากจากลูกค้า"
        result="กดคัดลอกคำตอบใน 1 คลิก หรือกดใส่ลงช่องพิมพ์เพื่อปรับใช้ตอบทันที"
      />

      {open ? (
        <>
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px] md:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          {/* Mobile Bottom Sheet (<md) & Desktop Popover (md+) */}
          <div
            ref={panelRef}
            role="dialog"
            aria-label="ตัวช่วยตอบข้อโต้แย้ง"
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[80vh] flex-col rounded-t-2xl border border-slate-200 bg-white shadow-2xl md:absolute md:inset-x-auto md:top-full md:right-0 md:bottom-auto md:mt-2 md:max-h-[460px] md:w-[390px] md:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  ตัวช่วยตอบข้อโต้แย้ง · {activePreset.label}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  พร้อมใช้งาน {items.length} แนวทางตอบกลับ (รวม A4 Hub)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                aria-label="ปิดตัวช่วยตอบข้อโต้แย้ง"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="border-b border-slate-100 px-4 py-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหาข้อโต้แย้ง เช่น ราคา, เวลา, คู่แข่ง..."
                  className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/60 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-4">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  ไม่พบข้อโต้แย้งที่ตรงกับคำค้นหา
                </p>
              ) : (
                filtered.map((item) => (
                  <div key={item.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p className="text-xs font-semibold leading-snug text-slate-900">
                        {item.category}
                      </p>
                      <div className="flex items-center gap-1">
                        {item.winRateWhenHandled !== undefined ? (
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 tabular-nums">
                            Win {item.winRateWhenHandled}%
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.source === 'a4'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {item.source === 'a4'
                            ? `A4 Hub (${item.recordId ?? ''})`
                            : item.source === 'persona'
                            ? 'Persona'
                            : 'Preset'}
                        </span>
                      </div>
                    </div>

                    <p className="mt-1.5 rounded-xl bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-700">
                      {item.rebuttal}
                    </p>

                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(item.id, item.rebuttal)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check
                              className="h-3 w-3 text-emerald-600"
                              strokeWidth={2}
                            />
                            คัดลอกแล้ว
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" strokeWidth={1.75} />
                            คัดลอก
                          </>
                        )}
                      </button>

                      {onInsertReply ? (
                        <button
                          type="button"
                          onClick={() => {
                            onInsertReply(item.rebuttal);
                            setOpen(false);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100/70"
                        >
                          <CornerDownLeft className="h-3 w-3" strokeWidth={1.75} />
                          ใส่ในช่องพิมพ์
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
