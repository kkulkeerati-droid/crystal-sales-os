'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Headphones,
  Mail,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { useSalesOS } from '@/lib/store';
import type { BusinessPersona, Deal, LeadTemp } from '@/lib/types';
import {
  STAGE_LABELS,
  TEMP_META,
  downloadDealIcs,
  downloadTextFile,
  formatThb,
} from '@/lib/formatters';

type ToneKey = 'formal' | 'friendly' | 'direct';

interface ProductSuggestion {
  packageName: string;
  fitReason: string;
  caseStudyTitle: string;
  caseStudyOutcome: string;
}

function getProductSuggestion(deal: Deal): ProductSuggestion {
  if (deal.company.includes('คลินิก') || deal.company.includes('บิวตี้')) {
    return {
      packageName: 'Clinic Growth Suite + AI Follow-Up',
      fitReason:
        'เหมาะกับคลินิกความงามที่ต้องการเก็บเคสตกหล่นช่วงนอกเวลาทำการและแจ้งเตือนนัด Re-visit อัตโนมัติ',
      caseStudyTitle: 'Case Study: ออราเคิล คลินิก (2 สาขา)',
      caseStudyOutcome: 'กู้คืนเคสหลุดช่วง 19.00–22.00 น. เพิ่ม 18% และคืนทุนภายใน 45 วัน',
    };
  }
  if (deal.company.includes('ฟู้ดส์') || deal.company.includes('แพ็คเกจ') || deal.company.includes('ออโต้')) {
    return {
      packageName: 'B2B OEM Enterprise + Board Pipeline',
      fitReason:
        'ตอบโจทย์ทีมขายโรงงาน/ดีลเลอร์ที่ต้องรายงานยอดตามสายผลิตและคุมเงื่อนไขจัดซื้อไม่ให้ดีลหลุด',
      caseStudyTitle: 'Case Study: กลุ่มโรงงาน OEM ชิ้นส่วนยานยนต์',
      caseStudyOutcome: 'ลดเวลาทำรายงานบอร์ด 6 ชม./สัปดาห์ และปิด PO เร็วขึ้น 22%',
    };
  }
  if (deal.value >= 350000) {
    return {
      packageName: 'Enterprise Sales OS + 14-Day Dedicated Onboarding',
      fitReason:
        'ออกแบบสำหรับทีมขาย 15+ คนที่ต้องการย้ายข้อมูลจาก Excel ภายใน 48 ชม. พร้อมสรุป MoM ด้วยเสียง',
      caseStudyTitle: 'Case Study: ธุรกิจโลจิสติกส์และพลังงาน B2B',
      caseStudyOutcome: 'ทีมขายใช้งานจริง 100% ภายใน 2 สัปดาห์ และเพิ่ม Win Rate 11%',
    };
  }
  return {
    packageName: 'SME Smart CRM Starter + Role-Play Add-On',
    fitReason:
      'เริ่มต้นไวสำหรับทีม 5–10 คนที่กำลังย้ายจาก LINE กลุ่มมาสู่ Pipeline ที่ติดตามใบเสนอราคาได้ครบ',
    caseStudyTitle: 'Case Study: ธุรกิจเทรดดิ้งและซัพพลายเชน SME',
    caseStudyOutcome: 'ลดใบเสนอราคาค้างติดตามกว่า 60% ในเดือนแรก',
  };
}

