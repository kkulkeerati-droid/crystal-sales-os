'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  Loader2,
  LogIn,
  Mail,
  MessageSquare,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  Share2,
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
  formatPercent,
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
import {
  NO_DISCOUNT_TRADEOFFS,
  buildMutualActionPlan,
} from '@/lib/salesIntelligence';
import { useSalesOS } from '@/lib/store';
import { AutoMatchPanel } from '@/components/v3/AutoMatchPanel';
import type { AiMode, Deal } from '@/lib/types';

interface SharedProposalSummary {
  token: string;
  deal_id: string | null;
  quote_no: string;
  company: string;
  contact_name: string | null;
  title: string;
  tier_label: string;
  net_total: number;
  valid_until: string | null;
  status: 'sent' | 'viewed' | 'accepted';
  view_count: number;
  first_viewed_at: string | null;
  last_viewed_at: string | null;
  accepted_at: string | null;
  accepted_by_name: string | null;
  created_at: string;
}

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
    cloudSession,
    supabaseConfigured,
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
  const [copiedMap, setCopiedMap] = useState(false);
  const [copiedTradeoffIdx, setCopiedTradeoffIdx] = useState<number | null>(null);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [msgChannel, setMsgChannel] = useState<'line' | 'email'>('line');
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Shareable /q/[token] link state
  const [sharedLinks, setSharedLinks] = useState<SharedProposalSummary[]>([]);
  const [loadingSharedLinks, setLoadingSharedLinks] = useState(false);
  const [creatingShareLink, setCreatingShareLink] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [latestShareResult, setLatestShareResult] = useState<{
    token: string;
    shareUrl: string;
    quoteNo: string;
  } | null>(null);
  const [copiedShareToken, setCopiedShareToken] = useState<string | null>(null);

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

  const fetchSharedLinks = React.useCallback(async () => {
    if (!cloudSession) {
      setSharedLinks([]);
      return;
    }
    setLoadingSharedLinks(true);
    try {
      const res = await fetch('/api/proposals/share', {
        method: 'GET',
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        proposals?: SharedProposalSummary[];
      };
      if (res.ok && json.ok && Array.isArray(json.proposals)) {
        setSharedLinks(json.proposals);
      }
    } catch {
      // Non-blocking status strip refresh
    } finally {
      setLoadingSharedLinks(false);
    }
  }, [cloudSession]);

  useEffect(() => {
    void fetchSharedLinks();
  }, [fetchSharedLinks]);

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

  const quoteVersion = selectedDeal?.quoteVersion ?? 1;

  const mapSteps = useMemo(
    () => (selectedDeal ? buildMutualActionPlan(selectedDeal, docDate) : []),
    [selectedDeal, docDate]
  );

  const mapClipboardText = useMemo(() => {
    if (!selectedDeal || mapSteps.length === 0) return '';
    const header = `Mutual Action Plan (MAP 5 ขั้นตอนปิดดีล) — ${selectedDeal.company}\nอ้างอิงใบเสนอราคา: ${quotationNo} (v${quoteVersion})\n`;
    const body = mapSteps
      .map(
        (s) =>
          `${s.step}. ${s.title} | ผู้รับผิดชอบ: ${s.owner} | เป้าหมาย: ${formatThaiDate(s.targetDate)}\n   ส่งมอบ: ${s.deliverable}`
      )
      .join('\n');
    return `${header}\n${body}`;
  }, [selectedDeal, mapSteps, quotationNo, quoteVersion]);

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

  const handleCopyMap = async () => {
    if (!mapClipboardText) return;
    await copySafe(mapClipboardText);
    setCopiedMap(true);
    window.setTimeout(() => setCopiedMap(false), 2000);
  };

  const handleCopyTradeoffScript = async (idx: number, script: string) => {
    await copySafe(script);
    setCopiedTradeoffIdx(idx);
    window.setTimeout(() => {
      setCopiedTradeoffIdx((prev) => (prev === idx ? null : prev));
    }, 1800);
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

  const buildShareUrl = (token: string) => {
    if (typeof window === 'undefined') return `/q/${token}`;
    return `${window.location.origin}/q/${token}`;
  };

  const handleCopyShareUrl = async (token: string, explicitUrl?: string) => {
    const url = explicitUrl || buildShareUrl(token);
    await copySafe(url);
    setCopiedShareToken(token);
    window.setTimeout(() => {
      setCopiedShareToken((prev) => (prev === token ? null : prev));
    }, 2000);
  };

  const handleCreateShareLink = async () => {
    if (!selectedDeal || !activeTier || !cloudSession || creatingShareLink) return;
    setCreatingShareLink(true);
    setShareError(null);

    const isWhtMode =
      activePreset.taxMode === 'vat7_wht3' || activePreset.taxMode === 'vat7_wht1';
    const whtAmount = isWhtMode ? financials.adjustmentAmount : 0;
    const netTotal = Math.max(0, financials.grandTotal - whtAmount);

    const lineItems = [
      {
        name: `${activeTier.name} (${activeTier.timeline})`,
        description: activeTier.deliverables.slice(0, 6).join('\n'),
        quantity: 1,
        unitPrice: financials.listPrice,
        amount: financials.listPrice,
      },
      ...(financials.discountAmount > 0
        ? [
            {
              name: `ส่วนลดพิเศษ (${formatPercent(financials.discountPct, 2)})`,
              description: 'ส่วนลดตามข้อเสนอโครงการ',
              quantity: 1,
              unitPrice: -financials.discountAmount,
              amount: -financials.discountAmount,
            },
          ]
        : []),
    ];

    try {
      const res = await fetch('/api/proposals/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealId: selectedDeal.id,
          quoteNo: quotationNo,
          company: selectedDeal.company,
          contactName: selectedDeal.contactName,
          title: `${financials.product} — ${activeTier.name}`,
          tierLabel: activeTier.name,
          sellerCompany: financials.brand,
          lineItems,
          subtotal: financials.subtotal,
          vatAmount: financials.vat,
          whtAmount,
          netTotal,
          validUntil,
          notes: `เงื่อนไขชำระเงิน: ${activePreset.paymentTerms}`,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        shareUrl?: string;
        proposal?: SharedProposalSummary;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.token) {
        setShareError(
          json.message ||
            json.error ||
            'ไม่สามารถสร้างลิงก์แชร์ใบเสนอราคาได้ กรุณาลองใหม่อีกครั้ง'
        );
        return;
      }

      const createdUrl = json.shareUrl || buildShareUrl(json.token);
      setLatestShareResult({
        token: json.token,
        shareUrl: createdUrl,
        quoteNo: quotationNo,
      });
      if (json.proposal) {
        setSharedLinks((prev) => [
          json.proposal!,
          ...prev.filter((item) => item.token !== json.token),
        ]);
      } else {
        void fetchSharedLinks();
      }
      await handleCopyShareUrl(json.token, createdUrl);
    } catch {
      setShareError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์สำหรับสร้างลิงก์แชร์ได้');
    } finally {
      setCreatingShareLink(false);
    }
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
                    className="flex h-9 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 tabular-nums"
                  >
                    <span className="truncate">{quotationNo}</span>
                    <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 tabular-nums">
                      v{quoteVersion}
                    </span>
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

            {/* Shareable Client Link (/q/[token]) + Live View/Accept Status Strip */}
            <div className="space-y-3 border-t border-slate-100 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                  <span className="text-xs font-semibold text-slate-900">
                    ลิงก์ใบเสนอราคาออนไลน์ (/q/...)
                  </span>
                  <HelpTip
                    title="ลิงก์แชร์ใบเสนอราคาให้ลูกค้า (/q/...)"
                    what="สร้างลิงก์สาธารณะเฉพาะเอกสารนี้ให้ลูกค้าเปิดดู พิมพ์ PDF และกดยืนยันใบเสนอราคาออนไลน์ได้ทันที"
                    when="ใช้เมื่อต้องการส่งลิงก์ให้ลูกค้าผ่าน LINE หรือ Email พร้อมติดตามว่าลูกค้าเปิดอ่านแล้วกี่ครั้ง"
                    result="ระบบจะไม่เปิดเผยราคาทุน (Floor Price) หรือข้อมูลภายใน และแจ้งเตือนเมื่อลูกค้ากดยืนยัน"
                  />
                </div>

                {cloudSession ? (
                  <button
                    type="button"
                    onClick={() => void fetchSharedLinks()}
                    disabled={loadingSharedLinks}
                    aria-label="รีเฟรชสถานะลิงก์"
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingSharedLinks ? 'animate-spin' : ''}`}
                      strokeWidth={1.75}
                    />
                    รีเฟรช
                  </button>
                ) : null}
              </div>

              {!cloudSession ? (
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5">
                  <p className="text-xs font-semibold text-slate-900">
                    โหมดทดลอง (Guest Sandbox) ยังไม่บันทึกข้อมูลขึ้น Cloud
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">
                    {supabaseConfigured
                      ? 'เข้าสู่ระบบ Cloud Workspace เพื่อสร้างลิงก์แชร์ให้ลูกค้า (/q/...) พร้อมติดตามจำนวนครั้งที่เปิดดูและปุ่มลูกค้ายืนยันออนไลน์'
                      : 'กรุณาเชื่อมต่อ Supabase และเข้าสู่ระบบเพื่อเปิดใช้งานลิงก์แชร์ใบเสนอราคาออนไลน์'}
                  </p>
                  <div className="mt-2.5">
                    <Link
                      href="/login"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                    >
                      <LogIn className="h-3.5 w-3.5" strokeWidth={1.75} />
                      เข้าสู่ระบบเพื่อสร้างลิงก์แชร์
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={creatingShareLink}
                    onClick={() => void handleCreateShareLink()}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-blue-600 bg-blue-50/70 px-3.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100/80 disabled:cursor-wait disabled:opacity-60"
                  >
                    {creatingShareLink ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                    ) : (
                      <Share2 className="h-4 w-4" strokeWidth={1.75} />
                    )}
                    <span>
                      {creatingShareLink
                        ? 'กำลังสร้างลิงก์แชร์...'
                        : 'สร้างลิงก์แชร์ให้ลูกค้า (/q/...)'}
                    </span>
                  </button>

                  {shareError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                    >
                      {shareError}
                    </div>
                  ) : null}

                  {latestShareResult ? (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
                      <p className="text-[11px] font-semibold text-blue-800">
                        พร้อมส่งให้ลูกค้า ({latestShareResult.quoteNo})
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={latestShareResult.shareUrl}
                          aria-label="ลิงก์แชร์ใบเสนอราคา"
                          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-[11px] text-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyShareUrl(
                              latestShareResult.token,
                              latestShareResult.shareUrl
                            )
                          }
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-[11px] font-semibold text-white hover:bg-blue-700"
                        >
                          {copiedShareToken === latestShareResult.token ? (
                            <>
                              <Check className="h-3.5 w-3.5" strokeWidth={2} />
                              คัดลอกแล้ว
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                              Copy URL
                            </>
                          )}
                        </button>
                        <a
                          href={latestShareResult.shareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="เปิดดูหน้าใบเสนอราคาสำหรับลูกค้า"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </a>
                      </div>
                    </div>
                  ) : null}

                  {/* Live Status Strip for Recent Shared Links */}
                  {sharedLinks.length > 0 ? (
                    <div className="space-y-2 pt-1">
                      <p className="text-[11px] font-medium text-slate-500">
                        สถานะลิงก์ล่าสุด ({sharedLinks.length})
                      </p>
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                        {sharedLinks.slice(0, 6).map((item) => {
                          const isAccepted = item.status === 'accepted';
                          return (
                            <div
                              key={item.token}
                              className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900 tabular-nums">
                                    {item.quote_no} · {item.company}
                                  </p>
                                  <p className="truncate text-[11px] text-slate-500 tabular-nums">
                                    {item.tier_label} · {formatThb(item.net_total)}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyShareUrl(item.token)}
                                    aria-label={`คัดลอกลิงก์ ${item.quote_no}`}
                                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
                                  >
                                    {copiedShareToken === item.token ? (
                                      <Check className="h-3 w-3 text-emerald-600" strokeWidth={2} />
                                    ) : (
                                      <Copy className="h-3 w-3" strokeWidth={1.75} />
                                    )}
                                    <span>
                                      {copiedShareToken === item.token ? 'คัดลอกแล้ว' : 'คัดลอก'}
                                    </span>
                                  </button>
                                  <a
                                    href={`/q/${item.token}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`เปิดลิงก์ ${item.quote_no}`}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                                  >
                                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                                  </a>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                    item.view_count > 0
                                      ? 'border-blue-200 bg-blue-50 text-blue-700'
                                      : 'border-slate-200 bg-white text-slate-600'
                                  }`}
                                >
                                  <Eye className="h-3 w-3" strokeWidth={1.75} />
                                  เปิดดูแล้ว {item.view_count} ครั้ง
                                </span>

                                {isAccepted ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                                    ลูกค้ายืนยันแล้ว
                                    {item.accepted_by_name ? ` (${item.accepted_by_name})` : ''}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-500">
                                    รอการยืนยัน
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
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

      {/* Embedded Mutual Action Plan (MAP 5 ขั้นตอนปิดดีล) + No-Discount Give-Get Matrix */}
      <div
        data-no-print="true"
        className="mt-5 space-y-4 print:hidden"
      >
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600">
                  <ClipboardList className="h-3.5 w-3.5" strokeWidth={1.75} />
                </div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Mutual Action Plan (MAP 5 ขั้นตอนปิดดีล)
                </h2>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 tabular-nums">
                  v{quoteVersion}
                </span>
                <HelpTip
                  title="Mutual Action Plan (MAP 5 ขั้นตอน)"
                  what="แผนดำเนินงานร่วมกันระหว่างเซลส์และลูกค้าตั้งแต่ตรวจสเปกจนถึง Go-Live พร้อมวันเป้าหมายและผู้รับผิดชอบ"
                  when="กดคัดลอกแนบไปกับใบเสนอราคาหรือข้อความ LINE เพื่อตกลงไทม์ไลน์ปิดดีลอย่างชัดเจน"
                  result="ลดปัญหาใบเสนอราคาค้างอนุมัติและทำให้ทั้งสองฝ่ายเห็นกำหนดส่งมอบตรงกัน"
                />
              </div>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ดีล: {selectedDeal.company} · เลขที่ {quotationNo} (v{quoteVersion})
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyMap()}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              {copiedMap ? (
                <>
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  คัดลอก MAP แล้ว
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                  คัดลอก MAP แนบใบเสนอราคา
                </>
              )}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {mapSteps.map((step) => {
              const ownerStyle =
                step.owner === 'ลูกค้า'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : step.owner === 'เซลส์'
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700';

              return (
                <div
                  key={step.step}
                  className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-900 text-[10.5px] font-semibold text-white tabular-nums">
                        {step.step}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ownerStyle}`}
                      >
                        {step.owner}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-xs font-semibold text-slate-900">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">
                      {step.deliverable}
                    </p>
                  </div>
                  <p className="mt-3 border-t border-slate-200/80 pt-2 text-[10.5px] font-medium text-slate-500 tabular-nums">
                    เป้าหมาย: {formatThaiDate(step.targetDate)}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-900 text-white">
                <Scale className="h-3.5 w-3.5" strokeWidth={1.75} />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                ตารางแลกเปลี่ยนไม่ลดราคา (Give-Get Trade-Off)
              </h2>
              <HelpTip
                title="ตารางแลกเปลี่ยนไม่ลดราคา (Give-Get)"
                what="แนวทางต่อรองเมื่อลูกค้าขอส่วนลด โดยแลกกับเงื่อนไขทางธุรกิจที่มีคุณค่าแทนการตัดราคาตรง ๆ"
                when="ใช้ก่อนอนุมัติส่วนลดเพิ่มเติมในขั้น Proposal หรือ Negotiation"
                result="รักษาอัตรากำไรขั้นต้นของบริษัทและสร้างความคุ้มค่าให้ทั้งผู้ซื้อและผู้ขาย"
              />
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-600 tabular-nums">
              {NO_DISCOUNT_TRADEOFFS.length} ทางเลือกแลกเปลี่ยน
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="w-[24%] px-3 py-2.5">สิ่งที่ขอแลกจากลูกค้า (Ask)</th>
                  <th className="w-[26%] px-3 py-2.5">
                    สิ่งที่มอบให้แทนส่วนลด (Give)
                  </th>
                  <th className="px-3 py-2.5">สคริปต์เจรจาภาษาไทยพร้อมใช้</th>
                  <th className="w-24 px-3 py-2.5 text-right">คัดลอก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {NO_DISCOUNT_TRADEOFFS.map((row, idx) => (
                  <tr
                    key={row.ask}
                    className="align-top transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-3 py-3 font-semibold text-slate-900">
                      {row.ask}
                    </td>
                    <td className="px-3 py-3 text-slate-700">{row.give}</td>
                    <td className="px-3 py-3 leading-relaxed text-slate-600">
                      {row.script}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyTradeoffScript(idx, row.script)
                        }
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700"
                      >
                        {copiedTradeoffIdx === idx ? (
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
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
