'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileText,
  Headphones,
  Loader2,
  RefreshCw,
  Target,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import {
  formatDuration,
  formatPercent,
  formatThb,
} from '@/lib/formatters';
import type { LeadTemp } from '@/lib/types';
import type {
  MeetingConfig,
  MeetingType,
  MomAnalysisResult,
} from './recordTypes';

export interface MomResultPanelProps {
  result: MomAnalysisResult;
  meetingType: MeetingType;
  meetingCfg: MeetingConfig;
  company: string;
  onCompanyChange: (val: string) => void;
  contactName: string;
  onContactNameChange: (val: string) => void;
  estimatedValue: number;
  onEstimatedValueChange: (val: number) => void;
  temp: LeadTemp;
  onTempChange: (val: LeadTemp) => void;
  editableTranscript: string;
  onEditableTranscriptChange: (val: string) => void;
  showTranscript: boolean;
  onToggleTranscript: () => void;
  onReanalyze: () => void;
  processing: boolean;
  savedDealId: string | null;
  onSaveToCrm: () => void;
  onRematchRolePlay: () => void;
}

export function MomResultPanel({
  result,
  meetingType,
  meetingCfg,
  company,
  onCompanyChange,
  contactName,
  onContactNameChange,
  estimatedValue,
  onEstimatedValueChange,
  temp,
  onTempChange,
  editableTranscript,
  onEditableTranscriptChange,
  showTranscript,
  onToggleTranscript,
  onReanalyze,
  processing,
  savedDealId,
  onSaveToCrm,
  onRematchRolePlay,
}: MomResultPanelProps) {
  const isKieAi = result.aiSource === 'kie-ai';

  const subScores = [
    { label: 'Opening & Context', score: result.mom.subScores.opening },
    {
      label:
        meetingType === 'first_meeting'
          ? 'Discovery & Pain Depth'
          : 'Value & ROI Framing',
      score: result.mom.subScores.discovery,
    },
    { label: 'Objection Handling', score: result.mom.subScores.objection },
    {
      label:
        meetingType === 'first_meeting'
          ? 'Proposal Booking'
          : 'PO / Closing Commit',
      score: result.mom.subScores.nextStep,
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Formal MoM Document */}
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-sm font-semibold text-slate-900">
                {meetingCfg.momTitle}
              </h2>
              <HelpTip
                title="สรุปบันทึกการประชุม (MoM)"
                what="แสดงสรุปประเด็นสำคัญ ปัญหาลูกค้า ข้อโต้แย้ง และขั้นตอนถัดไปจากข้อความจริงที่วิเคราะห์"
                when="ตรวจสอบและแก้ไขชื่อบริษัท ผู้ติดต่อ หรือมูลค่าดีลก่อนกดบันทึกเข้า CRM"
                result="ส่งต่อข้อมูลเข้า Pipeline CRM และหน้าสร้างใบเสนอราคาได้ทันทีโดยไม่ต้องพิมพ์ซ้ำ"
              />
            </div>
            <p className="mt-0.5 break-words text-xs text-slate-500 tabular-nums">
              แหล่งข้อมูล: {result.sourceLabel}
              {result.fileSizeLabel ? ` (${result.fileSizeLabel})` : ''} ·{' '}
              {formatDuration(result.durationSec)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {result.isSampleDemo ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                ข้อมูลตัวอย่าง
              </span>
            ) : null}

            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                isKieAi
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-slate-100 text-slate-700'
              }`}
            >
              {isKieAi ? 'AI (Kie.ai)' : 'Smart Template'}
            </span>

            <HelpTip
              title="แหล่งสร้างผลลัพธ์ (AI Source)"
              what="ระบุอย่างตรงไปตรงมาว่าสรุป MoM ชุดนี้สร้างจากโมเดล AI (Kie.ai) หรือสูตร Smart Template ในเบราว์เซอร์"
              when="ตรวจสอบได้ทุกครั้งที่มีการวิเคราะห์ข้อความหรือถอดเสียง"
              result="หากไม่ได้ตั้งค่า API Key หรือเรียก Kie.ai ไม่สำเร็จ ระบบจะแสดงป้าย Smart Template ตามจริงเสมอ"
            />
          </div>
        </div>

        {result.fallbackNotice ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
            {result.fallbackNotice}
          </div>
        ) : null}

        {/* Editable CRM Fields */}
        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="mom-company-input"
              className="mb-1 block text-[11px] font-medium text-slate-600"
            >
              บริษัทลูกค้า
            </label>
            <input
              id="mom-company-input"
              value={company}
              onChange={(e) => onCompanyChange(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="mom-contact-input"
              className="mb-1 block text-[11px] font-medium text-slate-600"
            >
              ผู้ติดต่อ
            </label>
            <input
              id="mom-contact-input"
              value={contactName}
              onChange={(e) => onContactNameChange(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="mom-value-input"
              className="mb-1 block text-[11px] font-medium text-slate-600"
            >
              มูลค่าประเมิน (บาท)
            </label>
            <input
              id="mom-value-input"
              type="number"
              min={0}
              value={estimatedValue}
              onChange={(e) =>
                onEstimatedValueChange(Math.max(0, Number(e.target.value) || 0))
              }
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="mom-temp-select"
              className="mb-1 block text-[11px] font-medium text-slate-600"
            >
              ระดับความพร้อม (Temp)
            </label>
            <select
              id="mom-temp-select"
              value={temp}
              onChange={(e) => onTempChange(e.target.value as LeadTemp)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="hot">Hot</option>
              <option value="warm">Warm</option>
              <option value="cold">Cold</option>
            </select>
          </div>
        </div>

        {/* Structured Summary */}
        <div className="mt-5 divide-y divide-slate-100">
          <div className="py-3.5">
            <h3 className="text-xs font-semibold text-slate-900">
              สรุปสาระสำคัญ
            </h3>
            <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-700">
              {result.mom.summary}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 py-3.5 sm:grid-cols-2">
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-slate-900">
                {meetingCfg.leftListTitle}
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
                {result.mom.painPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                    <span className="min-w-0 break-words">{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-slate-900">
                {meetingCfg.rightListTitle}
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                {result.mom.objections.map((obj, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    <span className="min-w-0 break-words">{obj}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="py-3.5">
            <h3 className="text-xs font-semibold text-slate-900">
              {meetingCfg.nextStepTitle}
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
              {result.mom.nextSteps.map((ns, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                  <span className="min-w-0 break-words">{ns}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="py-4">
            <div className="flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
              <h3 className="text-xs font-semibold text-blue-700">
                Develop: สิ่งที่ผู้ขายควรเน้นต่อ
              </h3>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
              {meetingCfg.developItems.map((tip, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                  <span className="min-w-0 break-words">{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Collapsible Transcript Editor */}
          <div className="pt-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleTranscript}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-700"
              >
                {showTranscript ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                )}
                {showTranscript
                  ? 'ซ่อนข้อความต้นฉบับ'
                  : 'ดูหรือแก้ไขข้อความต้นฉบับเพื่อวิเคราะห์ใหม่'}
              </button>

              <HelpTip
                title="แก้ไขข้อความต้นฉบับ"
                what="เปิดดูหรือปรับแก้ข้อความสนทนาที่ใช้สรุป MoM ชุดนี้"
                when="ใช้เมื่อต้องการเติมรายละเอียดเพิ่มเติมหลังวางสายแล้วให้ระบบสรุปใหม่"
                result="อัปเดตหัวข้อสรุป คะแนนการสนทนา และข้อเสนอแนะตามข้อความที่แก้ไข"
              />
            </div>

            {showTranscript ? (
              <div className="mt-3 space-y-2.5">
                <textarea
                  rows={5}
                  value={editableTranscript}
                  onChange={(e) => onEditableTranscriptChange(e.target.value)}
                  placeholder="แก้ไขข้อความสนทนาจริง แล้วกดวิเคราะห์ใหม่..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={processing || !editableTranscript.trim()}
                    onClick={onReanalyze}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50"
                  >
                    {processing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    วิเคราะห์ MoM ใหม่จากข้อความนี้
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Right: Call Scorecard + CRM & Proposal Handoff */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Call Scorecard
              </h2>
              <HelpTip
                title="คะแนนคุณภาพการสนทนา"
                what="ประเมินความครบถ้วนของบทสนทนา 4 แกน ได้แก่ การเปิดประเด็น การสำรวจปัญหา การตอบข้อโต้แย้ง และการนัดหมายถัดไป"
                when="ดูหลังวิเคราะห์ข้อความหรือเสียงเสร็จเพื่อเช็กจุดที่ควรเสริมก่อนส่งใบเสนอราคา"
                result="คะแนนตั้งแต่ 80 ขึ้นไปถือว่าผ่านเกณฑ์มาตรฐาน หากต่ำกว่าแนะนำให้กดซ้อมใน Role-Play"
              />
            </div>

            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                result.mom.callScore >= 80
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {result.mom.callScore >= 80 ? 'ผ่านเกณฑ์ 80+' : 'แนะนำซ้อมเพิ่ม'}
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {result.mom.callScore}
            </span>
            <span className="text-sm text-slate-400 tabular-nums">/ 100</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            มูลค่าดีลประเมิน: {formatThb(estimatedValue)} · ขั้นเป้าหมาย:{' '}
            {meetingCfg.targetStageLabel}
          </p>

          <div className="mt-6 space-y-3.5">
            {subScores.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-slate-600">
                    {item.label}
                  </span>
                  <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                    {formatPercent(item.score)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${item.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action CTAs */}
        <div className="mt-8 space-y-2.5 border-t border-slate-100 pt-5">
          {savedDealId ? (
            <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-emerald-800">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600"
                    strokeWidth={1.75}
                  />
                  บันทึกดีลเข้า CRM ({meetingCfg.targetStageLabel}) แล้ว
                </span>
                <Link
                  href="/crm"
                  className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  เปิดดูใน CRM
                </Link>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/proposals?dealId=${encodeURIComponent(savedDealId)}`}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
                  สร้าง Proposal จากดีลนี้
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
                <HelpTip
                  title="สร้าง Proposal จากดีลนี้"
                  what="เปิดหน้าสร้างใบเสนอราคาพร้อมดึงข้อมูลบริษัท มูลค่าประเมิน และปัญหาลูกค้าจากดีลที่เพิ่งบันทึก"
                  when="กดทันทีหลังบันทึก MoM ลง CRM เสร็จเพื่อออกใบเสนอราคาต่อในขั้นตอนเดียว"
                  result="พาไปหน้า /proposals โดยเลือกดีลนี้ให้อัตโนมัติ"
                />
              </div>
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveToCrm}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Database className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">
                บันทึกเข้า CRM ({meetingCfg.targetStageLabel})
              </span>
            </button>
            <HelpTip
              title="บันทึกเข้า CRM"
              what="สร้างหรืออัปเดตดีลใน Pipeline CRM ด้วยข้อมูลจาก MoM ชุดนี้"
              when="กดเมื่อตรวจสอบชื่อลูกค้า มูลค่าประเมิน และสรุปเนื้อหาเรียบร้อยแล้ว"
              result="บันทึกดีลลง CRM ทันทีและเปิดปุ่มลัด สร้าง Proposal จากดีลนี้"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRematchRolePlay}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
            >
              <Headphones
                className="h-4 w-4 shrink-0 text-blue-600"
                strokeWidth={1.75}
              />
              <span className="truncate">ซ้อมแก้มือใน Role-Play</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            </button>
            <HelpTip
              title="ซ้อมแก้มือใน Role-Play"
              what="ส่งข้อโต้แย้งและบริบทของลูกค้ารายนี้ไปยังห้องซ้อมขาย AI"
              when="ใช้ก่อนโทรติดตามรอบถัดไปเพื่อซ้อมตอบข้อกังวลเรื่องราคาหรือเงื่อนไข"
              result="เปิดหน้า Role-Play Studio พร้อมตั้งค่าโจทย์ตามดีลนี้อัตโนมัติ"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
