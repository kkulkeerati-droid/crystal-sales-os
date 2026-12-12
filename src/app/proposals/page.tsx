'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Mail,
  MessageSquare,
  Printer,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { AgentHeader, StateBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { DealIntelligenceCard } from '@/components/proposals/DealIntelligenceCard';
import { QuotationDocument } from '@/components/proposals/QuotationDocument';
import {
  buildCompanionMessages,
  buildProposalMarkdown,
  buildTiersForBaseValue,
  computeProposalFinancials,
  type TierKey,
} from '@/components/proposals/proposalHelpers';
import { matchProductsAndCaseStudies } from '@/lib/agents/matcher';
import {
  downloadTextFile,
  formatThaiDate,
  formatThb,
} from '@/lib/formatters';
import { sendKieChat } from '@/lib/kieClient';
import {
  calculateCostOfInaction,
  clampDiscountPct,
  defaultValidUntil,
  formatQuoteNo,
  marginGuard,
} from '@/lib/pricing';
import { useSalesOS } from '@/lib/store';
import { AutoMatchPanel } from '@/components/v3/AutoMatchPanel';
import type { AiMode, Deal } from '@/lib/types';

export default function ProposalsPage() {
  const {
    hydrated,
    deals,
    persona,
    activePreset,
    knowledge,
    updateDeal,
    assignDealQuoteNo,
    setOpenDrawer,
    kieSettings,
  } = useSalesOS();

  const [selectedDealId, setSelectedDealId] = useState<string>(
    deals[0]?.id ?? ''
  );
  const [selectedTierKey, setSelectedTierKey] =
    useState<TierKey>('recommended');
  const [showTaxBenefit, setShowTaxBenefit] = useState<boolean>(true);

  // Dynamic document dates (zero hardcoded years; synced cleanly on mount)
  const [docDate, setDocDate] = useState<Date>(() => new Date());
  const [validUntil, setValidUntil] = useState<string>(() =>
    defaultValidUntil(new Date(), 30)
  );
  const validUntilEditedRef = useRef(false);

  // Deal Intelligence & Cost of Inaction inputs
  const [baseValueInput, setBaseValueInput] = useState<string>('');
  const [discountInput, setDiscountInput] = useState<string>('0');
  const [floorInput, setFloorInput] = useState<string>('');
  const [monthlyLossInput, setMonthlyLossInput] = useState<string>('');
  const [savedDealPricing, setSavedDealPricing] = useState(false);

  // Honest AI source state for proposal narrative
  const [proposalAiSource, setProposalAiSource] =
    useState<AiMode>('smart-template');
  const [customSummary, setCustomSummary] = useState<string | null>(null);
  const [customRebuttal, setCustomRebuttal] = useState<string | null>(null);
  const [aiPolishing, setAiPolishing] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  // Copy & Companion Modal state
  const [copiedProposal, setCopiedProposal] = useState(false);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [msgChannel, setMsgChannel] = useState<'line' | 'email'>('line');
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Sync current calendar date & optional ?dealId= shortcut from /record on mount
  useEffect(() => {
    const now = new Date();
    setDocDate(now);
    if (!validUntilEditedRef.current) {
      setValidUntil(defaultValidUntil(now, 30));
    }

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const queryDealId = params.get('dealId');
      if (queryDealId && deals.some((d) => d.id === queryDealId)) {
        setSelectedDealId(queryDealId);
      }
    }
  }, [deals]);

  const selectedDeal: Deal | undefined = useMemo(
    () => deals.find((d) => d.id === selectedDealId) ?? deals[0],
    [deals, selectedDealId]
  );

  const lastSyncedDealIdRef = useRef<string | null>(null);

  // Sync Deal Intelligence fields whenever selected deal changes
  useEffect(() => {
    if (!selectedDeal) return;
    if (lastSyncedDealIdRef.current === selectedDeal.id) return;
    lastSyncedDealIdRef.current = selectedDeal.id;

    const initialValue =
      typeof selectedDeal.value === 'number' &&
      Number.isFinite(selectedDeal.value) &&
      selectedDeal.value >= 0
        ? selectedDeal.value
        : activePreset.defaultDealValue;

    setBaseValueInput(String(initialValue));
    setDiscountInput(String(clampDiscountPct(selectedDeal.discountPct ?? 0)));
    setFloorInput(
      typeof selectedDeal.floorValue === 'number' &&
        Number.isFinite(selectedDeal.floorValue) &&
        selectedDeal.floorValue > 0
        ? String(selectedDeal.floorValue)
        : ''
    );
    setSavedDealPricing(false);
    setProposalAiSource('smart-template');
    setCustomSummary(null);
    setCustomRebuttal(null);
    setAiNotice(null);
  }, [selectedDeal, activePreset.defaultDealValue]);

  useEffect(() => {
    if (!showMessageModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMessageModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showMessageModal]);

  const safeBaseValue = useMemo(() => {
    const parsed = Number(baseValueInput);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return parsed;
  }, [baseValueInput]);

  const clampedDiscountPct = useMemo(() => {
    if (discountInput.trim() === '') return 0;
    return clampDiscountPct(Number(discountInput));
  }, [discountInput]);

  const parsedFloor = useMemo(() => {
    if (floorInput.trim() === '') return undefined;
    const num = Number(floorInput);
    return Number.isFinite(num) && num > 0 ? num : undefined;
  }, [floorInput]);

  const parsedMonthlyLoss = useMemo(() => {
    if (monthlyLossInput.trim() === '') return 0;
    const num = Number(monthlyLossInput);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [monthlyLossInput]);

  const a3Match = useMemo(
    () =>
      matchProductsAndCaseStudies({
        painPoints: selectedDeal?.painPoints ?? [],
        deal: selectedDeal,
        persona,
        preset: activePreset,
        knowledge,
      }),
    [selectedDeal, persona, activePreset, knowledge]
  );

  const tiers = useMemo(
    () => buildTiersForBaseValue(safeBaseValue, activePreset),
    [safeBaseValue, activePreset]
  );

  const activeTier = useMemo(
    () =>
      tiers.find((t) => t.key === selectedTierKey) ?? tiers[1] ?? tiers[0],
    [tiers, selectedTierKey]
  );

  const guard = useMemo(
    () =>
      marginGuard({
        value: activeTier?.price ?? safeBaseValue,
        discountPct: clampedDiscountPct,
        floor: parsedFloor,
      }),
    [activeTier?.price, safeBaseValue, clampedDiscountPct, parsedFloor]
  );

  const coi = useMemo(
    () => calculateCostOfInaction(parsedMonthlyLoss),
    [parsedMonthlyLoss]
  );

  const financials = useMemo(
    () =>
      computeProposalFinancials(
        guard,
        activeTier?.price ?? 0,
        activePreset,
        persona
      ),
    [guard, activeTier?.price, activePreset, persona]
  );

  useEffect(() => {
    if (!hydrated || !selectedDeal || selectedDeal.quoteNo) return;
    assignDealQuoteNo(selectedDeal.id, docDate);
  }, [hydrated, selectedDeal, docDate, assignDealQuoteNo]);

  const quotationNo = useMemo(
    () => selectedDeal?.quoteNo || formatQuoteNo(docDate, 1),
    [selectedDeal?.quoteNo, docDate]
  );

  const templateSummary = useMemo(() => {
    if (!selectedDeal) return '';
    return `${selectedDeal.preMeetingBrief} ทาง ${financials.brand} จึงขอเสนอ ${financials.product} เพื่อช่วยแก้ไขประเด็นสำคัญของ ${selectedDeal.company} ให้เห็นผลลัพธ์ที่วัดผลได้จริงตั้งแต่ระยะเริ่มต้น`;
  }, [selectedDeal, financials.brand, financials.product]);

  const executiveSummary = customSummary ?? templateSummary;
  const rebuttalText = customRebuttal ?? (selectedDeal?.rebuttal || '');

  const markdownContent = useMemo(() => {
    if (!selectedDeal || !activeTier) return '';
    return buildProposalMarkdown({
      quotationNo,
      issueDate: docDate,
      validUntil,
      deal: selectedDeal,
      preset: activePreset,
      activeTier,
      financials,
      executiveSummary,
      rebuttalText,
      monthlyLoss: parsedMonthlyLoss,
      coi,
      showTaxBenefit,
      aiSource: proposalAiSource,
    });
  }, [
    selectedDeal,
    activeTier,
    quotationNo,
    docDate,
    validUntil,
    activePreset,
    financials,
    executiveSummary,
    rebuttalText,
    parsedMonthlyLoss,
    coi,
    showTaxBenefit,
    proposalAiSource,
  ]);

  const companionMessages = useMemo(() => {
    if (!selectedDeal || !activeTier) return { line: '', email: '' };
    return buildCompanionMessages({
      quotationNo,
      validUntil,
      deal: selectedDeal,
      preset: activePreset,
      activeTier,
      financials,
      rebuttalText,
    });
  }, [
    selectedDeal,
    activeTier,
    quotationNo,
    validUntil,
    activePreset,
    financials,
    rebuttalText,
  ]);

  const copySafe = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  };

  const handleSavePricingToDeal = () => {
    if (!selectedDeal) return;
    updateDeal(selectedDeal.id, {
      value: safeBaseValue,
      discountPct: clampedDiscountPct,
      floorValue: parsedFloor,
    });
    setSavedDealPricing(true);
    window.setTimeout(() => setSavedDealPricing(false), 2000);
  };

  const handleExportMarkdown = () => {
    if (!markdownContent) return;
    downloadTextFile(
      `${quotationNo}.md`,
      markdownContent,
      'text/markdown;charset=utf-8'
    );
  };

  const handleCopyProposal = async () => {
    if (!markdownContent) return;
    await copySafe(markdownContent);
    setCopiedProposal(true);
    window.setTimeout(() => setCopiedProposal(false), 2000);
  };

  const handleCopyCompanion = async () => {
    await copySafe(companionMessages[msgChannel]);
    setCopiedMsg(true);
    window.setTimeout(() => setCopiedMsg(false), 1800);
  };

  const handlePolishWithAi = async () => {
    if (!selectedDeal || !activeTier) return;
    setAiPolishing(true);
    setAiNotice(null);

    const res = await sendKieChat(
      kieSettings,
      [
        {
          role: 'system',
          content:
            'คุณคือที่ปรึกษาการขาย B2B ภาษาไทย ตอบกลับเป็น JSON เท่านั้นในรูปแบบ {"executiveSummary":"...","rebuttal":"..."} กระชับ น่าเชื่อถือ ไม่อวดอ้างเกินจริง',
        },
        {
          role: 'user',
          content: `ผู้ขาย: ${financials.brand} (${financials.product})\nลูกค้า: ${selectedDeal.company} (${selectedDeal.contactName})\nแพ็กเกจ: ${activeTier.name} (${formatThb(financials.subtotal)})\nปัญหาลูกค้า: ${selectedDeal.painPoints.join(', ')}\nข้อกังวล: ${selectedDeal.objection}`,
        },
      ],
      360
    );

    setAiPolishing(false);

    if (res.ok && res.aiSource === 'kie-ai') {
      const start = res.content.indexOf('{');
      const end = res.content.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          const parsed = JSON.parse(res.content.slice(start, end + 1)) as {
            executiveSummary?: string;
            rebuttal?: string;
          };
          if (parsed.executiveSummary?.trim()) {
            setCustomSummary(parsed.executiveSummary.trim());
            if (parsed.rebuttal?.trim()) {
              setCustomRebuttal(parsed.rebuttal.trim());
            }
            setProposalAiSource('kie-ai');
            return;
          }
        } catch {
          // Fall through to honest Smart Template fallback below
        }
      }
    }

    // Honest fallback: keep Smart Template badge whenever Kie is unavailable or fails
    setProposalAiSource('smart-template');
    setCustomSummary(null);
    setCustomRebuttal(null);
    setAiNotice(
      res.error ||
        'ยังไม่ได้ตั้งค่าคีย์หรือเชื่อมต่อ Kie.ai ไม่สำเร็จ ระบบจึงคงเนื้อหาจาก Smart Template ตามจริง'
    );
  };

  const handleResetTemplateText = () => {
    setProposalAiSource('smart-template');
    setCustomSummary(null);
    setCustomRebuttal(null);
    setAiNotice(null);
  };

  if (!selectedDeal || !activeTier) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-blue-600">
          <FileText className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-900">
          ยังไม่มีดีลใน Pipeline CRM สำหรับสร้างใบเสนอราคา
        </p>
        <p className="mt-1 text-xs text-slate-500">
          กรุณาเพิ่มดีลในหน้า CRM หรือสร้างจากหน้าบันทึกการประชุมก่อนออกเอกสาร
        </p>
        <div className="mt-4">
          <Link
            href="/crm"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            ไปที่หน้า CRM
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      {/* 2-Column Layout on md+ (Left: Controls, Right: Quotation Preview), Stacked on <md */}
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-12">
        {/* LEFT COLUMN: Controls, Deal Intelligence, Export Actions (Hidden in Print) */}
        <div
          data-no-print="true"
          className="min-w-0 space-y-4 md:col-span-5 print:hidden"
        >
          {/* A3 Zero-input Auto-Match + Self-Learning */}
          <AutoMatchPanel dealId={selectedDeal.id} />

          {/* Card 1: Deal Selection, Dynamic Quote No & Valid Until */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900">
                ข้อมูลเอกสาร & เลือกดีลลูกค้า
              </h2>
              <HelpTip
                title="ตั้งค่าใบเสนอราคา"
                what="เลือกดีลลูกค้าจาก CRM กำหนดวันหมดอายุใบเสนอราคา และเปิด/ปิดรายละเอียดภาษีตามกลุ่มธุรกิจ"
                when="ตั้งค่าก่อนตรวจสอบพรีวิวใบเสนอราคาทางด้านขวา"
                result="อัปเดตชื่อลูกค้า เลขที่เอกสาร และเงื่อนไขภาษีในพรีวิวและไฟล์ส่งออกทันที"
              />
            </div>

            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="proposal-deal-select"
                  className="mb-1 block text-[11px] font-medium text-slate-600"
                >
                  ดีลจาก Pipeline CRM
                </label>
                <select
                  id="proposal-deal-select"
                  value={selectedDeal.id}
                  onChange={(e) => setSelectedDealId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.company} — {d.contactName} ({formatThb(d.value)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-slate-600">
                      เลขที่ใบเสนอราคา
                    </span>
                    <HelpTip
                      title="เลขที่เอกสาร (ค.ศ.) vs วันที่แสดงผล (พ.ศ.)"
                      what="เลขที่ใบเสนอราคาใช้ปี ค.ศ. ปัจจุบัน (QT-YYYY-NNNN) ตามมาตรฐานบัญชีสากล ส่วนวันที่ในหน้าจอแสดงเป็นปี พ.ศ."
                      when="สร้างอัตโนมัติตามปีปฏิทินจริงและลำดับดีล โดยไม่มีการล็อกปีตายตัว"
                      result="ป้องกันเลขที่เอกสารผิดปีเมื่อข้ามปีใหม่ และแสดงวันที่ พ.ศ. ให้อ่านเข้าใจง่าย"
                    />
                  </div>
                  <div
                    suppressHydrationWarning
                    className="flex h-9 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 tabular-nums"
                  >
                    {quotationNo}
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <label
                      htmlFor="proposal-valid-until"
                      className="text-[11px] font-medium text-slate-600"
                    >
                      ใช้ได้ถึง (Valid Until)
                    </label>
                    <HelpTip
                      title="วันหมดอายุใบเสนอราคา (ใช้ได้ถึง)"
                      what="กำหนดวันสิ้นสุดการยืนราคาของข้อเสนอนี้ (ค่าเริ่มต้นคือวันนี้ + 30 วัน)"
                      when="ปรับลดหรือขยายวันยืนราคาตามเงื่อนไขโปรโมชันหรือรอบอนุมัติของลูกค้า"
                      result="แสดงเป็นวันที่ พ.ศ. ไทยในหัวใบเสนอราคาและในไฟล์ส่งออก .md"
                    />
                  </div>
                  <input
                    id="proposal-valid-until"
                    type="date"
                    value={validUntil}
                    onChange={(e) => {
                      validUntilEditedRef.current = true;
                      setValidUntil(e.target.value);
                    }}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                  <p
                    suppressHydrationWarning
                    className="mt-1 text-[11px] text-slate-500 tabular-nums"
                  >
                    แสดงในเอกสาร: {formatThaiDate(validUntil)}
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showTaxBenefit}
                  onChange={(e) => setShowTaxBenefit(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                />
                <span>แสดงรายละเอียดภาษี ({activePreset.taxBadge})</span>
              </label>
            </div>
          </section>

          {/* Card 2: Collapsible Deal Intelligence & Cost of Inaction */}
          <DealIntelligenceCard
            baseValueInput={baseValueInput}
            onBaseValueChange={setBaseValueInput}
            discountInput={discountInput}
            onDiscountChange={setDiscountInput}
            onDiscountBlur={() => {}}
            floorInput={floorInput}
            onFloorChange={setFloorInput}
            guard={guard}
            monthlyLossInput={monthlyLossInput}
            onMonthlyLossChange={setMonthlyLossInput}
            coi={coi}
            onSavePricingToDeal={handleSavePricingToDeal}
            savedDealPricing={savedDealPricing}
          />

          {/* Card 3: AI Source Control & Export / Print A4 */}
          <section className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-semibold text-slate-900">
                  ส่งออกเอกสาร & เนื้อหาข้อเสนอ
                </h2>
                <HelpTip
                  title="แหล่งสร้างเนื้อหาและการส่งออก"
                  what="ระบุแหล่งที่มาของบทสรุปในเอกสาร (Smart Template หรือ AI (Kie.ai)) พร้อมปุ่มพิมพ์ A4 และส่งออกไฟล์ Markdown"
                  when="ใช้เมื่อตรวจสอบตัวเลขและแพ็กเกจครบถ้วนพร้อมส่งให้ลูกค้า"
                  result="พิมพ์ A4 จะซ่อนแถบเมนูทั้งหมดและแสดงเฉพาะใบเสนอราคาพร้อมช่องลงนาม 2 ฝ่าย"
                />
              </div>

              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                  proposalAiSource === 'kie-ai'
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {proposalAiSource === 'kie-ai'
                  ? 'AI (Kie.ai)'
                  : 'Smart Template'}
              </span>
            </div>

            {aiNotice ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-800">
                {aiNotice}
              </div>
            ) : null}

            {/* Primary Export Buttons: พิมพ์ A4 & ส่งออก .md */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <Printer className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>พิมพ์ A4</span>
                </button>
                <HelpTip
                  title="พิมพ์ A4 / บันทึกเป็น PDF"
                  what="เปิดหน้าต่างพิมพ์เอกสารขนาด A4 โดยซ่อนเมนูและแผงควบคุมทั้งหมดอัตโนมัติ"
                  when="กดเมื่อต้องการพิมพ์กระดาษ A4 หรือเลือก Save as PDF ส่งให้ลูกค้าลงนาม"
                  result="ได้เอกสารใบเสนอราคาพร้อมช่องลายเซ็นผู้เสนอราคาและลูกค้าอนุมัติสั่งซื้อครบถ้วน"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
                >
                  <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>ส่งออก .md</span>
                </button>
                <HelpTip
                  title="ส่งออกไฟล์ Markdown (.md)"
                  what="ดาวน์โหลดใบเสนอราคาเป็นไฟล์ข้อความ .md ที่มีรายละเอียดราคา ภาษี และช่องลงนามครบ"
                  when="ใช้เมื่อต้องการนำเนื้อหาไปจัดหน้าต่อใน Notion, Google Docs หรือเก็บเข้าแฟ้มงาน"
                  result={`ดาวน์โหลดไฟล์ ${quotationNo}.md ลงเครื่องทันที`}
                />
              </div>
            </div>

            {/* Secondary Actions: AI Polish, Copy Text, LINE/Email Companion */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={aiPolishing}
                onClick={() => void handlePolishWithAi()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 disabled:opacity-50"
              >
                {aiPolishing ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-blue-600"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Sparkles
                    className="h-3.5 w-3.5 text-blue-600"
                    strokeWidth={1.75}
                  />
                )}
                ปรับสำนวนด้วย AI
              </button>

              {proposalAiSource === 'kie-ai' ? (
                <button
                  type="button"
                  onClick={handleResetTemplateText}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  คืนค่า Template
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void handleCopyProposal()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                {copiedProposal ? (
                  <>
                    <Check
                      className="h-3.5 w-3.5 text-emerald-600"
                      strokeWidth={2}
                    />
                    คัดลอกแล้ว
                  </>
                ) : (
                  <>
                    <Copy
                      className="h-3.5 w-3.5 text-slate-500"
                      strokeWidth={1.75}
                    />
                    คัดลอกข้อความ
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowMessageModal(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
              >
                <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
                ข้อความส่ง LINE / Email
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: A3 Recommended Match Strip + Client-Ready A4 Quotation Document Preview */}
        <div className="min-w-0 space-y-4 md:col-span-7 print:col-span-12">
          <section
            data-no-print="true"
            className="rounded-2xl border border-blue-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5 print:hidden"
          >
            <AgentHeader
              agent="A3"
              title="A3 · Recommended Match — แนะนำแพ็กเกจและเคสที่ตรงดีลนี้"
              stateBadge={
                <StateBadge
                  state={a3Match.kbEmpty ? 'pending' : 'applied'}
                  label={
                    a3Match.kbEmpty
                      ? 'Preset Fallback (KB ว่าง)'
                      : 'อ้างอิงคลัง KB'
                  }
                />
              }
              rightSlot={
                <button
                  type="button"
                  onClick={() => setSelectedTierKey(a3Match.recommendedTierKey)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  เลือกแพ็กเกจนี้
                </button>
              }
            />

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                <p className="text-[11px] font-medium text-slate-500">
                  แพ็กเกจที่แนะนำ ({a3Match.recommendedTierKey.toUpperCase()})
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {a3Match.recommendedTierName}
                </p>
                <p className="mt-1 leading-relaxed text-slate-600">
                  {a3Match.recommendedTierReason}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                <p className="text-[11px] font-medium text-slate-500">
                  Case Study ที่ตรง Pain Point
                </p>
                {a3Match.topCaseStudy ? (
                  <>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {a3Match.topCaseStudy.customer}
                    </p>
                    <p className="mt-1 leading-relaxed text-slate-600">
                      {a3Match.topCaseStudy.reason}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-slate-500">
                    ยังไม่มี Case Study ที่ตรงเงื่อนไข
                  </p>
                )}
              </div>
            </div>

            {a3Match.kbEmpty ? (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-800">
                <span>
                  คลังข้อมูลสินค้าและ Case Study (KB) ยังว่างอยู่ ระบบจึงใช้มาตรฐานกลุ่มธุรกิจแทนชั่วคราว
                </span>
                <button
                  type="button"
                  onClick={() => setOpenDrawer('onboarding')}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  อัปโหลดข้อมูลใน KB
                </button>
              </div>
            ) : null}
          </section>

          <QuotationDocument
            quotationNo={quotationNo}
            issueDate={docDate}
            validUntil={validUntil}
            deal={selectedDeal}
            preset={activePreset}
            tiers={tiers}
            activeTier={activeTier}
            recommendedTierKey={a3Match.recommendedTierKey}
            onSelectTier={setSelectedTierKey}
            financials={financials}
            showTaxBenefit={showTaxBenefit}
            executiveSummary={executiveSummary}
            rebuttalText={rebuttalText}
            monthlyLoss={parsedMonthlyLoss}
            coi={coi}
            aiSource={proposalAiSource}
          />
        </div>
      </div>

      {/* Companion Send Message Modal (LINE / Email) */}
      {showMessageModal ? (
        <>
          <div
            data-no-print="true"
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] print:hidden"
            onClick={() => setShowMessageModal(false)}
            aria-hidden="true"
          />
          <div
            data-no-print="true"
            role="dialog"
            aria-modal="true"
            aria-label="ข้อความส่งพร้อมใบเสนอราคา"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
          >
            <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-blue-600">
                    ข้อความนำส่งเอกสาร
                  </p>
                  <h2 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                    ข้อความส่งพร้อมใบเสนอราคา ({quotationNo})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMessageModal(false)}
                  aria-label="ปิดหน้าต่างข้อความ"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="px-5 py-4">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMsgChannel('line')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      msgChannel === 'line'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
                    LINE OA / Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setMsgChannel('email')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      msgChannel === 'email'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Email ทางการ
                  </button>
                </div>

                <pre className="mt-3.5 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-sans text-xs leading-relaxed text-slate-700">
                  {companionMessages[msgChannel]}
                </pre>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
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
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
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
