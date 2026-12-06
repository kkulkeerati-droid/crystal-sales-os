'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Mail,
  MessageSquare,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { useSalesOS } from '@/lib/store';
import type { Deal } from '@/lib/types';
import { STAGE_LABELS, formatThb } from '@/lib/formatters';

type TierKey = 'standard' | 'recommended' | 'enterprise';

interface QuotationTier {
  key: TierKey;
  name: string;
  badge?: string;
  price: number;
  deliverables: string[];
  timeline: string;
}

function buildTiersForDeal(deal: Deal): QuotationTier[] {
  const base = Math.max(49000, deal.value);
  const standardPrice = Math.round((base * 0.72) / 1000) * 1000;
  const recommendedPrice = base;
  const enterprisePrice = Math.round((base * 1.35) / 1000) * 1000;

  return [
    {
      key: 'standard',
      name: 'Standard (Core Acquisition Flow)',
      price: standardPrice,
      timeline: 'พร้อมใช้งานใน 7 วัน',
      deliverables: [
        'ระบบ 7-Stage Pipeline CRM + Cold Email Sequence',
        'Voice-to-MoM 15 วิ + อัปเดต CRM อัตโนมัติ',
        'Master Account Brief + รายงานวิเคราะห์สาเหตุปิดไม่ได้',
      ],
    },
    {
      key: 'recommended',
      name: 'Recommended (Core + Team Training)',
      badge: 'แนะนำ',
      price: recommendedPrice,
      timeline: 'Onboarding 14 วัน + โอน Excel ฟรี 48 ชม.',
      deliverables: [
        'ทุกฟีเจอร์ใน Standard ครบชุดไม่จำกัดรายงาน',
        'Role-Play Studio + Leader Benchmark Video + Product Quiz',
        '1-on-1 Coaching 30-60-90 วัน + ทีม CS ช่วยโอนข้อมูลฟรี 48 ชม.',
      ],
    },
    {
      key: 'enterprise',
      name: 'Enterprise (In-House + Custom Webhook)',
      price: enterprisePrice,
      timeline: 'Dedicated War-Room 30 วัน',
      deliverables: [
        'ทุกฟีเจอร์ใน Recommended + เชื่อม LINE OA / ERP / Sheets API',
        'Dedicated Executive Workshop สำหรับผู้บริหารและทีมขาย',
        'SLA 99.9% + เอกสารรองรับสิทธิ์หักค่าใช้จ่ายอบรม 200%',
      ],
    },
  ];
}

