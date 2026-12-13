'use client';

import React from 'react';
import { Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { useSalesOS } from '@/lib/store';
import type { ClientIntel } from '@/lib/v3/intel';

interface Props {
  intel: ClientIntel | null;
  loading: boolean;
  error: string | null;
  needsPastedText?: boolean;
  pastedPageText?: string;
  onPastedPageTextChange?: (val: string) => void;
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

export function ClientIntelCard({
  intel,
  loading,
  error,
  needsPastedText = false,
  pastedPageText = '',
  onPastedPageTextChange,
  onGenerate,
}: Props) {
  const { t } = useSalesOS();

  const badgeTone =
    intel?.source === 'live-ai' || intel?.source === 'pasted-ai'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : intel?.source === 'live-scrape'
      ? 'border-blue-200 bg-blue-50 text-blue-800'
      : 'border-amber-200 bg-amber-50 text-amber-800';

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AgentBadge agent="A2" />
          <h2 className="text-sm font-semibold text-slate-900">Client Intel (Live Scrape + AI)</h2>
          <HelpTip
            title="ดึงข้อมูลหน้าเว็บ / เพจลูกค้าจริง (A2)"
            what="ดึงเนื้อหาจากเว็บไซต์ลูกค้าผ่านเซิร์ฟเวอร์อย่างปลอดภัย (SSRF-protected) แล้วใช้ AI วิเคราะห์สินค้า ราคา จุดขาย และมุมเจาะขายโดยเชื่อมกับ Pain Points จาก A4"
            when="กดก่อนเข้าพบลูกค้า หรือวางข้อความจากเพจกรณีเพจโซเชียลติดหน้าล็อกอิน"
            result="ได้การ์ดสรุป Client Intel จริงพร้อมป้ายระบุแหล่งที่มาอย่างซื่อสัตย์"
          />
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
          {pastedPageText.trim().length >= 20
            ? 'วิเคราะห์จากข้อความที่วาง'
            : intel
            ? t('a2.regenerate')
            : t('a2.generate')}
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      ) : null}

      {needsPastedText || pastedPageText.length > 0 ? (
        <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3">
          <label className="block text-xs font-semibold text-slate-800">
            วางข้อความ / โพสต์ / รายละเอียดจากเพจลูกค้า (กรณีเพจติด Login Wall)
          </label>
          <textarea
            rows={3}
            value={pastedPageText}
            onChange={(e) => onPastedPageTextChange?.(e.target.value)}
            placeholder="คัดลอกข้อความหน้าเกี่ยวกับเรา โพสต์สินค้า หรือโปรโมชันจาก Facebook/IG มาวางที่นี่ แล้วกดปุ่มวิเคราะห์ด้านบน..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          />
        </div>
      ) : null}

      {intel ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}
            >
              {intel.sourceLabel}
            </span>
            <span className="truncate text-[11px] text-slate-400">{intel.fanpageUrl}</span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Block title={t('a2.products')} items={intel.products} />
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                {t('a2.price')}
              </p>
              <p className="text-sm font-semibold text-slate-900 tabular-nums">{intel.priceRange}</p>
            </div>
            <Block title={t('a2.selling')} items={intel.sellingPoints} />
            <Block title={t('a2.insights')} items={intel.insights} />
          </div>
        </>
      ) : (
        <p className="text-xs leading-relaxed text-slate-500">
          {loading ? 'กำลังดึงข้อมูลและวิเคราะห์ด้วย AI...' : t('a2.generate') + ': ' + t('a2.fanpage')}
        </p>
      )}
    </section>
  );
}
