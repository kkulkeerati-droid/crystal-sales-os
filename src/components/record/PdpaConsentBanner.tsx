'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';

export interface PdpaConsentBannerProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function PdpaConsentBanner({
  checked,
  onChange,
}: PdpaConsentBannerProps) {
  return (
    <section
      aria-label="การยืนยันความยินยอม PDPA"
      className={`rounded-2xl border p-4 transition-colors ${
        checked
          ? 'border-blue-200 bg-blue-50/50'
          : 'border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <label className="flex min-w-0 cursor-pointer items-start gap-3">
          <input
            id="pdpa-audio-consent"
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          />
          <span className="min-w-0 text-xs leading-relaxed text-slate-700">
            <strong className="font-semibold text-slate-900">
              ความยินยอม PDPA ก่อนใช้เสียง:{' '}
            </strong>
            ก่อนบันทึกหรืออัปโหลดเสียง กรุณาแจ้งและได้รับความยินยอมจากผู้ร่วมสนทนาตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (PDPA)
          </span>
        </label>

        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              checked
                ? 'border-blue-200 bg-white text-blue-700'
                : 'border-slate-200 bg-slate-100 text-slate-600'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            {checked ? 'ยืนยันความยินยอมแล้ว' : 'ติ๊กก่อนใช้ไฟล์เสียง/ไมค์'}
          </span>

          <HelpTip
            title="ความยินยอมตาม พ.ร.บ. PDPA"
            what="ยืนยันว่าได้แจ้งและขอความยินยอมจากคู่สนทนาก่อนบันทึกหรืออัปโหลดเสียงประชุม"
            when="ต้องติ๊กทุกครั้งก่อนกดปุ่มอัปโหลดไฟล์เสียงหรือเริ่มใช้ไมค์สด (แท็บวางข้อความใช้งานได้ทันที)"
            result="ปลดล็อกปุ่มเลือกไฟล์เสียงและปุ่มเริ่มบันทึกไมค์สดในเซสชันนี้"
          />
        </div>
      </div>
    </section>
  );
}
