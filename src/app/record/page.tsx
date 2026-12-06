'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileAudio,
  Headphones,
  Loader2,
  Mic,
  Play,
  Square,
  Target,
  Upload,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { useSalesOS } from '@/lib/store';
import type { DealStage, LeadTemp } from '@/lib/types';
import { formatDuration, formatThb } from '@/lib/formatters';

type MeetingType = 'first_meeting' | 'proposal_meeting';

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal?: boolean;
    0?: { transcript?: string };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface TranscribeMom {
  summary: string;
  company: string;
  contactName: string;
  painPoints: string[];
  objections: string[];
  nextSteps: string[];
  recommendedTemp: LeadTemp;
  estimatedValue: number;
  callScore: number;
}

interface TranscribeResult {
  mode: 'live' | 'demo';
  filename: string;
  durationSec: number;
  transcript: string;
  segments: Array<{ speaker: string; time: string; text: string }>;
  mom: TranscribeMom;
}

const MEETING_CONFIG: Record<
  MeetingType,
  {
    label: string;
    momTitle: string;
    leftListTitle: string;
    rightListTitle: string;
    nextStepTitle: string;
    targetStage: DealStage;
    targetStageLabel: string;
    developItems: string[];
  }
> = {
  first_meeting: {
    label: 'First Meeting (สำรวจปัญหา)',
    momTitle: 'First Meeting MoM — สำรวจปัญหา & Pain Map',
    leftListTitle: 'Pain Points ที่ค้นพบ',
    rightListTitle: 'ข้อกังวลเบื้องต้นของลูกค้า',
    nextStepTitle: 'Next Steps สู่รอบ Proposal',
    targetStage: 'proposal',
    targetStageLabel: 'Proposal (เสนอราคา)',
    developItems: [
      'ควรถามเจาะมูลค่าความเสียหายต่อเดือน (Cost of Inaction) ให้ชัดก่อนรีบเล่าฟีเจอร์',
      'ทวนอำนาจการตัดสินใจและกรอบงบประมาณให้ครบก่อนปิดนัดนำเสนอราคา (Proposal)',
    ],
  },
  proposal_meeting: {
    label: 'Proposal Meeting (เสนอราคา & ปิดดีล)',
    momTitle: 'Proposal Meeting MoM — เสนอราคา & เงื่อนไขปิดดีล',
    leftListTitle: 'คุณค่าและแพ็กเกจที่ลูกค้าอนุมัติ',
    rightListTitle: 'เงื่อนไขราคา / ข้อต่อรองก่อนเซ็นสัญญา',
    nextStepTitle: 'Closing Actions & เงื่อนไขออก PO',
    targetStage: 'negotiation',
    targetStageLabel: 'Negotiation (เจรจาปิดดีล)',
    developItems: [
      'หลีกเลี่ยงการลดราคาตรงๆ ให้ใช้สิทธิ์หักภาษี 200% และแถม Onboarding 14 วันปิดช่องว่างแทน',
      'ยืนยันวันเซ็น PO และผู้มีอำนาจลงนามให้ชัดเจนก่อนวางสายทุกครั้ง',
    ],
  },
};