function buildColdEmailSequence(
  targetCompany: string,
  targetContact: string,
  painHint: string,
  persona: BusinessPersona
) {
  const senderBrand = persona.companyName.trim() || 'Crystal Sales OS';
  const product =
    persona.productService.trim() ||
    'แพลตฟอร์ม AI Sales Ops & Smart CRM ที่สรุปการประชุมและติดตามดีลอัตโนมัติ';
  const uvp =
    persona.uniqueValue.trim() ||
    'บันทึก MoM จากเสียงใน 15 วินาที พร้อมทีมช่วยย้ายข้อมูลฟรีใน 48 ชม.';
  const company = targetCompany.trim() || 'ทีมผู้บริหาร';
  const contact = targetContact.trim() || 'คุณลูกค้า';

  return [
    {
      step: 'Step 1 · Day 1 (Hook & Pain)',
      subject: `แนวทางลดดีลตกหล่นสำหรับทีมขาย ${company}`,
      body: `เรียน${contact}\n\nจากที่ติดตามธุรกิจของ ${company} พบว่าองค์กรที่กำลังขยายทีมมักเจอปัญหาเรื่อง "${painHint}"\n\nทาง ${senderBrand} พัฒนา ${product} โดยจุดเด่นคือ ${uvp}\n\nไม่ทราบว่าสัปดาห์นี้สะดวกคุยสั้นๆ 15 นาทีเพื่อดูตัวอย่างการทำงานจริงไหมครับ`,
    },
    {
      step: 'Step 2 · Day 4 (Case Study & ROI)',
      subject: `ตัวอย่างผลลัพธ์จริง + ROI สำหรับ ${company}`,
      body: `เรียน${contact}\n\nขออนุญาตแชร์ผลลัพธ์จากลูกค้ากลุ่มใกล้เคียงกับ ${company} ที่นำระบบไปใช้แล้วช่วยเพิ่มอัตราปิดการขายและลดงานคีย์เอกสารของทีมเซลส์ได้กว่า 5 ชั่วโมงต่อสัปดาห์\n\nหากสนใจ ผมสามารถจัดทำตารางคำนวณ ROI เฉพาะของทีม ${company} ส่งให้พิจารณาเพิ่มเติมได้ครับ`,
    },
    {
      step: 'Step 3 · Day 9 (Soft Breakup)',
      subject: `ปิดรอบติดตามเบื้องต้น — ${company}`,
      body: `เรียน${contact}\n\nเข้าใจว่าช่วงนี้อาจติดภารกิจสำคัญ ผมขออนุญาตส่งสรุป 1 หน้าเกี่ยวกับ ${product} ไว้เป็นข้อมูลอ้างอิงครับ หากช่วงไตรมาสหน้าต้องการเปิด Sandbox ทดลองใช้งานฟรี 7 วัน สามารถตอบกลับอีเมลนี้ได้ตลอดเวลาครับ`,
    },
  ];
}

