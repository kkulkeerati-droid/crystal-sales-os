'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Kanban,
  Mail,
  Plus,
  Search,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { AgentBadge, StateBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { CrmKanbanBoard } from '@/components/crm/CrmKanbanBoard';
import { BantPills, DealAgingBadge } from '@/components/crm/DealBadges';
import { DealInspector } from '@/components/crm/DealInspector';
import { LossReasonModal } from '@/components/crm/LossReasonModal';
import { summarizePendingCrmDrafts } from '@/lib/agents/crmMapper';
import {
  LOSS_REASON_LABELS,
  STAGE_LABELS,
  TEMP_META,
  downloadTextFile,
  formatThaiDate,
  formatThb,
} from '@/lib/formatters';
import { safeGet, safeSet } from '@/lib/storage';
import { useSalesOS } from '@/lib/store';
import { CrmModePanel } from '@/components/crm/CrmModePanel';
import type {
  BusinessPersona,
  Deal,
  DealStage,
  IndustryPreset,
  LeadTemp,
  LossReason,
} from '@/lib/types';

type CrmViewMode = 'table' | 'kanban';

const CRM_VIEW_MODE_SESSION_KEY = 'cso.crm.viewMode';

function buildCsvTemplate(defaultValue: number): string {
  const headers = [
    'Company',
    'ContactName',
    'Role',
    'Phone',
    'Email',
    'LeadTemp',
    'Stage',
    'ValueTHB',
    'Owner',
    'Source',
  ];
  const sampleRows = [
    [
      'บริษัท ตัวอย่างเทคโนโลยี จำกัด',
      'คุณธนพล ศรีสุข',
      'Managing Director',
      '081-234-5678',
      'thanapol@example.co.th',
      'hot',
      'new',
      String(defaultValue || 250000),
      'นัท (AE)',
      'LINE OA',
    ],
    [
      'บริษัท สยามเทรดดิ้ง พาร์ทเนอร์ จำกัด',
      'คุณศิริพร ใจดี',
      'Purchasing Manager',
      '089-876-5432',
      'siriporn@siamtrading.co.th',
      'warm',
      'new',
      String(Math.round((defaultValue || 250000) * 0.75)),
      'มิน (SDR)',
      'Facebook Ads',
    ],
  ];

  const lines = [headers.join(','), ...sampleRows.map((r) => r.join(','))];
  return `\uFEFF${lines.join('\n')}`;
}

function buildColdEmailSequence(
  targetCompany: string,
  targetContact: string,
  painHint: string,
  persona: BusinessPersona,
  preset: IndustryPreset
) {
  const senderBrand = persona.companyName.trim() || preset.persona.companyName;
  const product =
    persona.productService.trim() || preset.persona.productService;
  const uvp = persona.uniqueValue.trim() || preset.persona.uniqueValue;
  const company = targetCompany.trim() || 'ทีมผู้บริหาร';
  const contact = targetContact.trim() || 'คุณลูกค้า';
  const effectivePain = painHint.trim() || preset.coldEmail.hookPainFallback;

  return [
    {
      step: 'Step 1 · Day 1 (Hook & Pain)',
      subject: `แนวทางดูแลเรื่อง "${effectivePain.slice(0, 42)}" สำหรับ ${company}`,
      body: `เรียน${contact}\n\nจากที่ติดตามธุรกิจของ ${company} พบว่าลูกค้ากลุ่มเดียวกันมักกังวลเรื่อง "${effectivePain}"\n\nทาง ${senderBrand} ขอแนะนำ ${product} โดยมีจุดเด่นคือ ${uvp}\n\n${preset.coldEmail.ctaLine}`,
    },
    {
      step: 'Step 2 · Day 4 (Case Study & ROI)',
      subject: `${preset.productSuggestion.caseStudyTitle} — ตัวอย่างผลลัพธ์สำหรับ ${company}`,
      body: `เรียน${contact}\n\nขออนุญาตแชร์ผลลัพธ์จากลูกค้ากลุ่มใกล้เคียงกับ ${company}: ${preset.productSuggestion.caseStudyOutcome}\n\nโดยเฉลี่ยลูกค้าของเราจะได้ผลลัพธ์: ${preset.coldEmail.roiMetricText}\n\nหากสะดวก ผมสามารถจัดเตรียมรายละเอียดและเงื่อนไข (${preset.taxBadge}) เฉพาะของ ${company} ส่งให้พิจารณาเพิ่มเติมได้ครับ`,
    },
    {
      step: 'Step 3 · Day 9 (Soft Breakup & Next Step)',
      subject: `สรุปข้อเสนอเบื้องต้นจาก ${senderBrand} — ${company}`,
      body: `เรียน${contact}\n\nเข้าใจว่าช่วงนี้อาจติดภารกิจสำคัญ ผมขออนุญาตส่งสรุป 1 หน้าเกี่ยวกับ ${product} พร้อมช่วงงบประมาณ (${persona.priceRange.trim() || preset.persona.priceRange}) ไว้เป็นข้อมูลอ้างอิงครับ\n\n${preset.coldEmail.ctaLine} — สามารถตอบกลับอีเมลนี้ได้ตลอดเวลาครับ`,
    },
  ];
}

export default function PipelineCrmPage() {
  const router = useRouter();
  const {
    deals,
    crmDrafts,
    applyCrmDraft,
    dismissCrmDraft,
    persona,
    activePreset,
    upsertDeal,
    updateDeal,
    moveDealStage,
    logActivity,
    markDealContacted,
    importCsvDeals,
    exportMktAudienceCsv,
    setRematchContext,
  } = useSalesOS();

  const [viewMode, setViewMode] = useState<CrmViewMode>('table');
  const [viewModeReady, setViewModeReady] = useState(false);
  const [tempFilter, setTempFilter] = useState<LeadTemp | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [pendingLossDealId, setPendingLossDealId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Quick Add Deal Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newValue, setNewValue] = useState(String(activePreset.defaultDealValue));
  const [newTemp, setNewTemp] = useState<LeadTemp>('warm');

  // Stage 1-2 Cold Email Sequence Modal state
  const [showColdEmailModal, setShowColdEmailModal] = useState(false);
  const [emailDealId, setEmailDealId] = useState<string>(deals[0]?.id ?? '');
  const [copiedEmailIdx, setCopiedEmailIdx] = useState<number | 'all' | null>(
    null
  );

  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Hydrate persisted Table | Kanban view mode from sessionStorage client-side only
  useEffect(() => {
    const saved = safeGet('session', CRM_VIEW_MODE_SESSION_KEY);
    if (saved === 'kanban' || saved === 'table') {
      setViewMode(saved);
    }
    setViewModeReady(true);
  }, []);

  useEffect(() => {
    if (!viewModeReady) return;
    safeSet('session', CRM_VIEW_MODE_SESSION_KEY, viewMode);
  }, [viewMode, viewModeReady]);

  useEffect(() => {
    if (!showColdEmailModal && !showAddModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowColdEmailModal(false);
        setShowAddModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showColdEmailModal, showAddModal]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const dealParam = params.get('dealId');
    if (dealParam && deals.some((d) => d.id === dealParam)) {
      setSelectedDealId(dealParam);
    }
  }, [deals]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const pendingDraftSummary = useMemo(
    () => summarizePendingCrmDrafts(crmDrafts, deals),
    [crmDrafts, deals]
  );

  const selectedDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === selectedDealId) ?? null,
    [deals, selectedDealId]
  );

  const selectedDealDrafts = useMemo(() => {
    if (!selectedDeal) return [];
    const items = crmDrafts.filter((d) => d.dealId === selectedDeal.id);
    return [...items].sort((a, b) => {
      if (a.status === 'draft' && b.status !== 'draft') return -1;
      if (a.status !== 'draft' && b.status === 'draft') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [crmDrafts, selectedDeal]);

  const pendingLossDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === pendingLossDealId) ?? null,
    [deals, pendingLossDealId]
  );

  const emailTargetDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === emailDealId) ?? deals[0] ?? null,
    [deals, emailDealId]
  );

  const coldEmailSequence = useMemo(
    () =>
      buildColdEmailSequence(
        emailTargetDeal?.company ?? 'บริษัทลูกค้าเป้าหมาย',
        emailTargetDeal?.contactName ?? 'คุณผู้บริหาร',
        emailTargetDeal?.painPoints[0] ?? activePreset.coldEmail.hookPainFallback,
        persona,
        activePreset
      ),
    [emailTargetDeal, persona, activePreset]
  );

  const counts = useMemo(
    () => ({
      all: deals.length,
      hot: deals.filter((d) => d.temp === 'hot').length,
      warm: deals.filter((d) => d.temp === 'warm').length,
      cold: deals.filter((d) => d.temp === 'cold').length,
    }),
    [deals]
  );

  const filteredDeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deals.filter((deal) => {
      if (tempFilter !== 'all' && deal.temp !== tempFilter) return false;
      if (!q) return true;
      return (
        deal.company.toLowerCase().includes(q) ||
        deal.contactName.toLowerCase().includes(q) ||
        deal.owner.toLowerCase().includes(q) ||
        deal.source.toLowerCase().includes(q)
      );
    });
  }, [deals, tempFilter, query]);

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const copyTextSafe = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  }, []);

  const handleRequestStageChange = useCallback(
    (deal: Deal, targetStage: DealStage) => {
      if (targetStage === deal.stage) return;
      if (targetStage === 'lost') {
        setPendingLossDealId(deal.id);
        return;
      }
      const ok = moveDealStage(deal.id, targetStage);
      if (ok) {
        showToast(
          `ย้ายดีล ${deal.company} ไปขั้นตอน "${STAGE_LABELS[targetStage]}" แล้ว`
        );
      }
    },
    [moveDealStage, showToast]
  );

  const handleConfirmLoss = useCallback(
    (reason: LossReason, note: string) => {
      if (!pendingLossDeal) return;
      const ok = moveDealStage(pendingLossDeal.id, 'lost', {
        reason,
        note: note || undefined,
      });
      setPendingLossDealId(null);
      if (ok) {
        showToast(
          `บันทึกหลุดดีล ${pendingLossDeal.company} (${LOSS_REASON_LABELS[reason]}) แล้ว`
        );
      }
    },
    [moveDealStage, pendingLossDeal, showToast]
  );

  const handleCancelLoss = useCallback(() => {
    setPendingLossDealId(null);
  }, []);

  const handleDownloadCsvTemplate = () => {
    const csv = buildCsvTemplate(activePreset.defaultDealValue);
    downloadTextFile(
      'crystal-sales-os-crm-template.csv',
      csv,
      'text/csv;charset=utf-8'
    );
    showToast('ดาวน์โหลดไฟล์เทมเพลต CSV เรียบร้อยแล้ว');
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importCsvDeals(text);
    showToast(
      res.errors > 0
        ? `นำเข้า ${res.added} ดีลสำเร็จ (ข้าม ${res.errors} แถวที่ไม่มีชื่อบริษัท)`
        : `นำเข้า ${res.added} ดีลจากไฟล์ CSV เรียบร้อยแล้ว`
    );
    e.target.value = '';
  };

  const handleExportCsv = () => {
    const csv = exportMktAudienceCsv(tempFilter);
    downloadTextFile(
      `pipeline-crm-${tempFilter}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    showToast(`ส่งออกข้อมูล ${filteredDeals.length} ดีลเป็นไฟล์ CSV แล้ว`);
  };

  const handleCopyColdEmail = async (idx: number | 'all') => {
    const text =
      idx === 'all'
        ? coldEmailSequence
            .map((e) => `[${e.step}]\nSubject: ${e.subject}\n\n${e.body}`)
            .join('\n\n---\n\n')
        : `Subject: ${coldEmailSequence[idx].subject}\n\n${coldEmailSequence[idx].body}`;
    await copyTextSafe(text);
    setCopiedEmailIdx(idx);
    window.setTimeout(() => setCopiedEmailIdx(null), 1800);
  };

  const handleSendToRolePlay = useCallback(
    (deal: Deal) => {
      const roleLower = deal.contactRole.toLowerCase();
      const buyerLevel =
        roleLower.includes('director') ||
        roleLower.includes('owner') ||
        roleLower.includes('md')
          ? 'c_level'
          : roleLower.includes('purchasing')
          ? 'procurement'
          : roleLower.includes('manager') ||
            roleLower.includes('head') ||
            roleLower.includes('vp')
          ? 'manager'
          : 'staff';

      setRematchContext({
        dealId: deal.id,
        company: deal.company,
        contactName: deal.contactName,
        buyerLevel,
        scenario: deal.preMeetingBrief,
        objectionToPractice: deal.objection,
        source: 'crm',
      });
      router.push('/roleplay');
    },
    [router, setRematchContext]
  );

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim()) return;
    const created = upsertDeal({
      company: newCompany,
      contactName: newContact || 'ผู้ติดต่อหลัก',
      contactRole: newRole || 'Decision Maker',
      value: Number(newValue) || activePreset.defaultDealValue || 180000,
      temp: newTemp,
      stage: 'new',
      source: 'Manual Entry',
    });
    setShowAddModal(false);
    setNewCompany('');
    setNewContact('');
    setNewRole('');
    setNewValue(String(activePreset.defaultDealValue));
    setSelectedDealId(created.id);
    showToast(`เพิ่มดีล ${created.company} เข้า Pipeline แล้ว`);
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-24">
      {/* A5: Companion vs Native Google Sheet CRM */}
      <CrmModePanel />

      {/* Studio Filter & Action Toolbar */}
      <div className="w-full max-w-full min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {/* Row 1: Status Filter + View Toggle | Search + Primary Add Deal */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Temp Filter Tabs + View Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex max-w-full flex-wrap items-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-1">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด', count: counts.all },
                  { id: 'hot', label: 'Hot', count: counts.hot },
                  { id: 'warm', label: 'Warm', count: counts.warm },
                  { id: 'cold', label: 'Cold', count: counts.cold },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTempFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    tempFilter === tab.id
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
                      tempFilter === tab.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Table | Kanban View Toggle */}
            <div className="inline-flex items-center gap-1.5">
              <div
                role="group"
                aria-label="สลับมุมมองตารางและ Kanban"
                className="inline-flex items-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-1"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'table'}
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'table'
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ตาราง
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'kanban'}
                  onClick={() => setViewMode('kanban')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'kanban'
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Kanban className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Kanban
                </button>
              </div>
              <HelpTip
                title="มุมมองตารางและ Kanban"
                what="สลับดูรายการดีลแบบตารางสรุปหรือแบบบอร์ด Kanban 5 คอลัมน์ตามขั้นตอนการขาย"
                when="ใช้ Kanban เพื่อเห็นภาพรวมดีลค้างในแต่ละขั้นและย้ายขั้นได้ทันทีจากในการ์ด"
                result="ระบบจำมุมมองที่เลือกไว้ตลอดเซสชันนี้โดยไม่กระทบข้อมูลดีล"
              />
            </div>
          </div>

          {/* Search + Primary CTA */}
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <div className="relative min-w-0 flex-1 sm:w-64 xl:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาบริษัท, ผู้ติดต่อ..."
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-slate-50/50 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setNewValue(String(activePreset.defaultDealValue));
                setShowAddModal(true);
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              เพิ่มดีล
            </button>
          </div>
        </div>

        {/* Row 2: Secondary CSV Tools & Cold Email Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Download
                  className="h-3.5 w-3.5 text-[#1D4ED8]"
                  strokeWidth={1.75}
                />
                เทมเพลต CSV
              </button>
              <HelpTip
                title="ดาวน์โหลดไฟล์เทมเพลต CSV"
                what="ดาวน์โหลดไฟล์ตัวอย่างที่มีหัวคอลัมน์ตรงกับระบบนำเข้า (Company, ContactName, Role, Phone, Email, LeadTemp, Stage, ValueTHB, Owner, Source)"
                when="ใช้ก่อนกรอกรายชื่อลูกค้าชุดใหม่ใน Excel หรือ Google Sheets เพื่อนำเข้าสู่ CRM"
                result="ได้ไฟล์ .csv พร้อมแถวตัวอย่างภาษาไทย 2 รายการเพื่อกรอกและกด นำเข้า CSV ได้ทันที"
              />
            </div>

            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
              นำเข้า CSV
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Download
                className="h-3.5 w-3.5 text-slate-500"
                strokeWidth={1.75}
              />
              Export MKT CSV
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!emailDealId && deals[0]) setEmailDealId(deals[0].id);
                setShowColdEmailModal(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200/80 bg-[#EFF4FF] px-3 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100/80"
            >
              <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
              Cold Email
            </button>

            <HelpTip
              title="แถบจัดการ Pipeline CRM"
              what="ค้นหา กรองระดับลูกค้า สลับตาราง/Kanban นำเข้า-ส่งออก CSV สร้าง Cold Email และเพิ่มดีลใหม่"
              when="ใช้บริหาร Pipeline ประจำวันและตรวจสอบดีลที่ค้างเกิน 7 หรือ 14 วัน"
              result="คลิกที่ดีลเพื่อเปิด Slide-Over แก้ไขข้อมูล คัดกรอง BANT และส่งข้อความติดตามดีลที่เงียบ"
            />
          </div>
        </div>
      </div>

      {/* A5 Auto-CRM Pending Drafts Banner (Crystal Blue) */}
      {pendingDraftSummary.pendingCount > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-blue-200/80 bg-[#EFF4FF] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <AgentBadge agent="A5" />
            <StateBadge
              state="draft"
              label={`รอตรวจสอบ ${pendingDraftSummary.pendingCount} ร่าง`}
            />
            <span className="font-medium text-slate-900">
              มีร่างอัปเดต CRM จากบันทึกประชุม A4 รออนุมัติ
              {pendingDraftSummary.items[0]
                ? ` (เช่น ${pendingDraftSummary.items[0].companyName})`
                : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const firstItem = pendingDraftSummary.items[0];
              if (firstItem) {
                setSelectedDealId(firstItem.draft.dealId);
              }
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 sm:self-auto"
          >
            เปิดร่าง A5 รออนุมัติ ({pendingDraftSummary.pendingCount})
          </button>
        </div>
      ) : null}

      {/* Transient Confirmation Banner */}
      {statusMessage ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-2.5 text-xs font-medium text-blue-800"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-blue-600"
            strokeWidth={1.75}
          />
          {statusMessage}
        </div>
      ) : null}

      {/* Main Content: Table (md+) / Card List (<md) OR Kanban */}
      {viewMode === 'kanban' ? (
        <CrmKanbanBoard
          deals={filteredDeals}
          selectedDealId={selectedDealId}
          onSelectDeal={(id) => setSelectedDealId(id)}
          onRequestStageChange={handleRequestStageChange}
        />
      ) : (
        <>
          {/* Desktop Data Table (md+) */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                    <th className="px-5 py-3.5">บริษัท / ผู้ติดต่อ</th>
                    <th className="px-3 py-3.5">ขั้นตอน</th>
                    <th className="px-3 py-3.5 text-right">มูลค่า</th>
                    <th className="px-3 py-3.5">Temp</th>
                    <th className="px-3 py-3.5">ติดตามถัดไป</th>
                    <th className="px-3 py-3.5">อายุดีล / BANT</th>
                    <th className="px-5 py-3.5 text-right">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredDeals.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-slate-700">
                          ไม่พบดีลที่ตรงกับเงื่อนไข
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะด้านบน
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredDeals.map((deal) => {
                      const tempInfo = TEMP_META[deal.temp];
                      const isSelected = deal.id === selectedDealId;
                      const dealPendingDrafts =
                        pendingDraftSummary.byDealId.get(deal.id) ?? [];
                      return (
                        <tr
                          key={deal.id}
                          onClick={() => setSelectedDealId(deal.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="max-w-[220px] truncate font-medium text-slate-900">
                                {deal.company}
                              </p>
                              {dealPendingDrafts.length > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-[#EFF4FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#1D4ED8]">
                                  A5 Draft ({dealPendingDrafts.length})
                                </span>
                              ) : null}
                            </div>
                            <p className="max-w-[240px] truncate text-xs text-slate-500">
                              {deal.contactName} · {deal.owner}
                            </p>
                          </td>
                          <td className="px-3 py-3.5 text-xs">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 font-medium ${
                                deal.stage === 'won'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : deal.stage === 'lost'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {STAGE_LABELS[deal.stage]}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                            {formatThb(deal.value)}
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tempInfo.badge}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                              />
                              {tempInfo.label}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-xs tabular-nums">
                            <span
                              className={
                                deal.isOverdue &&
                                deal.stage !== 'won' &&
                                deal.stage !== 'lost'
                                  ? 'font-semibold text-rose-600'
                                  : 'text-slate-600'
                              }
                            >
                              {formatThaiDate(deal.nextFollowUpDate)}
                            </span>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <DealAgingBadge deal={deal} />
                              <BantPills bant={deal.bant} />
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <span className="text-xs font-medium text-blue-600">
                              แก้ไข / ดูข้อมูล
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Card List (<md, zero horizontal overflow at 390px) */}
          <div className="space-y-3 md:hidden">
            {filteredDeals.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  ไม่พบดีลที่ตรงกับเงื่อนไข
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะด้านบน
                </p>
              </div>
            ) : (
              filteredDeals.map((deal) => {
                const tempInfo = TEMP_META[deal.temp];
                const isSelected = deal.id === selectedDealId;
                const dealPendingDrafts =
                  pendingDraftSummary.byDealId.get(deal.id) ?? [];
                return (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => setSelectedDealId(deal.id)}
                    className={`block w-full rounded-2xl border bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors ${
                      isSelected
                        ? 'border-blue-500 ring-2 ring-blue-500/15'
                        : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {deal.company}
                          </p>
                          {dealPendingDrafts.length > 0 ? (
                            <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200/80 bg-[#EFF4FF] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                              A5 Draft
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {deal.contactName} · {deal.owner}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tempInfo.badge}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                        />
                        {tempInfo.label}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">
                        {formatThb(deal.value)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          deal.stage === 'won'
                            ? 'bg-emerald-50 text-emerald-700'
                            : deal.stage === 'lost'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {STAGE_LABELS[deal.stage]}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-500 tabular-nums">
                          นัด: {formatThaiDate(deal.nextFollowUpDate)}
                        </span>
                        <DealAgingBadge deal={deal} />
                      </div>
                      <BantPills bant={deal.bant} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Editable Slide-Over Deal Inspector */}
      {selectedDeal ? (
        <DealInspector
          deal={selectedDeal}
          persona={persona}
          activePreset={activePreset}
          isLossModalOpen={Boolean(pendingLossDeal)}
          crmDrafts={selectedDealDrafts}
          onApplyCrmDraft={applyCrmDraft}
          onDismissCrmDraft={dismissCrmDraft}
          onClose={() => setSelectedDealId(null)}
          onUpdateDeal={updateDeal}
          onRequestStageChange={handleRequestStageChange}
          onLogActivity={logActivity}
          onMarkContacted={markDealContacted}
          onSendToRolePlay={handleSendToRolePlay}
          onCopyText={copyTextSafe}
          onNotify={showToast}
        />
      ) : null}

      {/* Mandatory Loss Reason Modal */}
      <LossReasonModal
        deal={pendingLossDeal}
        onCancel={handleCancelLoss}
        onConfirm={handleConfirmLoss}
      />

      {/* Stage 1-2: 3-Step Personalized Cold Email Modal */}
      {showColdEmailModal ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={() => setShowColdEmailModal(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="สร้าง Cold Email 3 ขั้นตอน"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-blue-600">
                    Stage 1–2 · Cold Email Generator
                  </p>
                  <h2 className="truncate text-base font-semibold text-slate-900">
                    ชุด Cold Email 3 ขั้นตอนตาม Business Persona
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowColdEmailModal(false)}
                  aria-label="ปิดหน้าต่าง Cold Email"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="border-b border-slate-100 px-5 py-3.5">
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  เลือกบริษัทลูกค้าเป้าหมาย
                </label>
                <select
                  value={emailTargetDeal?.id ?? ''}
                  onChange={(e) => setEmailDealId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.company} — {d.contactName} ({d.temp.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
                {coldEmailSequence.map((item, idx) => (
                  <div key={item.step} className="py-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-blue-700">
                        {item.step}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyColdEmail(idx)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copiedEmailIdx === idx ? (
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
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-900">
                      Subject: {item.subject}
                    </p>
                    <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">
                      {item.body}
                    </pre>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-5 py-4">
                <span className="text-xs text-slate-500">
                  ผู้ส่ง:{' '}
                  {persona.companyName.trim() || activePreset.persona.companyName}{' '}
                  ({activePreset.label})
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyColdEmail('all')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  {copiedEmailIdx === 'all' ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={2} />
                      คัดลอกครบทั้ง 3 ฉบับแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                      คัดลอกทั้ง 3 ขั้นตอน
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {/* Add Deal Modal */}
      {showAddModal ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={() => setShowAddModal(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="เพิ่มดีลใหม่"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleCreateDeal}
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
                <h2 className="text-base font-semibold text-slate-900">
                  เพิ่มดีลเข้า Pipeline
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  aria-label="ปิดหน้าต่างเพิ่มดีล"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="space-y-4 px-5 py-5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    ชื่อบริษัท *
                  </label>
                  <input
                    required
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="เช่น บริษัท เอเป็กซ์ โซลูชัน จำกัด"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      ผู้ติดต่อ
                    </label>
                    <input
                      value={newContact}
                      onChange={(e) => setNewContact(e.target.value)}
                      placeholder="เช่น คุณธนพล"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      ตำแหน่ง
                    </label>
                    <input
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value)}
                      placeholder="เช่น VP Sales"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      มูลค่าประเมิน (บาท)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newValue}
                      onChange={(e) => setNewValue(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm tabular-nums focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      ระดับความพร้อม
                    </label>
                    <select
                      value={newTemp}
                      onChange={(e) => setNewTemp(e.target.value as LeadTemp)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      <option value="hot">Hot</option>
                      <option value="warm">Warm</option>
                      <option value="cold">Cold</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200/80 px-5 py-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  บันทึกดีล
                </button>
              </div>
            </form>
          </div>
        </>
      ) : null}
    </div>
  );
}