export default function ProposalsPage() {
  const { deals, persona } = useSalesOS();

  const [selectedDealId, setSelectedDealId] = useState<string>(deals[0]?.id ?? '');
  const [selectedTierKey, setSelectedTierKey] = useState<TierKey>('recommended');
  const [showTaxBenefit, setShowTaxBenefit] = useState<boolean>(true);
  const [copiedProposal, setCopiedProposal] = useState(false);

  // Send Companion Message Modal (LINE / Email)
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [msgChannel, setMsgChannel] = useState<'line' | 'email'>('line');
  const [copiedMsg, setCopiedMsg] = useState(false);

  const selectedDeal: Deal = useMemo(
    () => deals.find((d) => d.id === selectedDealId) ?? deals[0],
    [deals, selectedDealId]
  );

  useEffect(() => {
    if (!showMessageModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMessageModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showMessageModal]);

  const tiers = useMemo(
    () => (selectedDeal ? buildTiersForDeal(selectedDeal) : []),
    [selectedDeal]
  );

  const activeTier = useMemo(
    () => tiers.find((t) => t.key === selectedTierKey) ?? tiers[1] ?? tiers[0],
    [tiers, selectedTierKey]
  );

  const financials = useMemo(() => {
    const subtotal = activeTier?.price ?? 0;
    const vat = Math.round(subtotal * 0.07);
    const grandTotal = subtotal + vat;
    // 200% tax deduction for SME corporate tax (20% rate -> 20% extra tax shield)
    const taxSavings = Math.round(subtotal * 0.2);
    const netEffectiveCost = Math.max(0, subtotal - taxSavings);
    // Conservative ROI: recovering 1 deal/month or 35% value uplift -> payback months
    const estimatedMonthlyGain = Math.max(45000, Math.round(subtotal * 0.28));
    const paybackMonths = Math.max(
      1,
      Number((subtotal / estimatedMonthlyGain).toFixed(1))
    );
    return {
      subtotal,
      vat,
      grandTotal,
      taxSavings,
      netEffectiveCost,
      estimatedMonthlyGain,
      paybackMonths,
    };
  }, [activeTier]);

  const senderBrand = persona.companyName.trim() || 'Crystal Sales OS';
  const senderProduct =
    persona.productService.trim() ||
    'แพลตฟอร์ม AI Sales Ops, Smart CRM และระบบพัฒนาทีมขายครบวงจร';
  const quotationNo = `QT-2026-${(selectedDeal?.id || '01').replace(/\D/g, '').padStart(3, '0')}`;

  const copySafe = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  };

  const handleCopyProposal = async () => {
    if (!selectedDeal || !activeTier) return;
    const text = [
      `ข้อเสนอโครงการและใบเสนอราคา (${quotationNo})`,
      `จัดทำโดย: ${senderBrand}`,
      `เรียน: ${selectedDeal.contactName} (${selectedDeal.contactRole}) — ${selectedDeal.company}`,
      ``,
      `1. สรุปผู้บริหาร (Executive Summary)`,
      selectedDeal.preMeetingBrief,
      ``,
      `2. แพ็กเกจที่แนะนำ: ${activeTier.name}`,
      ...activeTier.deliverables.map((d) => `- ${d}`),
      ``,
      `3. สรุปงบประมาณ`,
      `- มูลค่าก่อน VAT: ${formatThb(financials.subtotal)}`,
      `- ภาษีมูลค่าเพิ่ม 7%: ${formatThb(financials.vat)}`,
      `- ยอดรวมสุทธิ: ${formatThb(financials.grandTotal)}`,
      `- คาดการณ์ระยะเวลาคืนทุน (ROI Payback): ~${financials.paybackMonths} เดือน`,
      ``,
      `4. แนวทางลดความเสี่ยงและรับประกันผลลัพธ์`,
      selectedDeal.rebuttal,
    ].join('\n');

    await copySafe(text);
    setCopiedProposal(true);
    window.setTimeout(() => setCopiedProposal(false), 2000);
  };

  const companionMessages = useMemo(() => {
    if (!selectedDeal || !activeTier) {
      return { line: '', email: '' };
    }
    return {
      line: `สวัสดีครับ${selectedDeal.contactName}\n\nขอส่งใบเสนอราคาเลขที่ ${quotationNo} สำหรับ ${selectedDeal.company} (${activeTier.name}) ครับ\n- ยอดรวมก่อน VAT: ${formatThb(financials.subtotal)} (รวม VAT 7%: ${formatThb(financials.grandTotal)})\n- คาดการณ์คืนทุนภายใน ~${financials.paybackMonths} เดือน พร้อมแผน ${activeTier.timeline}\n\nหากต้องการให้ปรับขอบเขตหรือล็อกรอบ Kick-off สัปดาห์หน้า แจ้งกลับมาทางแชทนี้ได้เลยครับ`,
      email: `Subject: ข้อเสนอโครงการและใบเสนอราคา (${quotationNo}) — ${selectedDeal.company}\n\nเรียน ${selectedDeal.contactName} (${selectedDeal.contactRole})\n\nตามที่ได้หารือร่วมกันเกี่ยวกับแนวทางแก้ปัญหาเรื่อง ${selectedDeal.painPoints[0] || 'การบริหาร Pipeline ทีมขาย'} ทาง ${senderBrand} ขอส่งข้อเสนอโครงการพร้อมใบเสนอราคา 3 ทางเลือก (แนะนำแพ็กเกจ ${activeTier.name}) มูลค่า ${formatThb(financials.subtotal)} (ก่อน VAT 7%) มาเพื่อประกอบการพิจารณาครับ\n\nไฮไลต์สำคัญในข้อเสนอนี้:\n- ${activeTier.deliverables[0]}\n- ${activeTier.deliverables[1]}\n- แผนลดความเสี่ยง: ${selectedDeal.rebuttal}\n\nขออนุญาตนัดคุยสรุป 15 นาทีในวันที่ ${selectedDeal.nextFollowUpDate} เพื่อตอบข้อซักถามเพิ่มเติมครับ\n\nขอแสดงความนับถือ\nทีมที่ปรึกษา ${senderBrand}`,
    };
  }, [selectedDeal, activeTier, quotationNo, financials, senderBrand]);

  const handleCopyCompanion = async () => {
    await copySafe(companionMessages[msgChannel]);
    setCopiedMsg(true);
    window.setTimeout(() => setCopiedMsg(false), 1800);
  };

  if (!selectedDeal || !activeTier) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-500">
        ยังไม่มีดีลใน Pipeline CRM กรุณาเพิ่มดีลก่อนสร้าง Proposal
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Deal Room Action Bar (Hidden when Printing) */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[240px] flex-1 sm:flex-none">
            <label htmlFor="proposal-deal-select" className="sr-only">
              เลือกดีลลูกค้า
            </label>
            <select
              id="proposal-deal-select"
              value={selectedDeal.id}
              onChange={(e) => setSelectedDealId(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.company} — {d.contactName} ({formatThb(d.value)})
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={showTaxBenefit}
              onChange={(e) => setShowTaxBenefit(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-blue-600"
            />
            แสดงสิทธิ์หักภาษี 200%
          </label>

          <HelpTip
            title="AI Proposal & Deal Room"
            what="สร้างเอกสารข้อเสนอโครงการ + ใบเสนอราคา 3 แพ็กเกจ คำนวณ VAT 7% และจุดคุ้มทุนอัตโนมัติจากข้อมูลดีลใน CRM"
            when="ใช้ส่งให้ลูกค้าทันทีหลังจบ First Meeting หรือประกอบรอบ Proposal Meeting"
            result="สั่ง Print/PDF ที่จัดหน้าสะอาดไร้เมนูข้าง, คัดลอกข้อความ หรือสร้างข้อความส่ง LINE/Email ได้ในคลิกเดียว"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyProposal()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            {copiedProposal ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                คัดลอกแล้ว
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
                Copy Proposal Text
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowMessageModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100/70"
          >
            <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
            สร้างข้อความส่ง (LINE / Email)
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-3.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
          >
            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
            Print / Export PDF
          </button>
        </div>
      </section>

      {/* Print-Clean Client-Ready B2B Proposal & Quotation Document */}
      <article className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] md:p-8 print:rounded-none print:border-0 print:p-2 print:shadow-none">
        {/* Document Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600">
              <FileText className="h-4 w-4" strokeWidth={1.75} />
              PROPOSAL & TIERED QUOTATION
            </div>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
              {selectedDeal.company}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              เสนอต่อ: {selectedDeal.contactName} ({selectedDeal.contactRole}) ·{' '}
              {selectedDeal.email}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-sm font-semibold text-slate-900">{senderBrand}</p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              เลขที่เอกสาร: {quotationNo}
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              สถานะดีล: {STAGE_LABELS[selectedDeal.stage]} · ยืนราคา 14 วัน
            </p>
          </div>
        </header>

        {/* Executive Summary & Pain Alignment */}
        <section className="grid grid-cols-1 gap-6 border-b border-slate-100 py-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              1. Executive Summary
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              {selectedDeal.preMeetingBrief} ทาง {senderBrand} จึงนำเสนอ{' '}
              {senderProduct} เพื่อยกระดับประสิทธิภาพทีมขายของ{' '}
              {selectedDeal.company} ให้วัดผลได้จริงตั้งแต่เดือนแรก
            </p>
          </div>

          <div className="lg:col-span-5">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              ปัญหาหลักที่โครงการนี้แก้ไข
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
              {selectedDeal.painPoints.map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3-Tier Interactive Quotation */}
        <section className="border-b border-slate-100 py-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              2. ทางเลือกแพ็กเกจ (3-Tier Quotation)
            </h3>
            <span className="text-xs text-slate-400 print:hidden">
              คลิกเลือกแพ็กเกจเพื่อคำนวณยอดด้านล่าง
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {tiers.map((tier) => {
              const isSelected = tier.key === activeTier.key;
              return (
                <button
                  key={tier.key}
                  type="button"
                  onClick={() => setSelectedTierKey(tier.key)}
                  className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/35 ring-1 ring-blue-600/20'
                      : 'border-slate-200/90 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {tier.name}
                      </span>
                      {tier.badge ? (
                        <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {tier.badge}
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {formatThb(tier.price)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      ไม่รวม VAT 7% · {tier.timeline}
                    </p>

                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 text-xs leading-relaxed text-slate-600">
                      {tier.deliverables.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              isSelected ? 'text-blue-600' : 'text-slate-400'
                            }`}
                            strokeWidth={1.75}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Auto-Calculated VAT 7%, ROI Payback & Objection Pre-Emption */}
        <section className="grid grid-cols-1 gap-6 pt-6 lg:grid-cols-12">
          {/* Objection Pre-Emption */}
          <div className="lg:col-span-7">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
              <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                3. การรับประกันผลลัพธ์ & คลายข้อกังวลล่วงหน้า (Objection Pre-Emption)
              </h3>
            </div>
            <p className="mt-2.5 text-xs font-medium text-slate-500">
              ประเด็นสำคัญของ {selectedDeal.company}: {selectedDeal.objection}
            </p>
            <p className="mt-2 rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
              {selectedDeal.rebuttal}
            </p>
            <p className="mt-3 text-xs text-slate-500 tabular-nums">
              คาดการณ์ผลตอบแทนเพิ่มขึ้นเฉลี่ย {formatThb(financials.estimatedMonthlyGain)}/เดือน
              — ระยะเวลาคืนทุน (ROI Payback) ประมาณ{' '}
              <strong className="text-slate-900">{financials.paybackMonths} เดือน</strong>
            </p>
          </div>

          {/* Financial Summary Table */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 lg:col-span-5">
            <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
              สรุปยอดใบเสนอราคา ({activeTier.key.toUpperCase()})
            </h3>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <dt>มูลค่าโครงการก่อน VAT</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {formatThb(financials.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <dt>ภาษีมูลค่าเพิ่ม (VAT 7%)</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {formatThb(financials.vat)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-semibold text-slate-900">
                <dt>ยอดชำระรวมสุทธิ</dt>
                <dd className="text-blue-700 tabular-nums">
                  {formatThb(financials.grandTotal)}
                </dd>
              </div>
              {showTaxBenefit ? (
                <div className="border-t border-slate-200/70 pt-2.5 text-[11px] text-emerald-700">
                  <div className="flex items-center justify-between">
                    <dt>ประหยัดภาษีนิติบุคคล (สิทธิ์หัก 200%)</dt>
                    <dd className="font-semibold tabular-nums">
                      -{formatThb(financials.taxSavings)}
                    </dd>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-slate-700">
                    <dt>ต้นทุนสุทธิหลังหักสิทธิ์ภาษี</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatThb(financials.netEffectiveCost)}
                    </dd>
                  </div>
                </div>
              ) : null}
            </dl>
          </div>
        </section>
      </article>

      {/* Companion Send Message Modal (LINE / Email) */}
      {showMessageModal ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] print:hidden"
            onClick={() => setShowMessageModal(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="ข้อความส่งพร้อมใบเสนอราคา"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
          >
            <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
                <div>
                  <p className="text-[11px] font-medium text-blue-600">
                    Deal Room Companion Copy
                  </p>
                  <h2 className="text-base font-semibold text-slate-900">
                    สร้างข้อความส่งพร้อมใบเสนอราคา ({quotationNo})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMessageModal(false)}
                  aria-label="ปิดหน้าต่างข้อความ"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="px-6 py-5">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMsgChannel('line')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      msgChannel === 'line'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
                    LINE OA / Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setMsgChannel('email')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      msgChannel === 'email'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Email ทางการ
                  </button>
                </div>

                <pre className="mt-4 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-700">
                  {companionMessages[msgChannel]}
                </pre>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200/80 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setShowMessageModal(false)}
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  ปิด
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyCompanion()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs hover:opacity-95"
                >
                  {copiedMsg ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={2} />
                      คัดลอกข้อความแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                      คัดลอกข้อความ ({msgChannel.toUpperCase()})
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