export default function PipelineCrmPage() {
  const router = useRouter();
  const {
    deals,
    persona,
    upsertDeal,
    markDealContacted,
    importCsvDeals,
    exportMktAudienceCsv,
    setRematchContext,
  } = useSalesOS();

  const [tempFilter, setTempFilter] = useState<LeadTemp | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [activeTone, setActiveTone] = useState<ToneKey>('friendly');
  const [copiedAction, setCopiedAction] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Quick Add Deal Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newValue, setNewValue] = useState('250000');
  const [newTemp, setNewTemp] = useState<LeadTemp>('warm');

  // Stage 1-2 Cold Email Sequence Modal state
  const [showColdEmailModal, setShowColdEmailModal] = useState(false);
  const [emailDealId, setEmailDealId] = useState<string>(deals[0]?.id ?? '');
  const [copiedEmailIdx, setCopiedEmailIdx] = useState<number | 'all' | null>(null);

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedDealId && !showColdEmailModal && !showAddModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowColdEmailModal(false);
        setShowAddModal(false);
        setSelectedDealId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedDealId, showColdEmailModal, showAddModal]);

  const selectedDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === selectedDealId) ?? null,
    [deals, selectedDealId]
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
        emailTargetDeal?.painPoints[0] ?? 'ข้อมูลการติดตามลูกค้ากระจัดกระจายและปิดดีลช้า',
        persona
      ),
    [emailTargetDeal, persona]
  );

  const productSuggestion = useMemo(
    () => (selectedDeal ? getProductSuggestion(selectedDeal) : null),
    [selectedDeal]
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

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 2600);
  };

  const copyTextSafe = async (text: string) => {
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

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importCsvDeals(text);
    showToast(`นำเข้า ${res.added} ดีลจากไฟล์ CSV เรียบร้อยแล้ว`);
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

  const handleCopyAction = async (text: string) => {
    await copyTextSafe(text);
    setCopiedAction(true);
    window.setTimeout(() => setCopiedAction(false), 1800);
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

  const handleSendToRolePlay = (deal: Deal) => {
    const roleLower = deal.contactRole.toLowerCase();
    const buyerLevel =
      roleLower.includes('director') ||
      roleLower.includes('owner') ||
      roleLower.includes('md')
        ? 'c_level'
        : roleLower.includes('purchasing')
        ? 'procurement'
        : roleLower.includes('manager') || roleLower.includes('head') || roleLower.includes('vp')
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
  };

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim()) return;
    const created = upsertDeal({
      company: newCompany,
      contactName: newContact || 'ผู้ติดต่อหลัก',
      contactRole: newRole || 'Decision Maker',
      value: Number(newValue) || 180000,
      temp: newTemp,
      stage: 'discovery',
      source: 'Manual Entry',
    });
    setShowAddModal(false);
    setNewCompany('');
    setNewContact('');
    setNewRole('');
    setNewValue('250000');
    setSelectedDealId(created.id);
    showToast(`เพิ่มดีล ${created.company} เข้า Pipeline แล้ว`);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Filter Tabs */}
        <div className="inline-flex w-fit items-center rounded-xl border border-slate-200/80 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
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
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tempFilter === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-md px-1.5 py-0.2 text-[11px] tabular-nums ${
                  tempFilter === tab.id
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาบริษัท, ผู้ติดต่อ..."
              className="h-9 w-full rounded-xl border border-slate-200/90 bg-white pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (!emailDealId && deals[0]) setEmailDealId(deals[0].id);
              setShowColdEmailModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100/70"
          >
            <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
            Cold Email
          </button>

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
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
            นำเข้า CSV
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-3.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            เพิ่มดีล
          </button>

          <HelpTip
            title="แถบจัดการ Pipeline CRM"
            what="กรอง ค้นหา สร้าง Cold Email 3 ขั้นตอน นำเข้าไฟล์ CSV และเพิ่มดีลลูกค้าใหม่"
            when="ใช้เมื่อต้องการเปิดการขายลูกค้าใหม่หรืออัปเดตสถานะ Hot / Warm / Cold"
            result="กด Cold Email เพื่อร่างอีเมลตาม Persona หรือคลิกแถวเพื่อดู Product Suggestion & Case Study"
          />
        </div>
      </div>

      {/* Transient Confirmation Banner */}
      {statusMessage ? (
        <div className="flex items-center gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-2.5 text-xs font-medium text-blue-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" strokeWidth={1.75} />
          {statusMessage}
        </div>
      ) : null}

      {/* Attio-Style Clean Data Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                <th className="px-6 py-3.5">บริษัท / ผู้ติดต่อ</th>
                <th className="px-4 py-3.5">ระดับ</th>
                <th className="px-4 py-3.5">ขั้นตอน</th>
                <th className="px-4 py-3.5 text-right">มูลค่า (THB)</th>
                <th className="px-4 py-3.5">ผู้ดูแล</th>
                <th className="px-4 py-3.5">ติดตามถัดไป</th>
                <th className="px-6 py-3.5 text-right">ตรวจสอบ</th>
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
                  return (
                    <tr
                      key={deal.id}
                      onClick={() => {
                        setSelectedDealId(deal.id);
                        setActiveTone('friendly');
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-6 py-3.5">
                        <p className="max-w-[260px] truncate font-medium text-slate-900">
                          {deal.company}
                        </p>
                        <p className="max-w-[260px] truncate text-xs text-slate-500">
                          {deal.contactName} · {deal.contactRole}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tempInfo.badge}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                          />
                          {tempInfo.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {STAGE_LABELS[deal.stage]}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                        {formatThb(deal.value)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {deal.owner}
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums">
                        <span
                          className={
                            deal.isOverdue
                              ? 'font-semibold text-rose-600'
                              : 'text-slate-500'
                          }
                        >
                          {deal.nextFollowUpDate}
                          {deal.isOverdue ? ' · เลยกำหนด' : ''}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <span className="text-xs font-medium text-blue-600">
                          ดูรายละเอียด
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

      {/* Slide-Over Deal Inspector */}
      {selectedDeal ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
            onClick={() => setSelectedDealId(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`รายละเอียดดีล ${selectedDeal.company}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl"
          >
            {/* Inspector Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-6 py-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${TEMP_META[selectedDeal.temp].badge}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${TEMP_META[selectedDeal.temp].dot}`}
                    />
                    {TEMP_META[selectedDeal.temp].label}
                  </span>
                  <span className="text-xs text-slate-400">
                    {STAGE_LABELS[selectedDeal.stage]}
                  </span>
                </div>
                <h2 className="mt-2 truncate text-base font-semibold text-slate-900">
                  {selectedDeal.company}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedDeal.contactName} ({selectedDeal.contactRole}) ·{' '}
                  {selectedDeal.phone}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDealId(null)}
                aria-label="ปิดหน้าต่าง Inspector"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Inspector Body (Clean Hairline Dividers, Zero Nested Boxes) */}
            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6">
              {/* Deal Key Stats */}
              <div className="grid grid-cols-3 gap-4 py-4">
                <div>
                  <p className="text-[11px] text-slate-400">มูลค่าดีล</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                    {formatThb(selectedDeal.value)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">ผู้ดูแล</p>
                  <p className="mt-0.5 text-sm font-medium text-slate-800">
                    {selectedDeal.owner}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">ติดตามถัดไป</p>
                  <p
                    className={`mt-0.5 text-sm font-medium tabular-nums ${
                      selectedDeal.isOverdue ? 'text-rose-600' : 'text-slate-800'
                    }`}
                  >
                    {selectedDeal.nextFollowUpDate}
                  </p>
                </div>
              </div>

              {/* Pre-Meeting Brief */}
              <section className="py-5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    Pre-Meeting Brief
                  </h3>
                  <HelpTip
                    title="Pre-Meeting Brief"
                    what="สรุปบริบทสำคัญและ Pain Point ของลูกค้าก่อนโทรหรือเข้าพบ"
                    when="อ่านทบทวน 30 วินาทีก่อนเริ่มคุยกับลูกค้า"
                    result="ช่วยให้เปิดบทสนทนาได้ตรงจุดโดยไม่ต้องไล่อ่านประวัติยาว"
                  />
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                  {selectedDeal.preMeetingBrief}
                </p>
                {selectedDeal.painPoints.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {selectedDeal.painPoints.map((pt, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-600"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>

              {/* Stage 2: Product Suggestion & Case Study */}
              {productSuggestion ? (
                <section className="py-5">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                    <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                      Product Suggestion & Case Study
                    </h3>
                  </div>
                  <p className="mt-2.5 text-sm font-semibold text-blue-700">
                    {productSuggestion.packageName}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {productSuggestion.fitReason}
                  </p>
                  <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5">
                    <p className="text-xs font-semibold text-slate-800">
                      {productSuggestion.caseStudyTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {productSuggestion.caseStudyOutcome}
                    </p>
                  </div>
                </section>
              ) : null}

              {/* Next Best Action (3 Tones) */}
              <section className="py-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    Next Best Action
                  </h3>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                    {(
                      [
                        { id: 'formal', label: 'ทางการ' },
                        { id: 'friendly', label: 'เป็นกันเอง' },
                        { id: 'direct', label: 'ตรงประเด็น' },
                      ] as const
                    ).map((tone) => (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => setActiveTone(tone.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          activeTone === tone.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        {tone.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="mt-3 rounded-xl bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700">
                  {selectedDeal.nextBestActions[activeTone]}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    handleCopyAction(selectedDeal.nextBestActions[activeTone])
                  }
                  className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  {copiedAction ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                      คัดลอกข้อความแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                      คัดลอกข้อความ
                    </>
                  )}
                </button>
              </section>

              {/* Objection & Rebuttal */}
              <section className="py-5">
                <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                  Objection & Rebuttal
                </h3>
                <p className="mt-2 text-xs font-medium text-rose-700">
                  ข้อโต้แย้ง: {selectedDeal.objection}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {selectedDeal.rebuttal}
                </p>
                <button
                  type="button"
                  onClick={() => handleSendToRolePlay(selectedDeal)}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70"
                >
                  <Headphones className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ซ้อมแก้มือข้อโต้แย้งนี้ใน Role-Play
                </button>
              </section>
            </div>

            {/* Sticky Footer */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 px-6 py-4">
              <button
                type="button"
                onClick={() => downloadDealIcs(selectedDeal)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <CalendarPlus className="h-4 w-4" strokeWidth={1.75} />
                นัดในปฏิทิน (.ics)
              </button>

              <button
                type="button"
                onClick={() => {
                  markDealContacted(selectedDeal.id);
                  showToast(`อัปเดตสถานะติดต่อ ${selectedDeal.company} แล้ว`);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
              >
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                บันทึกว่าติดต่อแล้ว
              </button>
            </div>
          </aside>
        </>
      ) : null}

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
              <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
                <div>
                  <p className="text-[11px] font-medium text-blue-600">
                    Stage 1–2 · Cold Email Generator
                  </p>
                  <h2 className="text-base font-semibold text-slate-900">
                    ชุด Cold Email 3 ขั้นตอนตาม Business Persona
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowColdEmailModal(false)}
                  aria-label="ปิดหน้าต่าง Cold Email"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="border-b border-slate-100 px-6 py-3.5">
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

              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6">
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
                            <Check className="h-3 w-3 text-emerald-600" strokeWidth={2} />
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

              <div className="flex items-center justify-between border-t border-slate-200/80 px-6 py-4">
                <span className="text-xs text-slate-500">
                  ผู้ส่ง: {persona.companyName.trim() || 'Crystal Sales OS (ค่าเริ่มต้น)'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyColdEmail('all')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs hover:opacity-95"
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
              <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
                <h2 className="text-base font-semibold text-slate-900">
                  เพิ่มดีลเข้า Pipeline
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="space-y-4 px-6 py-5">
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
                <div className="grid grid-cols-2 gap-3">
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
                <div className="grid grid-cols-2 gap-3">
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

              <div className="flex justify-end gap-2 border-t border-slate-200/80 px-6 py-4">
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
