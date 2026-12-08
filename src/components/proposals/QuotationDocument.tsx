'use client';

import React from 'react';
import {
  CheckCircle2,
  FileText,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import {
  STAGE_LABELS,
  formatPercent,
  formatThaiDate,
  formatThb,
} from '@/lib/formatters';
import type { CostOfInactionResult } from '@/lib/pricing';
import type { AiMode, Deal, IndustryPreset } from '@/lib/types';
import type {
  ProposalFinancials,
  QuotationTier,
  TierKey,
} from './proposalHelpers';

export interface QuotationDocumentProps {
  quotationNo: string;
  issueDate: Date;
  validUntil: string;
  deal: Deal;
  preset: IndustryPreset;
  tiers: QuotationTier[];
  activeTier: QuotationTier;
  recommendedTierKey?: TierKey;
  onSelectTier: (key: TierKey) => void;
  financials: ProposalFinancials;
  showTaxBenefit: boolean;
  executiveSummary: string;
  rebuttalText: string;
  monthlyLoss: number;
  coi: CostOfInactionResult;
  aiSource: AiMode;
}

export function QuotationDocument({
  quotationNo,
  issueDate,
  validUntil,
  deal,
  preset,
  tiers,
  activeTier,
  recommendedTierKey,
  onSelectTier,
  financials,
  showTaxBenefit,
  executiveSummary,
  rebuttalText,
  monthlyLoss,
  coi,
  aiSource,
}: QuotationDocumentProps) {
  const isKieAi = aiSource === 'kie-ai';

  return (
    <>
      {/* Print-clean A4 rule hiding all shell chrome & non-document controls */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          aside,
          header[data-print-hide="true"],
          nav,
          [data-print-hide="true"],
          [data-no-print="true"],
          button[aria-label^="คำอธิบาย:"] {
            display: none !important;
          }
          html,
          body {
            background: #FFFFFF !important;
          }
          #quotation-print-sheet {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: none !important;
          }
        }
      `}</style>

      <article
        id="quotation-print-sheet"
        className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-7 print:rounded-none print:border-0 print:p-0 print:shadow-none"
      >
        {/* Document Header */}
        <div
          role="region"
          aria-label="ส่วนหัวใบเสนอราคา"
          className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                <FileText className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                ใบเสนอราคา & ข้อเสนอโครงการ · {preset.label}
              </span>

              <span
                data-no-print="true"
                className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                  isKieAi
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {isKieAi ? 'AI (Kie.ai)' : 'Smart Template'}
              </span>
            </div>

            <h2 className="mt-2 break-words text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
              {deal.company}
            </h2>
            <p className="mt-1 break-words text-xs text-slate-600">
              เสนอต่อ: {deal.contactName} ({deal.contactRole}) · {deal.email}
            </p>
          </div>

          <div className="shrink-0 text-left sm:text-right">
            <p className="text-sm font-semibold text-slate-900">
              {financials.brand}
            </p>
            <div className="mt-1 flex items-center gap-1.5 sm:justify-end">
              <p
                suppressHydrationWarning
                className="text-xs font-semibold text-slate-800 tabular-nums"
              >
                เลขที่: {quotationNo}
              </p>
              <HelpTip
                title="รูปแบบเลขที่เอกสารและวันที่"
                what="เลขที่ใบเสนอราคาใช้ปี ค.ศ. ปัจจุบัน (QT-YYYY-NNNN) ตามมาตรฐานระบบบัญชีสากล ส่วนวันที่ในหน้าจอแสดงเป็นปี พ.ศ. ไทย"
                when="อัปเดตอัตโนมัติตามปีปฏิทินปัจจุบันและลำดับดีลที่เลือก"
                result="ได้เลขที่เอกสารมาตรฐานสากลพร้อมวันที่ พ.ศ. ที่อ่านเข้าใจง่ายสำหรับลูกค้าในไทย"
              />
            </div>
            <p
              suppressHydrationWarning
              className="mt-0.5 text-xs text-slate-500 tabular-nums"
            >
              วันที่ออก: {formatThaiDate(issueDate)}
            </p>
            <p
              suppressHydrationWarning
              className="text-xs text-slate-600 tabular-nums"
            >
              ใช้ได้ถึง: {formatThaiDate(validUntil)} · สถานะ:{' '}
              {STAGE_LABELS[deal.stage]}
            </p>
          </div>
        </div>

        {/* Section 1: Executive Summary & Pain Alignment */}
        <section className="grid grid-cols-1 gap-5 border-b border-slate-100 py-5 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              1. บทสรุปผู้บริหาร (Executive Summary)
            </h3>
            <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">
              {executiveSummary}
            </p>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              ประเด็นปัญหาหลักที่โครงการนี้แก้ไข
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
              {deal.painPoints.map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                  <span className="min-w-0 break-words">{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 2: 3-Tier Interactive Quotation */}
        <section className="border-b border-slate-100 py-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              2. ทางเลือกแพ็กเกจ (3-Tier Quotation)
            </h3>
            <span
              data-no-print="true"
              className="text-[11px] text-slate-500 print:hidden"
            >
              คลิกเลือกแพ็กเกจเพื่อคำนวณยอดสรุปด้านล่าง
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-3 print:grid-cols-3">
            {tiers.map((tier) => {
              const isSelected = tier.key === activeTier.key;
              return (
                <button
                  key={tier.key}
                  type="button"
                  onClick={() => onSelectTier(tier.key)}
                  className={`flex min-w-0 flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    {recommendedTierKey === tier.key || tier.badge ? (
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        {recommendedTierKey === tier.key ? (
                          <span
                            data-no-print="true"
                            className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 print:hidden"
                          >
                            A3 แนะนำ
                          </span>
                        ) : null}
                        {tier.badge ? (
                          <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            {tier.badge}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <div className="mb-2 h-[20px]" aria-hidden="true" />
                    )}
                    <div className="text-[13px] font-semibold leading-snug text-slate-900">
                      {tier.name}
                    </div>

                    <p className="mt-2.5 text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {formatThb(tier.price)}
                    </p>
                    <p className="mt-0.5 break-words text-[11px] text-slate-500">
                      {financials.isVatExempt ? 'ยกเว้น VAT 7%' : 'ก่อน VAT 7%'}{' '}
                      · {tier.timeline}
                    </p>

                    <ul className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                      {tier.deliverables.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              isSelected ? 'text-blue-600' : 'text-slate-400'
                            }`}
                            strokeWidth={1.75}
                          />
                          <span className="min-w-0 break-words">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional Cost of Inaction Strip when monthlyLoss > 0 */}
        {monthlyLoss > 0 ? (
          <section className="border-b border-slate-100 py-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <TrendingDown
                  className="h-4 w-4 shrink-0 text-blue-600"
                  strokeWidth={1.75}
                />
                <span>
                  เปรียบเทียบต้นทุนความเสียโอกาสหากชะลอโครงการ (ประเมิน{' '}
                  {formatThb(monthlyLoss)} / เดือน)
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <p className="text-[11px] text-slate-500">ชะลอ 3 เดือน</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums">
                    {formatThb(coi.month3)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <p className="text-[11px] text-slate-500">ชะลอ 6 เดือน</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums">
                    {formatThb(coi.month6)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <p className="text-[11px] text-slate-500">ชะลอ 12 เดือน</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums">
                    {formatThb(coi.month12)}
                  </p>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* Section 3: Objection Pre-Emption & Financial Summary */}
        <section className="grid grid-cols-1 gap-5 pt-5 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <div className="flex items-center gap-1.5">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-blue-600"
                strokeWidth={1.75}
              />
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                3. การรับประกันผลลัพธ์ & คลายข้อกังวลล่วงหน้า
              </h3>
            </div>
            <p className="mt-2 break-words text-xs font-medium text-slate-500">
              ประเด็นสำคัญของ {deal.company}: {deal.objection}
            </p>
            <p className="mt-2 break-words rounded-xl bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700">
              {rebuttalText}
            </p>
            <p className="mt-2.5 text-xs text-slate-500 tabular-nums">
              {preset.coldEmail.roiMetricText}
            </p>
            <p className="mt-1.5 text-xs text-slate-700">
              <strong className="font-semibold text-slate-900">
                เงื่อนไขชำระเงิน:
              </strong>{' '}
              {preset.paymentTerms}
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 lg:col-span-5">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              สรุปยอดใบเสนอราคา ({activeTier.key.toUpperCase()})
            </h3>
            <dl className="mt-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <dt>ราคาแพ็กเกจ</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {formatThb(financials.listPrice)}
                </dd>
              </div>

              {financials.discountPct > 0 ? (
                <div className="flex items-center justify-between gap-2 text-amber-800">
                  <dt className="tabular-nums">
                    ส่วนลดพิเศษ ({formatPercent(financials.discountPct, 2)})
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    -{formatThb(financials.discountAmount)}
                  </dd>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2 text-slate-600">
                <dt>มูลค่าสุทธิก่อนภาษี</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {formatThb(financials.subtotal)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2 text-slate-600">
                <dt>ภาษีมูลค่าเพิ่ม (VAT 7%)</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {financials.isVatExempt
                    ? 'ยกเว้น VAT'
                    : formatThb(financials.vat)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-sm font-semibold text-slate-900">
                <dt>
                  {financials.isVatExempt
                    ? 'ยอดตามข้อเสนอสุทธิ'
                    : 'ยอดรวมภาษีมูลค่าเพิ่ม'}
                </dt>
                <dd className="text-blue-700 tabular-nums">
                  {formatThb(financials.grandTotal)}
                </dd>
              </div>

              {showTaxBenefit ? (
                <div className="border-t border-slate-200/80 pt-2.5 text-[11px] text-emerald-700">
                  {financials.adjustmentAmount > 0 ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="min-w-0 break-words">
                          {financials.adjustmentLabel}
                        </dt>
                        <dd className="shrink-0 font-semibold tabular-nums">
                          -{formatThb(financials.adjustmentAmount)}
                        </dd>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-slate-800">
                        <dt className="min-w-0 break-words">
                          {financials.netLabel}
                        </dt>
                        <dd className="shrink-0 font-semibold tabular-nums">
                          {formatThb(financials.netAmount)}
                        </dd>
                      </div>
                    </>
                  ) : null}
                  <p className="mt-1.5 leading-relaxed text-slate-600">
                    {preset.taxNote}
                  </p>
                </div>
              ) : null}
            </dl>
          </div>
        </section>

        {/* A4 2-Column Signature Block (Visible in preview & print-ready) */}
        <footer className="mt-7 border-t border-slate-200 pt-6 break-inside-avoid">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 print:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4 text-center">
              <p className="text-xs font-semibold text-slate-900">
                ในนามผู้เสนอราคา ({financials.brand})
              </p>
              <div className="mx-auto mt-10 w-48 border-b border-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-700">
                ผู้เสนอราคา / ผู้มีอำนาจลงนาม
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500">
                วันที่ ____ / ____ / ________
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 text-center">
              <p className="text-xs font-semibold text-slate-900">
                ในนามลูกค้าอนุมัติสั่งซื้อ ({deal.company})
              </p>
              <div className="mx-auto mt-10 w-48 border-b border-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-700">
                ลูกค้าอนุมัติสั่งซื้อ ({deal.contactName})
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500">
                วันที่ ____ / ____ / ________
              </p>
            </div>
          </div>
        </footer>
      </article>
    </>
  );
}