export default function RecordMomPage() {
  const router = useRouter();
  const { upsertDeal, setRematchContext, kieSettings } = useSalesOS();

  const [meetingType, setMeetingType] = useState<MeetingType>('first_meeting');
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<TranscribeResult | null>(null);

  // Editable MoM fields for 1-Click CRM Upsert
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [temp, setTemp] = useState<LeadTemp>('hot');
  const [estimatedValue, setEstimatedValue] = useState(480000);
  const [showTranscript, setShowTranscript] = useState(false);
  const [savedDealId, setSavedDealId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeMeetingCfg = MEETING_CONFIG[meetingType];

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const hydrateResult = (data: TranscribeResult) => {
    setResult(data);
    setCompany(data.mom.company);
    setContactName(data.mom.contactName);
    setTemp(data.mom.recommendedTemp);
    setEstimatedValue(data.mom.estimatedValue);
    setSavedDealId(null);
    setErrorMsg(null);
  };

  const buildAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (kieSettings.apiKey.trim()) {
      headers['x-kie-api-key'] = kieSettings.apiKey.trim();
    }
    if (kieSettings.baseUrl.trim()) {
      headers['x-kie-base-url'] = kieSettings.baseUrl.trim();
    }
    return headers;
  };

  const runDemo15s = async () => {
    setProcessing(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(),
        },
        body: JSON.stringify({
          mode: 'demo',
          filename:
            meetingType === 'first_meeting'
              ? 'demo-first-meeting-15s.webm'
              : 'demo-proposal-meeting-15s.webm',
          durationSec: 15,
        }),
      });
      const data = (await res.json()) as TranscribeResult & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'ไม่สามารถประมวลผลเสียงตัวอย่างได้');
      }
      hydrateResult(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการถอดเสียง'
      );
    } finally {
      setProcessing(false);
    }
  };

  const uploadAudioBlob = async (file: File | Blob, filename: string, durationSec: number) => {
    setProcessing(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('file', file, filename);
      formData.append('durationSec', String(Math.max(1, durationSec)));

      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: formData,
      });
      const data = (await res.json()) as TranscribeResult & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'ไม่สามารถอัปโหลดไฟล์เสียงได้');
      }
      if (liveTranscript.trim() && data.mode === 'demo') {
        data.transcript = `${liveTranscript.trim()}\n\n${data.transcript}`;
      }
      hydrateResult(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอัปโหลดเสียง'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setLiveTranscript('');
    setElapsedSec(0);
    chunksRef.current = [];

    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          void uploadAudioBlob(blob, `live-call-${Date.now()}.webm`, elapsedSec || 15);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      }

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        const recog = new SpeechCtor();
        recog.lang = 'th-TH';
        recog.continuous = true;
        recog.interimResults = true;
        recog.onresult = (event) => {
          const texts: string[] = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const t = event.results[i]?.[0]?.transcript;
            if (t) texts.push(t);
          }
          setLiveTranscript(texts.join(' '));
        };
        recog.onerror = () => {
          // Keep MediaRecorder running cleanly
        };
        recog.start();
        recognitionRef.current = recog;
      }

      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        'ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาอนุญาตสิทธิ์ไมโครโฟน หรือใช้ปุ่ม ทดลองสายตัวอย่าง 15 วินาที / อัปโหลดไฟล์เสียง'
      );
    }
  };

  const handleStopRecording = () => {
    setIsRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    recognitionRef.current?.stop();
    recognitionRef.current = null;

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      void runDemo15s();
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void uploadAudioBlob(file, file.name, 45);
    e.target.value = '';
  };

  const handleUpsertCrm = () => {
    if (!result) return;
    const saved = upsertDeal({
      company: company.trim() || result.mom.company,
      contactName: contactName.trim() || result.mom.contactName,
      temp,
      value: estimatedValue,
      stage: activeMeetingCfg.targetStage,
      source:
        meetingType === 'first_meeting'
          ? 'First Meeting MoM'
          : 'Proposal Meeting MoM',
      painPoints: result.mom.painPoints,
      objection: result.mom.objections[0] || 'ขอดูรายละเอียด ROI เพิ่มเติม',
      preMeetingBrief: result.mom.summary,
    });
    setSavedDealId(saved.id);
  };

  const handleRematchRolePlay = () => {
    if (!result) return;
    setRematchContext({
      dealId: savedDealId ?? undefined,
      company: company.trim() || result.mom.company,
      contactName: contactName.trim() || result.mom.contactName,
      buyerLevel: meetingType === 'proposal_meeting' ? 'procurement' : 'manager',
      scenario: result.mom.summary,
      objectionToPractice:
        result.mom.objections[0] ||
        'กังวลเรื่องเวลา Migrate ข้อมูลและทีมหน้างานไม่ยอมใช้',
      source: 'record',
    });
    router.push('/roleplay');
  };

  const activeStep = savedDealId ? 3 : result ? 2 : 1;

  const subScores = result
    ? [
        { label: 'Opening & Context', score: Math.min(100, result.mom.callScore + 4) },
        {
          label:
            meetingType === 'first_meeting'
              ? 'Discovery & Pain Depth'
              : 'Value & ROI Framing',
          score: result.mom.callScore,
        },
        { label: 'Objection Handling', score: Math.max(55, result.mom.callScore - 8) },
        {
          label:
            meetingType === 'first_meeting'
              ? 'Proposal Booking'
              : 'PO / Closing Commit',
          score: Math.min(100, result.mom.callScore + 2),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Clean 3-Step Flow Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          {[
            { num: 1, label: 'เลือกประเภทประชุม & อัดเสียง' },
            { num: 2, label: 'ตรวจสรุป MoM & จุดต้องปรับ' },
            { num: 3, label: 'อัปเดต CRM / ซ้อมแก้มือ' },
          ].map((step) => {
            const done = activeStep > step.num;
            const current = activeStep === step.num;
            return (
              <div key={step.num} className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                    done || current
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {step.num}
                </span>
                <span
                  className={
                    current
                      ? 'font-semibold text-slate-900'
                      : done
                      ? 'font-medium text-slate-700'
                      : 'text-slate-400'
                  }
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>

        <HelpTip
          title="ขั้นตอนประชุม → MoM → อัปเดต CRM"
          what="เลือกโหมด First Meeting หรือ Proposal Meeting เพื่อสรุป MoM และจุดที่ Sale ต้องปรับให้ตรงขั้นตอนการขาย"
          when="ใช้ทันทีหลังจบสายหรือประชุมกับลูกค้า"
          result="อัปเดต Stage ลง CRM อัตโนมัติ (Proposal หรือ Negotiation) และส่งข้อโต้แย้งไปซ้อมแก้มือได้ทันที"
        />
      </div>

      {/* Step 1: Meeting Type Toggle + Audio Capture & Upload Studio */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {/* Stage 3 & 4 Segmented Meeting Type Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: 'first_meeting', label: 'First Meeting (สำรวจปัญหา)' },
                { id: 'proposal_meeting', label: 'Proposal Meeting (เสนอราคา & ปิดดีล)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMeetingType(opt.id);
                  setSavedDealId(null);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  meetingType === opt.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500">
            CRM Target Stage:{' '}
            <strong className="font-semibold text-slate-800">
              {activeMeetingCfg.targetStageLabel}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-100 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Live Recorder + 15s Demo */}
          <div className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                บันทึกเสียงสด (TH)
              </h2>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {formatDuration(elapsedSec)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              รองรับ MediaRecorder + ถอดความภาษาไทยแบบเรียลไทม์
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {!isRecording ? (
                <button
                  type="button"
                  disabled={processing}
                  onClick={handleStartRecording}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50"
                >
                  <Mic className="h-4 w-4" strokeWidth={1.75} />
                  เริ่มอัดเสียงสด
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
                >
                  <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} />
                  หยุดและสรุป MoM
                </button>
              )}

              <button
                type="button"
                disabled={processing || isRecording}
                onClick={runDemo15s}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 disabled:opacity-50"
              >
                {processing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" strokeWidth={1.75} />
                ) : (
                  <Play className="h-3.5 w-3.5 text-blue-600" strokeWidth={2} />
                )}
                ทดลองสายตัวอย่าง 15 วินาที
              </button>
            </div>

            {liveTranscript ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                {liveTranscript}
              </p>
            ) : null}
          </div>

          {/* Smart Voice Device / iOS / Android File Upload */}
          <div className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                อัปโหลดไฟล์เสียง (iOS / Android / Voice Device)
              </h2>
              <FileAudio className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              รองรับ .m4a, .mp3, .wav, .webm จากเครื่องบันทึกเสียงและโทรศัพท์
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg"
              onChange={handleFileSelected}
              className="hidden"
            />

            <button
              type="button"
              disabled={processing || isRecording}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-4 py-5 text-xs font-medium text-slate-600 transition-colors hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-700 disabled:opacity-50"
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" strokeWidth={1.75} />
                  กำลังถอดเสียงและสร้าง MoM...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                  เลือกไฟล์เสียงจากเครื่องเพื่อถอดความทันที
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      ) : null}

      {/* Step 2 & 3: Formal MoM + Develop Feedback + Scorecard + Auto-CRM Handoff */}
      {result ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Formal MoM Document */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {activeMeetingCfg.momTitle}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                  ไฟล์: {result.filename} · {formatDuration(result.durationSec)} ·{' '}
                  {result.mode === 'live' ? 'Live Whisper' : 'Demo Transcript'}
                </p>
              </div>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                Stage: {activeMeetingCfg.targetStageLabel}
              </span>
            </div>

            {/* Editable CRM Fields */}
            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  บริษัทลูกค้า
                </label>
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  ผู้ติดต่อ
                </label>
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  มูลค่าประเมิน (บาท)
                </label>
                <input
                  type="number"
                  value={estimatedValue}
                  onChange={(e) => setEstimatedValue(Number(e.target.value) || 0)}
                  className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  ระดับความพร้อม (Temp)
                </label>
                <select
                  value={temp}
                  onChange={(e) => setTemp(e.target.value as LeadTemp)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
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
                <h3 className="text-xs font-semibold text-slate-900">สรุปสาระสำคัญ</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {result.mom.summary}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 py-3.5 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    {activeMeetingCfg.leftListTitle}
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
                    {result.mom.painPoints.map((pt, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    {activeMeetingCfg.rightListTitle}
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-rose-700">
                    {result.mom.objections.map((obj, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="py-3.5">
                <h3 className="text-xs font-semibold text-slate-900">
                  {activeMeetingCfg.nextStepTitle}
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                  {result.mom.nextSteps.map((ns, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span>{ns}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Develop: สิ่งที่ Sale ต้องปรับ */}
              <div className="py-4">
                <div className="flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                  <h3 className="text-xs font-semibold text-blue-700">
                    Develop: สิ่งที่ Sale ต้องปรับ
                  </h3>
                </div>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                  {activeMeetingCfg.developItems.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Collapsible Raw Transcript */}
              <div className="pt-3.5">
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  {showTranscript ? (
                    <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  {showTranscript ? 'ซ่อนบทถอดเสียงเต็ม' : 'ดูบทถอดเสียงเต็ม'}
                </button>
                {showTranscript ? (
                  <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3.5 font-sans text-xs leading-relaxed text-slate-600">
                    {result.transcript}
                  </pre>
                ) : null}
              </div>
            </div>
          </div>

          {/* Right Column: Call Scorecard + 1-Click CRM & Role-Play Handoff */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-5">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Call Scorecard
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    result.mom.callScore >= 80
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {result.mom.callScore >= 80 ? 'PASS ≥80' : 'NEEDS DRILL'}
                </span>
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">
                  {result.mom.callScore}
                </span>
                <span className="text-sm text-slate-400">/ 100</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                มูลค่าดีลประเมิน: {formatThb(estimatedValue)}
              </p>

              <div className="mt-6 space-y-3.5">
                {subScores.map((item) => (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">{item.label}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {item.score}%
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
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
                    อัปเดตลง CRM ({activeMeetingCfg.targetStageLabel}) แล้ว
                  </span>
                  <Link href="/crm" className="font-semibold underline">
                    เปิด CRM
                  </Link>
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleUpsertCrm}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
              >
                <Database className="h-4 w-4" strokeWidth={1.75} />
                บันทึกเข้า CRM → {activeMeetingCfg.targetStageLabel}
              </button>

              <button
                type="button"
                onClick={handleRematchRolePlay}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
              >
                <Headphones className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
                ซ้อมแก้มือใน Role-Play
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <p className="text-sm font-semibold text-slate-800">
            พร้อมสรุป {activeMeetingCfg.label} และประเมินคะแนนสายของคุณ
          </p>
          <p className="mt-1 text-xs text-slate-500">
            กด เริ่มอัดเสียงสด, อัปโหลดไฟล์เสียง หรือกด ทดลองสายตัวอย่าง 15 วินาที ด้านบนเพื่อเริ่มต้น
          </p>
        </div>
      )}
    </div>
  );
}
