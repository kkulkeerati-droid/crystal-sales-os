'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Save,
  ShieldAlert,
  TrendingDown,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { formatPercent, formatThb } from '@/lib/formatters';
import {
  clampDiscountPct,
  type CostOfInactionResult,
  type MarginGuardResult,
} from '@/lib/pricing';

export interface DealIntelligenceCardProps {
  baseValueInput: string;
  onBaseValueChange: (next: string) => void;
  discountInput: string;
  onDiscountChange: (next: string) => void;
  onDiscountBlur: () => void;
  floorInput: string;
  onFloorChange: (next: string) => void;
  guard: MarginGuardResult;
  monthlyLossInput: string;
  onMonthlyLossChange: (next: string) => void;
  coi: CostOfInactionResult;
  onSavePricingToDeal: () => void;
  savedDealPricing: boolean;
}

export function DealIntelligenceCard({
  baseValueInput,
  onBaseValueChange,
  discountInput,
  onDiscountChange,
  onDiscountBlur,
  floorInput,
  onFloorChange,
  guard,
  monthlyLossInput,
  onMonthlyLossChange,
  coi,
  onSavePricingToDeal,
  savedDealPricing,
}: DealIntelligenceCardProps) {
  const [open, setOpen] = useState(true);

  const handleDiscountInputChange = (raw: string) => {
    if (raw === '') {
      onDiscountChange('');
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      onDiscountChange('0');
      return;
    }
    if (parsed < 0) {
      onDiscountChange('0');
      return;
    }
    if (parsed > 100) {
      onDiscountChange('100');
      return;
    }
    onDiscountChange(raw);
  };

  const statusPill =
    guard.level === 'danger'
      ? {
          label: 'ต่ำกว่า Floor',
          cls: 'border-rose-200 bg-rose-50 text-rose-700',
        }
      : guard.level === 'warn'
      ? {
          label: `เตือนส่วนลด ${formatPercent(guard.discountPct, 1)}`,
          cls: 'border-amber-200 bg-amber-50 text-amber-800',
        }
      : {
          label: 'กำไรอยู่ในเกณฑ์',
          cls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Collapsible Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {open ? (
            <ChevronUp
              className="h-4 w-4 shrink-0 text-slate-500"
              strokeWidth={1.75}
            />
          ) : (
            <ChevronDown
              className="h-4 w-4 shrink-0 text-slate-500"
              strokeWidth={1.75}
            />
          )}
          <span className="truncate text-xs font-semibold text-slate-900">
            Deal Intelligence & Margin Guardrail
          </span>
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${statusPill.cls}`}
          >
            {statusPill.label}
          </span>
        </button>

        <HelpTip
          title="Deal Intelligence & Margin Guardrail"
          what="จำลองราคา ส่วนลด และตรวจสอบเพดานราคาขั้นต่ำ (Floor) พร้อมคำนวณความสูญเสียหากลูกค้าชะลอตัดสินใจ"
          when="ใช้ก่อนส่งใบเสนอราคาหรือขณะต่อรองราคากับฝ่ายจัดซื้อ"
          result="แจ้งเตือนสีเหลืองเมื่อลดเกิน 10% และสีแดงเมื่อต่ำกว่า Floor พร้อมข้อเสนอแลกเปลี่ยน (Give-Get) โดยไม่บล็อกการพิมพ์เอกสาร"
        />
      </div>

      {open ? (
        <div className="space-y-4 p-4 sm:p-5">
          {/* Pricing & Floor Inputs */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-1">
                <label
                  htmlFor="proposal-base-value"
                  className="text-[11px] font-medium text-slate-600"
                >
                  ราคา/มูลค่า (บาท)
                </label>
                <HelpTip
                  title="ราคา/มูลค่าตั้งต้น"
                  what="กำหนดมูลค่าหลักของข้อเสนอ (ใช้คำนวณแพ็กเกจมาตรฐาน แนะนำ และองค์กร)"
                  when="ปรับเมื่อต้องการแก้ยอดเสนอราคาให้ตรงกับขอบเขตงานจริงของลูกค้า"
                  result="อัปเดตตัวเลขในใบเสนอราคาด้านขวาแบบเรียลไทม์"
                />
              </div>
              <input
                id="proposal-base-value"
                type="number"
                min={0}
                step={1000}
                value={baseValueInput}
                onChange={(e) => onBaseValueChange(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-1">
                <label
                  htmlFor="proposal-discount-pct"
                  className="text-[11px] font-medium text-slate-600"
                >
                  ส่วนลด %
                </label>
                <HelpTip
                  title="ส่วนลดเปอร์เซ็นต์ (0–100%)"
                  what="ระบุส่วนลดพิเศษที่จะหักออกจากราคาแพ็กเกจที่เลือก ระบบจำกัดค่าให้อยู่ในช่วง 0–100% อัตโนมัติ"
                  when="กรอกเมื่อลูกค้าขอต่อรองราคา (เกณฑ์มาตรฐานไม่เกิน 10%)"
                  result="หากเกิน 10% ระบบจะขึ้นคำเตือนสีเหลืองพร้อมข้อเสนอแลกเปลี่ยน (Give-Get)"
                />
              </div>
              <input
                id="proposal-discount-pct"
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={discountInput}
                onChange={(e) => handleDiscountInputChange(e.target.value)}
                onBlur={() => {
                  const normalized = clampDiscountPct(Number(discountInput));
                  onDiscountChange(String(normalized));
                  onDiscountBlur();
                }}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-1">
                <label
                  htmlFor="proposal-floor-value"
                  className="truncate text-[11px] font-medium text-slate-600"
                >
                  ราคาขั้นต่ำ (Floor)
                </label>
                <HelpTip
                  title="ต้นทุน / ราคาขั้นต่ำ (Floor)"
                  what="เพดานราคาสุทธิต่ำสุดก่อน VAT ที่ธุรกิจรับได้โดยไม่เสียกำไรขั้นต้น"
                  when="กรอกไว้เพื่อป้องกันการให้ส่วนลดจนราคาสุทธิหลุดต้นทุน"
                  result="หากราคาสุทธิหลังลดต่ำกว่า Floor ระบบจะแจ้งเตือนสีแดงทันที"
                />
              </div>
              <input
                id="proposal-floor-value"
                type="number"
                min={0}
                step={1000}
                placeholder="เช่น 120000"
                value={floorInput}
                onChange={(e) => onFloorChange(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Margin Guardrail Status & Give-Get Suggestions */}
          {guard.level === 'ok' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <span>ยอดสุทธิแพ็กเกจหลังส่วนลด (ก่อน VAT):</span>
              <strong className="font-semibold text-slate-900 tabular-nums">
                {formatThb(guard.discountedValue)}
              </strong>
            </div>
          ) : (
            <div
              role="status"
              className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                guard.level === 'danger'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {guard.level === 'danger' ? (
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    strokeWidth={1.75}
                  />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    strokeWidth={1.75}
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {guard.level === 'danger'
                        ? 'แจ้งเตือนราคาต่ำกว่าเพดานขั้นต่ำ (Floor)'
                        : 'แจ้งเตือนส่วนลดเกินเกณฑ์มาตรฐาน 10%'}
                    </span>
                    <span className="font-semibold tabular-nums">
                      สุทธิ: {formatThb(guard.discountedValue)}
                    </span>
                  </div>

                  {guard.messages.map((msg, idx) => (
                    <p key={idx}>{msg}</p>
                  ))}

                  {guard.giveGet.length > 0 ? (
                    <div className="rounded-lg border border-black/10 bg-white/75 p-2.5">
                      <p className="font-semibold">
                        ข้อเสนอแลกเปลี่ยนที่แนะนำ (Give-Get):
                      </p>
                      <ul className="mt-1 space-y-1">
                        {guard.giveGet.map((tip, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          {/* Optional Save Back to CRM Deal */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              บันทึกค่าที่จำลองกลับไปยังข้อมูลดีลใน CRM (ไม่บังคับ)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onSavePricingToDeal}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
              >
                {savedDealPricing ? (
                  <>
                    <Check
                      className="h-3.5 w-3.5 text-emerald-600"
                      strokeWidth={2}
                    />
                    บันทึกลงดีลแล้ว
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
                    บันทึกลงดีล CRM
                  </>
                )}
              </button>
              <HelpTip
                title="บันทึกราคาและส่วนลดลงดีล"
                what="อัปเดตมูลค่าดีล ส่วนลด % และราคาขั้นต่ำ (Floor) กลับไปยังการ์ดดีลในหน้า CRM"
                when="กดเมื่อตกลงตัวเลขชุดนี้กับลูกค้าหรือผู้จัดการทีมขายแล้ว"
                result="ข้อมูลดีลใน Pipeline CRM และตัวเลข Forecast จะอัปเดตตามทันที"
              />
            </div>
          </div>

          {/* Cost of Inaction Calculator */}
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <TrendingDown
                  className="h-3.5 w-3.5 text-blue-600"
                  strokeWidth={1.75}
                />
                <label
                  htmlFor="proposal-monthly-loss"
                  className="text-xs font-semibold text-slate-900"
                >
                  Cost of Inaction (ความสูญเสียต่อเดือนหากยังไม่เริ่ม)
                </label>
              </div>
              <HelpTip
                title="ต้นทุนความเสียโอกาส (Cost of Inaction)"
                what="คำนวณมูลค่าความเสียหายสะสมที่ลูกค้าต้องแบกรับหากชะลอการแก้ปัญหาออกไป 3, 6 และ 12 เดือน"
                when="กรอกตัวเลขประเมินความสูญเสียต่อเดือนจากการคุยรอบ Discovery เพื่อเปรียบเทียบกับราคาแพ็กเกจ"
                result="แสดงตัวเลข 3 / 6 / 12 เดือนทันที และแทรกสรุปเปรียบเทียบลงในใบเสนอราคาเมื่อมากกว่า 0 บาท"
              />
            </div>

            <input
              id="proposal-monthly-loss"
              type="number"
              min={0}
              step={5000}
              placeholder="กรอกความสูญเสียต่อเดือน (บาท) เช่น 45000"
              value={monthlyLossInput}
              onChange={(e) => onMonthlyLossChange(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 tabular-nums focus:border-blue-600 focus:outline-none"
            />

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {(
                [
                  { label: '3 เดือน', amount: coi.month3 },
                  { label: '6 เดือน', amount: coi.month6 },
                  { label: '12 เดือน', amount: coi.month12 },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 text-center"
                >
                  <p className="text-[10.5px] font-medium text-slate-500">
                    {item.label}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-semibold text-slate-900 tabular-nums">
                    {formatThb(item.amount)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
