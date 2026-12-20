'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileText,
  Headphones,
  Loader2,
  Plus,
  RefreshCw,
  Target,
  Trash2,
} from 'lucide-react';
import { AgentBadge, StateBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import {
  formatDuration,
  formatPercent,
  formatThb,
} from '@/lib/formatters';
import { analyzeCallScorecard } from '@/lib/salesIntelligence';
import {
  OBJECTION_CATEGORY_LABELS,
  type CallScorecardMetrics,
  type LeadTemp,
  type MeetingObjection,
  type MeetingSkills,
  type ObjectionCategory,
  type StuckQuestion,
} from '@/lib/types';
import type {
  MeetingConfig,
  MeetingType,
  MomAnalysisResult,
} from './recordTypes';

export interface SavedDataHubConfirmation {
  recordId: string;
  draftId: string;
  dealId: string;
  companyName: string;
}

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
  objections: MeetingObjection[];
  onObjectionCategoryChange: (index: number, category: ObjectionCategory) => void;
  stuckQuestions: StuckQuestion[];
  onToggleStuckAnswered: (index: number) => void;
  onAddStuckQuestion: (question: string) => void;
  onRemoveStuckQuestion: (index: number) => void;
  skills: MeetingSkills;
  callScorecard?: CallScorecardMetrics;
  savedHubResult: SavedDataHubConfirmation | null;
  onSaveToDataHub: () => void;
  onRematchRolePlay: () => void;
}

