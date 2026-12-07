'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { LOSS_REASON_LABELS } from '@/lib/formatters';
import type { Deal, LossReason } from '@/lib/types';

const LOSS_REASONS = Object.keys(LOSS_REASON_LABELS) as LossReason[];

export interface LossReasonModalProps {
  deal: Deal | null;
  onCancel: () => void;
  onConfirm: (reason: LossReason, note: string) => void;
}

export function LossReasonModal({
  deal,
  onCancel,
  onConfirm,
}: LossReasonModalProps) {
  const [selectedReason, setSelectedReason] = useState<LossReason | ''>('');
  const [note, setNote] = useState('');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!deal) return;
    setSelectedReason(deal.lossReason ?? '');
    setNote(deal.lossNote ?? '');
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const raf = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown, true);
      previousFocusRef.current?.focus?.();
    };
  }, [deal, onCancel]);

  if (!deal) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReason) return;
    onConfirm(selectedReason, note.trim());
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`บันทึกเหตุผลที่หลุดดีล ${deal.company}`}
        className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      >
        <div
          ref={dialogRef}
          className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-rose-600"
                  strokeWidth={1.75}
                />
                <h2 className="text-sm font-semibold text-slate-900">
                  ระบุเหตุผลที่หลุดดีล (Loss Reason)
                </h2>
                <HelpTip
                  title="เหตุผลที่หลุดดีล"
                  what="บันทึกสาเหตุหลักก่อนย้ายดีลเข้าสถานะหลุดดีล (Lost)"
                  when="ระบบจะถามทุกครั้งเมื่อเปลี่ยนขั้นดีลเป็น หลุดดีล เพื่อใช้วิเคราะห์จุดอ่อนของทีม"
                  result="หากกดยกเลิก ขั้นตอนของดีลจะคงเดิมและไม่มีการเปลี่ยนแปลง"
                />
              </div>
              <p className="mt-1 truncate text-xs text-slate-500">
                {deal.company} · {deal.contactName}
              </p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onCancel}
              aria-label="ปิดหน้าต่างระบุเหตุผล"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
            <div className="space-y-4 px-5 py-4">
              <fieldset>
                <legend className="mb-2 text-xs font-medium text-slate-700">
                  เลือกเหตุผลหลักที่ปิดการขายไม่สำเร็จ *
                </legend>
                <div className="space-y-1.5">
                  {LOSS_REASONS.map((reasonKey) => {
                    const checked = selectedReason === reasonKey;
                    return (
                      <label
                        key={reasonKey}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                          checked
                            ? 'border-rose-300 bg-rose-50/70 font-medium text-rose-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="loss-reason"
                          value={reasonKey}
                          checked={checked}
                          onChange={() => setSelectedReason(reasonKey)}
                          className="h-3.5 w-3.5 accent-rose-600"
                        />
                        <span>{LOSS_REASON_LABELS[reasonKey]}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div>
                <label
                  htmlFor="loss-reason-note"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  รายละเอียดเพิ่มเติม (ไม่บังคับ)
                </label>
                <textarea
                  id="loss-reason-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น คู่แข่งเสนอราคาต่ำกว่า 12% หรือขอเลื่อนเป็นไตรมาสถัดไป..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 px-5 py-3.5">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={!selectedReason}
                className="inline-flex h-9 items-center rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                ยืนยันย้ายเป็นหลุดดีล
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
