'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Plus,
  Trash2,
} from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { formatNumber } from '@/lib/formatters';
import { useSalesOS } from '@/lib/store';

const SHADOW_PREFIX = '[Shadow Coach] ';

const QUICK_TOPICS: readonly { label: string; topic: string; hint: string }[] = [
  {
    label: 'รับมือข้อโต้แย้งราคา',
    topic: 'วิธีรับมือข้อโต้แย้งเรื่องราคาแพงเกินงบ',
    hint: 'เช่น ห้ามรีบลดราคาทันที ให้ถามกลับว่าลูกค้าเทียบกับต้นทุนปัญหาที่เสียอยู่ต่อเดือนเท่าไร แล้วค่อยเสนอแพ็กเกจเริ่มต้น...',
  },
  {
    label: 'เปิดการขาย B2B',
    topic: 'สคริปต์เปิดการขายลูกค้า B2B รอบ First Meeting',
    hint: 'เช่น เริ่มจากถาม KPI หลักของทีมในไตรมาสนี้ก่อนพูดเรื่องสินค้า และสรุป Pain Point 3 ข้อให้ลูกค้ายืนยันก่อนจบสาย...',
  },
  {
    label: 'ปิดการขายรอบ Proposal',
    topic: 'เทคนิคปิดดีลและนัดวันตัดสินใจรอบ Proposal',
    hint: 'เช่น เสนอ 3 แพ็กเกจเทียบกัน ชี้แพ็กเกจกลางเป็นตัวเลือกที่คุ้มสุด และล็อกวันติดตามผลกับผู้มีอำนาจตัดสินใจในห้องประชุมเลย...',
  },
];

function formatThaiShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '-';
  try {
    return new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    }).format(new Date(ms));
  } catch {
    return iso.slice(0, 10);
  }
}

function stripShadowPrefix(name: string): string {
  return name.startsWith(SHADOW_PREFIX)
    ? name.slice(SHADOW_PREFIX.length).trim()
    : name;
}