const OBJECTION_CATEGORIES: readonly ObjectionCategory[] = [
  'price',
  'product',
  'competitor',
  'timing',
  'trust',
  'other',
] as const;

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
  objections,
  onObjectionCategoryChange,
  stuckQuestions,
  onToggleStuckAnswered,
  onAddStuckQuestion,
  onRemoveStuckQuestion,
  skills,
  callScorecard,
  savedHubResult,
  onSaveToDataHub,
  onRematchRolePlay,
}: MomResultPanelProps) {
  const isKieAi = result.aiSource === 'kie-ai';
  const [newQuestionInput, setNewQuestionInput] = useState('');

  const scorecard =
    callScorecard ??
    analyzeCallScorecard(editableTranscript.trim() || result.transcript);

  const skillBars = [
    { label: 'Discovery (การค้นหาปัญหา)', score: skills.discovery },
    { label: 'Objection (การตอบข้อโต้แย้ง)', score: skills.objection },
    { label: 'Closing (การปิดนัด/ดีล)', score: skills.closing },
    { label: 'Rapport (การสร้างความไว้วางใจ)', score: skills.rapport },
  ];

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newQuestionInput.trim();
    if (!clean) return;
    onAddStuckQuestion(clean);
    setNewQuestionInput('');
  };

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Formal MoM Document */}
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <AgentBadge agent="A4" />
              <h2 className="truncate text-sm font-semibold text-slate-900">
                {meetingCfg.momTitle}
              </h2>
              <HelpTip
                title="สรุปบันทึกการประชุม (MoM — A4 Hub)"
                what="สกัดสรุปประเด็นสำคัญ Pain Points ข้อโต้แย้งแยกหมวดหมู่ และคำถามที่ลูกค้าถามติดขัด เพื่อส่งต่อไปยัง A5-A10"
                when="ตรวจสอบชื่อบริษัท ผู้ติดต่อ หมวดข้อโต้แย้ง และคำถามที่ติดก่อนกด Save to Data Hub"
                result="บันทึกเข้าศูนย์กลาง A4 สร้างร่าง A5 ใน CRM และอัปเดตข้อมูลให้ A6-A10 ทันที"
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
                {meetingCfg.rightListTitle} (แยกหมวดหมู่ A4)
              </h3>
              <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700">
                {objections.map((obj, i) => (
                  <li
                    key={i}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5"
                  >
                    <p className="break-words text-slate-800">{obj.text}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10.5px] text-slate-500">
                        หมวดหมู่:
                      </span>
                      <select
                        aria-label={`หมวดหมู่ข้อโต้แย้ง ${i + 1}`}
                        value={obj.category}
                        onChange={(e) =>
                          onObjectionCategoryChange(
                            i,
                            e.target.value as ObjectionCategory
                          )
                        }
                        className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                      >
                        {OBJECTION_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {OBJECTION_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Stuck Questions (Editable for A9 & A8) */}
          <div className="py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-semibold text-slate-900">
                  คำถามที่ลูกค้าถาม / จุดที่เซลส์ติด (ส่งต่อ A9 Quiz & A8)
                </h3>
                <HelpTip
                  title="คำถามที่ติดในห้องประชุม (Stuck Questions)"
                  what="รายการคำถามเชิงเทคนิค ราคา หรือเงื่อนไขที่ลูกค้าถามระหว่างคุย"
                  when="ตรวจสอบหรือเพิ่มคำถามที่ยังตอบไม่คล่องก่อนกด Save to Data Hub"
                  result="ส่งข้อมูลไปสร้างแบบทดสอบ A9 และวิเคราะห์ช่องว่างสินค้าใน A8 อัตโนมัติ"
                />
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {stuckQuestions.length} รายการ
              </span>
            </div>

            {stuckQuestions.length > 0 ? (
              <ul className="mt-2.5 space-y-2">
                {stuckQuestions.map((sq, idx) => (
                  <li
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 flex-1 break-words text-slate-800">
                      {sq.question}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleStuckAnswered(idx)}
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                          sq.answered
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {sq.answered ? 'ตอบได้แล้ว' : 'ยังไม่คล่อง'}
                      </button>
                      <button
                        type="button"
                        aria-label={`ลบคำถามที่ ${idx + 1}`}
                        onClick={() => onRemoveStuckQuestion(idx)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/60 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-400">
                ยังไม่พบคำถามเฉพาะเจาะจงในบทสนทนา — สามารถพิมพ์เพิ่มด้านล่างได้
              </p>
            )}

            <form
              onSubmit={handleAddQuestion}
              className="mt-2.5 flex items-center gap-2"
            >
              <input
                type="text"
                value={newQuestionInput}
                onChange={(e) => setNewQuestionInput(e.target.value)}
                placeholder="เพิ่มคำถามที่ลูกค้าถามติด เช่น รองรับการเชื่อม ERP SAP หรือไม่..."
                className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newQuestionInput.trim()}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                เพิ่มคำถาม
              </button>
            </form>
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
                Develop: สิ่งที่ผู้ขายควรเน้นต่อ ({meetingType === 'first_meeting' ? 'First Meeting' : 'Proposal Meeting'})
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

      {/* Right: Call Scorecard (4 Skills) + A4 -> A5-A10 Data Hub Handoff */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Call Scorecard (4 ทักษะ A4)
              </h2>
              <HelpTip
                title="คะแนนคุณภาพการสนทนา 4 แกน"
                what="ประเมิน Discovery, Objection, Closing และ Rapport (0-100) เพื่อส่งเข้าแผน Coaching A7 และโจทย์ฝึกซ้อม A10"
                when="ตรวจสอบหลังวิเคราะห์ข้อความหรือเสียงเสร็จก่อนบันทึกลง Data Hub"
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
            มูลค่าดีลประเมิน: {formatThb(estimatedValue)} · ขั้นเป้าหมาย A5:{' '}
            {meetingCfg.targetStageLabel}
          </p>

          <div className="mt-6 space-y-3.5">
            {skillBars.map((item) => (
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

          {/* Call Scorecard: 80/20 Talk Ratio & Anti-Interrogation */}
          <div className="mt-6 space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <BarChart3
                  className="h-3.5 w-3.5 shrink-0 text-blue-600"
                  strokeWidth={1.75}
                />
                <h3 className="truncate text-xs font-semibold text-slate-900">
                  Call Scorecard (วิเคราะห์จังหวะการคุย 80/20 & Anti-Interrogation)
                </h3>
                <HelpTip
                  title="วิเคราะห์จังหวะการคุย 80/20 & Anti-Interrogation"
                  what="วัดสัดส่วนการพูดของเซลส์เทียบลูกค้า การไม่ยิงคำถามติดกันแบบสอบปากคำ (Q->A->Comment) และการเชื่อมโยงผลลัพธ์แทนการอ่านสเปก"
                  when="ตรวจสอบอัตโนมัติจากข้อความบทสนทนาจริง (ยิ่งระบุผู้พูด เซลส์:/ลูกค้า: ยิ่งแม่นยำ)"
                  result="ช่วยให้หัวหน้าทีมขายโค้ชจังหวะการฟังและตั้งคำถามได้อย่างตรงจุด"
                />
              </div>

              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                  scorecard.overallScore >= 80
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : scorecard.overallScore >= 60
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                รวม {scorecard.overallScore}/100
              </span>
            </div>

            {/* Talk Ratio Rep vs Customer */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-700">
                  อัตราพูดของเซลส์ vs ลูกค้า
                </span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {scorecard.talkRatioRepPct}% / {scorecard.talkRatioCustomerPct}%
                  <span
                    className={`ml-1.5 font-normal ${
                      scorecard.talkRatioRepPct <= 35
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    (เป้า &lt;=35%)
                  </span>
                </span>
              </div>
              <div
                aria-label={`สัดส่วนการพูด เซลส์ ${scorecard.talkRatioRepPct}% ลูกค้า ${scorecard.talkRatioCustomerPct}%`}
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
              >
                <div
                  className={`h-full transition-all ${
                    scorecard.talkRatioRepPct <= 35
                      ? 'bg-blue-600'
                      : 'bg-amber-500'
                  }`}
                  style={{ width: `${scorecard.talkRatioRepPct}%` }}
                />
                <div
                  className="h-full bg-slate-900/80 transition-all"
                  style={{ width: `${scorecard.talkRatioCustomerPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-slate-500 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      scorecard.talkRatioRepPct <= 35
                        ? 'bg-blue-600'
                        : 'bg-amber-500'
                    }`}
                  />
                  เซลส์ {scorecard.talkRatioRepPct}%
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-900/80" />
                  ลูกค้า {scorecard.talkRatioCustomerPct}%
                </span>
              </div>
            </div>

            {/* 3 Core Coaching Metrics */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                <p className="text-[10px] font-medium leading-tight text-slate-500">
                  Anti-Interrogation
                  <span className="block text-[9.5px] text-slate-400">
                    (Q-&gt;A-&gt;Comment)
                  </span>
                </p>
                <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                  {scorecard.antiInterrogationScore}
                  <span className="ml-0.5 text-[10.5px] font-normal text-slate-400">
                    /100
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                <p className="text-[10px] font-medium leading-tight text-slate-500">
                  Outcome vs Feature-Dump
                  <span className="block text-[9.5px] text-slate-400">
                    (ผลลัพธ์เทียบสเปก)
                  </span>
                </p>
                <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                  {scorecard.outcomeVsSpecScore}
                  <span className="ml-0.5 text-[10.5px] font-normal text-slate-400">
                    /100
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                <p className="text-[10px] font-medium leading-tight text-slate-500">
                  จำนวนคำถาม
                  <span className="block text-[9.5px] text-slate-400">
                    (คำถามเปิดคัดกรอง)
                  </span>
                </p>
                <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                  {scorecard.questionCount}
                  <span className="ml-0.5 text-[10.5px] font-normal text-slate-500">
                    ข้อ
                  </span>
                </p>
              </div>
            </div>

            {/* Thai Coaching Verdict */}
            <div
              className={`rounded-lg border px-3 py-2 text-[11.5px] leading-relaxed ${
                scorecard.overallScore >= 80
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : scorecard.overallScore >= 60
                    ? 'border-blue-200 bg-blue-50/70 text-slate-800'
                    : 'border-amber-200 bg-amber-50/80 text-amber-900'
              }`}
            >
              <span className="font-semibold">คำแนะนำโค้ช: </span>
              {scorecard.verdict}
            </div>
          </div>
        </div>

        {/* Action CTAs */}
        <div className="mt-8 space-y-2.5 border-t border-slate-100 pt-5">
          {savedHubResult ? (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600"
                    strokeWidth={1.75}
                  />
                  บันทึกลง Data Hub แล้ว ({savedHubResult.companyName})
                </span>
                <StateBadge state="applied" label="Synced A4 -> A5-A10" />
              </div>

              <p className="text-[11px] leading-relaxed text-emerald-800">
                ระบบสร้างร่างอัปเดต CRM (A5 Draft) และอัปเดตคะแนน/สัญญาณให้ A6–A10 เรียบร้อยแล้ว
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link
                  href={`/crm?dealId=${encodeURIComponent(savedHubResult.dealId)}`}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/60"
                >
                  ตรวจร่าง A5 ใน CRM
                  <ArrowRight className="h-3 w-3" strokeWidth={2} />
                </Link>
                <Link
                  href="/insights"
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/60"
                >
                  ดู Insights (A6 & A8)
                  <ArrowRight className="h-3 w-3" strokeWidth={2} />
                </Link>
                <Link
                  href="/team"
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/60"
                >
                  ดู Coaching (A7 & A9)
                  <ArrowRight className="h-3 w-3" strokeWidth={2} />
                </Link>
                <Link
                  href={`/proposals?dealId=${encodeURIComponent(savedHubResult.dealId)}`}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
                  สร้าง Proposal
                </Link>
              </div>
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveToDataHub}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Database className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">
                Save to Data Hub (A4 -&gt; A5-A10)
              </span>
            </button>
            <HelpTip
              title="Save to Data Hub (A4 -> A5-A10)"
              what="บันทึก MeetingRecord ลงศูนย์กลางข้อมูล A4 เพื่อสร้างร่างอัปเดต CRM (A5) และป้อนข้อมูลจริงให้ A6–A10"
              when="กดเมื่อตรวจชื่อบริษัท พนักงานขาย ข้อโต้แย้ง และคำถามที่ติดเรียบร้อยแล้ว"
              result="สร้าง A5 Draft รออนุมัติในหน้า /crm และอัปเดตแผนพัฒนา A7 ทันที"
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
