'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Headphones,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { useSalesOS } from '@/lib/store';
import type { Deal, LeadTemp } from '@/lib/types';
import {
  STAGE_LABELS,
  TEMP_META,
  downloadDealIcs,
  downloadTextFile,
  formatThb,
} from '@/lib/formatters';

type ToneKey = 'formal' | 'friendly' | 'direct';

export default function PipelineCrmPage() {
  const router = useRouter();
  const {
    deals,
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

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const selectedDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === selectedDealId) ?? null,
    [deals, selectedDealId]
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
    setCopiedAction(true);
    window.setTimeout(() => setCopiedAction(false), 1800);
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
          <div className="relative flex-1 sm:w-64 sm:flex-none">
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
            what="กรอง ค้นหา นำเข้าไฟล์ CSV และเพิ่มดีลลูกค้าใหม่"
            when="ใช้เมื่อต้องการอัปเดตรายชื่อลูกค้าหรือคัดกรองกลุ่ม Hot / Warm / Cold"
            result="ตารางอัปเดตทันทีและคลิกแต่ละแถวเพื่อเปิดแถบ Inspector ทางขวา"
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