export function ShadowLearningCard() {
  const { knowledge, addProductFile, removeProductFile, cloudSession } =
    useSalesOS();

  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const shadowPlaybooks = useMemo(
    () =>
      knowledge.productFiles.filter((f) => f.name.startsWith(SHADOW_PREFIX)),
    [knowledge.productFiles]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanTopic = topic.trim();
    const cleanNotes = notes.trim();

    if (!cleanTopic) {
      setErrorMsg('กรุณาระบุหัวข้อการโค้ชก่อนบันทึก');
      return;
    }
    if (!cleanNotes) {
      setErrorMsg('กรุณาวางบันทึกการโค้ชหรือแนวทางการสอนทีมขายก่อนบันทึก');
      return;
    }

    const res = addProductFile({
      name: `${SHADOW_PREFIX}${cleanTopic}`,
      text: cleanNotes,
    });

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    setTopic('');
    setNotes('');
    setSuccessMsg(
      cloudSession
        ? `บันทึก "${cleanTopic}" แล้ว ระบบซิงก์ขึ้น Supabase Cloud และส่งต่อให้ A3 / A8 / A10 อัตโนมัติ`
        : `บันทึก "${cleanTopic}" แล้ว ระบบส่งต่อให้ A3 / A8 / A10 ใช้งานทันที`
    );
  };

  const handleApplyQuickTopic = (item: (typeof QUICK_TOPICS)[number]) => {
    setTopic(item.topic);
    if (!notes.trim()) {
      setNotes('');
    }
    setErrorMsg(null);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
            <BrainCircuit className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <AgentBadge agent="A8" variant="header" size="sm" />
              <h2 className="truncate text-sm font-semibold text-slate-900">
                A8 · Shadow Learning — สอนสไตล์ Sales Manager
              </h2>
              <HelpTip
                title="A8 Shadow Learning — สอนสไตล์การโค้ชของหัวหน้าทีม"
                what="บันทึกเทคนิคการสอน คำแนะนำตอนประชุมทีม หรือแนวทางตอบข้อโต้แย้งในแบบฉบับของ Sales Manager เข้าคลังความรู้ของทีม"
                when="ใช้หลังประชุมทีมขาย 1-on-1 หรือเมื่ออยากให้ AI ช่วยโค้ชลูกทีมและเสนอแนวทางขายให้ตรงสไตล์ของบริษัท"
                result="ระบบบันทึกด้วยป้าย [Shadow Coach] ซิงก์ขึ้น Supabase Cloud อัตโนมัติ และป้อนเข้า A3 (จับคู่สินค้า), A8 (โค้ชทีม) และ A10 (Role-Play)"
              />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              วางบันทึกการโค้ชจริงของหัวหน้าทีมเพื่อให้ AI เรียนรู้วิธีขายและวิธีตอบข้อโต้แย้งขององค์กร
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-[#EFF4FF] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
            <BookOpenCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            Playbook {formatNumber(shadowPlaybooks.length)} รายการ
          </span>
          <span className="hidden items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 sm:inline-flex">
            <Cloud className="h-3 w-3 text-emerald-600" strokeWidth={1.75} />
            {cloudSession ? 'ซิงก์ Cloud อัตโนมัติ' : 'ป้อนเข้า A3 · A8 · A10'}
          </span>
        </div>
      </div>

      <div className="space-y-4 p-5 sm:p-6">
        {/* Feedback Banners */}
        {errorMsg ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              strokeWidth={1.75}
            />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {successMsg ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              strokeWidth={1.75}
            />
            <span>{successMsg}</span>
          </div>
        ) : null}

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              เพิ่มแนวทางการโค้ชจาก Sales Manager
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400">หัวข้อตัวอย่าง:</span>
              {QUICK_TOPICS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleApplyQuickTopic(item)}
                  className="rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-blue-300 hover:bg-[#EFF4FF] hover:text-[#1D4ED8]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="shadow-coach-topic"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                หัวข้อการโค้ช / สถานการณ์การขาย
              </label>
              <input
                id="shadow-coach-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="เช่น วิธีรับมือลูกค้าขอลดราคา 20%, การเปิดการขายลูกค้าองค์กร B2B"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="shadow-coach-notes"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                บันทึกคำแนะนำ / สไตล์การโค้ชจริงของหัวหน้าทีม
              </label>
              <textarea
                id="shadow-coach-notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="วางสรุปจากการประชุมทีมขาย คำพูดตัวอย่างที่หัวหน้าทีมใช้ปิดดีล หรือสิ่งที่ห้ามพูดกับลูกค้าในสถานการณ์นี้..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500">
              บันทึกในชื่อ <span className="font-mono text-slate-700">[Shadow Coach]</span> เพื่อป้อนบริบทเข้า A3 · A8 · A10 อัตโนมัติ
            </span>
            <button
              type="submit"
              disabled={!topic.trim() || !notes.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              บันทึกให้ AI เรียนรู้สไตล์ทีม
            </button>
          </div>
        </form>

        {/* Saved Shadow Coach Playbooks List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700 tabular-nums">
              คลังสไตล์การโค้ชที่ AI กำลังเรียนรู้ ({formatNumber(shadowPlaybooks.length)} รายการ)
            </h3>
            {shadowPlaybooks.length > 0 ? (
              <span className="text-[11px] text-slate-400">
                เชื่อมโยงกับ A3 Proposal · A8 Coach · A10 Role-Play
              </span>
            ) : null}
          </div>

          {shadowPlaybooks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center">
              <p className="text-xs font-medium text-slate-700">
                ยังไม่มีบันทึกสไตล์การโค้ชของ Sales Manager
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                พิมพ์หัวข้อและวางบันทึกจากการสอนทีมด้านบน เพื่อให้ AI จดจำวิธีขายและแนวทางรับมือข้อโต้แย้งของทีมคุณ
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white">
              {shadowPlaybooks.map((item) => {
                const displayTitle = stripShadowPrefix(item.name);
                const isExpanded = Boolean(expandedIds[item.id]);
                const isLong = item.text.length > 180;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-slate-50/60"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-blue-200/80 bg-[#EFF4FF] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D4ED8]">
                            Shadow Coach
                          </span>
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {displayTitle}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          บันทึกเมื่อ {formatThaiShortDate(item.addedAt)} ·{' '}
                          {formatNumber(item.text.length)} ตัวอักษร
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {isLong ? (
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50"
                          >
                            {isExpanded ? (
                              <>
                                ย่อลง
                                <ChevronUp className="h-3 w-3" strokeWidth={1.75} />
                              </>
                            ) : (
                              <>
                                อ่านเต็ม
                                <ChevronDown className="h-3 w-3" strokeWidth={1.75} />
                              </>
                            )}
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => removeProductFile(item.id)}
                          aria-label={`ลบแนวทางโค้ช ${displayTitle}`}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                          ลบ
                        </button>
                      </div>
                    </div>

                    <p
                      className={`whitespace-pre-line text-xs leading-relaxed text-slate-600 ${
                        isExpanded ? '' : 'line-clamp-2'
                      }`}
                    >
                      {item.text}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
