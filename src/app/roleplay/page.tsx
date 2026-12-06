'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { BUYER_PERSONAS } from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type { BuyerSeniorityId } from '@/lib/types';

interface ChatTurn {
  id: string;
  role: 'buyer' | 'rep';
  text: string;
}

interface AxisScores {
  opening: number;
  discovery: number;
  objection: number;
  closing: number;
}

interface SpeechRecEvent {
  results: ArrayLike<{ 0?: { transcript?: string } }>;
}

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function evaluateRepTurn(
  text: string,
  prev: AxisScores,
  mode: 'discovery' | 'cold15'
): { scores: AxisScores; coaching: [string, string] } {
  const lower = text.toLowerCase();
  const hasQuestion = text.includes('?') || text.includes('ไหม') || text.includes('อย่างไร') || text.includes('ยังไง');
  const hasRoi =
    lower.includes('roi') ||
    text.includes('คุ้ม') ||
    text.includes('คืนทุน') ||
    text.includes('ยอด') ||
    text.includes('ลดเวลา') ||
    text.includes('48') ||
    text.includes('14 วัน');
  const hasEmpathy =
    text.includes('เข้าใจ') ||
    text.includes('เห็นด้วย') ||
    text.includes('สำคัญ') ||
    text.includes('ชัดเจน');
  const hasNextStep =
    text.includes('นัด') ||
    text.includes('วัน') ||
    text.includes('15 นาที') ||
    text.includes('demo') ||
    text.includes('ทดลอง') ||
    text.includes('ส่ง');

  const scores: AxisScores = {
    opening: Math.min(100, prev.opening + (text.length >= 25 ? 8 : 3) + (mode === 'cold15' && text.length <= 160 ? 6 : 0)),
    discovery: Math.min(100, prev.discovery + (hasQuestion ? 14 : 4)),
    objection: Math.min(100, prev.objection + (hasRoi ? 14 : 4) + (hasEmpathy ? 6 : 0)),
    closing: Math.min(100, prev.closing + (hasNextStep ? 16 : 3)),
  };

  let line1 = 'คุมโทนการสื่อสารได้ชัดเจนและตรงประเด็นลูกค้ามากขึ้น';
  let line2 = 'รอบถัดไปลองปิดท้ายด้วยคำถามยืนยันวัน-เวลานัด 15 นาทีให้ชัดเจน';

  if (!hasRoi) {
    line1 = 'ยังขาดตัวเลขความคุ้มค่า (ROI) หรือระยะเวลาเห็นผลที่จับต้องได้';
  } else if (hasEmpathy && hasRoi) {
    line1 = 'รับฟังข้อกังวลก่อนตอบด้วยตัวเลข ROI และแผนดูแลได้อย่างน่าเชื่อถือ';
  }

  if (hasNextStep && hasQuestion) {
    line2 = 'ปิดประเด็นพร้อมชวนนัดรอบถัดไปได้ดีเยี่ยม รักษาระดับนี้เพื่อผ่านเกณฑ์ 80+';
  } else if (!hasQuestion) {
    line2 = 'เพิ่มคำถามปลายเปิด 1 ข้อเพื่อให้ลูกค้าเล่าปัญหาหน้างานลึกขึ้น';
  }

  return { scores, coaching: [line1, line2] };
}

function buildSmartDemoBuyerReply(
  repText: string,
  buyerLevel: BuyerSeniorityId,
  objectionHint?: string
): string {
  const hasNextStep =
    repText.includes('นัด') ||
    repText.includes('15 นาที') ||
    repText.includes('ทดลอง') ||
    repText.includes('วัน');
  const hasRoi =
    repText.toLowerCase().includes('roi') ||
    repText.includes('คืนทุน') ||
    repText.includes('14 วัน') ||
    repText.includes('48') ||
    repText.includes('ฟรี');

  if (hasNextStep && hasRoi) {
    return 'ถ้ามีทีมช่วยโอนข้อมูลให้ฟรีและเห็นผลลัพธ์จริงก่อนตัดสินใจ ก็น่าสนใจครับ ส่งนัด 15 นาทีช่วงบ่ายวันพฤหัสมาให้ทีมผมดูได้เลย';
  }
  if (objectionHint && !hasRoi) {
    return `ฟังดูดีนะครับ แต่ทีมผมยังติดเรื่อง "${objectionHint}" อยู่ดี คุณช่วยอธิบายเป็นตัวเลขหรือแผนดูแลให้ชัดเจนกว่านี้ได้ไหมครับ`;
  }
  if (buyerLevel === 'c_level') {
    return 'ผมเข้าใจภาพรวมแล้วครับ แต่ถามตรงๆ เลยคือลงทุนไปแล้วกี่เดือนคืนทุน และทีมผู้บริหารจะเห็นรายงานอะไรเพิ่มขึ้นบ้าง';
  }
  if (buyerLevel === 'procurement') {
    return 'ขออนุญาตสอบถามเพิ่มเติมค่ะ หากเราเซ็นสัญญารายปี สามารถให้เครดิตเทอม 45 วัน หรือรวมค่า Onboarding โดยไม่มีค่าใช้จ่ายแฝงได้ไหมคะ';
  }
  if (buyerLevel === 'staff') {
    return 'ถ้าต้องใช้ทุกวันจริง หนูต้องพิมพ์ข้อมูลเพิ่มเยอะไหมคะ ปกติแค่ตอบลูกค้าก็แทบไม่มีเวลาแล้วค่ะ';
  }
  return 'จุดนี้ตรงกับปัญหาทีมผมเลยครับ แต่กังวลว่าช่วง 2 สัปดาห์แรกทีมจะใช้งานไม่คล่อง คุณมีแผน Onboarding ยังไงบ้างครับ';
}

const QUICK_REPLIES = [
  'เข้าใจความกังวลครับ เรามีทีมช่วยโอนข้อมูลฟรีใน 48 ชม. และแผน Onboarding 14 วัน ขอนัด Demo 15 นาทีวันพฤหัสนี้ได้ไหมครับ?',
  'เทียบต้นทุนเฉลี่ยวันละไม่ถึง 900 บาท ปิดดีลเพิ่มแค่เดือนละ 1 เคสก็คืนทุนทั้งปีแล้วครับ ปัจจุบันทีมมีเคสตกหล่นประมาณกี่รายต่อเดือนครับ?',
  'ขออนุญาตเปิด Sandbox ทดลองฟรี 7 วันให้ทีมหน้างานลองอัดเสียง 15 วินาทีหลังจบสาย เพื่อนำตัวเลขจริงไปเสนอบอร์ดดีไหมครับ?',
];

export default function RolePlayStudioPage() {
  const { rematchContext, setRematchContext, persona, kieSettings } = useSalesOS();

  const [mode, setMode] = useState<'discovery' | 'cold15'>('discovery');
  const [buyerId, setBuyerId] = useState<BuyerSeniorityId>(
    rematchContext?.buyerLevel ?? 'c_level'
  );
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [engineMode, setEngineMode] = useState<'demo' | 'live'>('demo');
  const [coldTimer, setColdTimer] = useState(15);
  const [coldTimerActive, setColdTimerActive] = useState(false);

  const activeBuyer = useMemo(
    () => BUYER_PERSONAS.find((b) => b.id === buyerId) ?? BUYER_PERSONAS[0],
    [buyerId]
  );

  const initialOpening = useMemo(() => {
    if (rematchContext) {
      return `สวัสดีครับ จากเรื่องของ ${rematchContext.company} ผมยังติดกังวลเรื่อง "${rematchContext.objectionToPractice}" อยู่เลย คุณช่วยอธิบายให้มั่นใจหน่อยครับ`;
    }
    if (mode === 'cold15') {
      return 'ฮัลโหลครับ มีเรื่องอะไรด่วนหรือเปล่าครับ ผมมีเวลาแค่ 15 วินาทีก่อนเข้าประชุม';
    }
    return activeBuyer.openingLine;
  }, [rematchContext, mode, activeBuyer]);

  const [messages, setMessages] = useState<ChatTurn[]>([
    { id: 'init-1', role: 'buyer', text: initialOpening },
  ]);
  const [scores, setScores] = useState<AxisScores>({
    opening: 68,
    discovery: 64,
    objection: 62,
    closing: 60,
  });
  const [coaching, setCoaching] = useState<[string, string]>([
    'เริ่มด้วยการรับฟังประเด็นหลักของลูกค้าและเชื่อมโยงกับผลลัพธ์ที่วัดได้',
    'ตั้งเป้าถามคำถามปลายเปิด 1 ข้อ และชวนปิดนัดถัดไปให้ชัดใน 2–3 รอบ',
  ]);

  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  // Sync buyer level when arriving from rematchContext
  useEffect(() => {
    if (rematchContext) {
      setBuyerId(rematchContext.buyerLevel);
    }
  }, [rematchContext]);

  // Reset thread when switching mode or buyer seniority
  useEffect(() => {
    setMessages([{ id: `init-${Date.now()}`, role: 'buyer', text: initialOpening }]);
    setScores({ opening: 68, discovery: 64, objection: 62, closing: 60 });
    setColdTimer(15);
    setColdTimerActive(mode === 'cold15');
  }, [initialOpening, mode]);

  // Cold Call 15s countdown
  useEffect(() => {
    if (!coldTimerActive || mode !== 'cold15') return;
    if (coldTimer <= 0) {
      setColdTimerActive(false);
      return;
    }
    const id = window.setInterval(() => {
      setColdTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [coldTimerActive, coldTimer, mode]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const speakThai = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'th-TH';
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    const recog = new Ctor();
    recog.lang = 'th-TH';
    recog.continuous = false;
    recog.interimResults = true;
    recog.onresult = (event) => {
      const joined = Array.from({ length: event.results.length }, (_, i) => {
        return event.results[i]?.[0]?.transcript || '';
      }).join(' ');
      setInput(joined);
    };
    recog.onend = () => setIsListening(false);
    recog.onerror = () => setIsListening(false);
    recognitionRef.current = recog;
    setIsListening(true);
    recog.start();
  };

  const handleSend = async (customText?: string) => {
    const content = (customText ?? input).trim();
    if (!content || sending) return;

    const repTurn: ChatTurn = {
      id: `rep-${Date.now()}`,
      role: 'rep',
      text: content,
    };
    const nextHistory = [...messages, repTurn];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    if (mode === 'cold15') setColdTimerActive(false);

    // Evaluate live 4-axis score immediately
    const evaluation = evaluateRepTurn(content, scores, mode);
    setScores(evaluation.scores);
    setCoaching(evaluation.coaching);

    let buyerReply = '';
    let usedLive = false;

    // Try Kie.ai Live API when configured
    if (kieSettings.apiKey.trim() && kieSettings.tier !== 'demo') {
      try {
        const systemPrompt = [
          `คุณคือลูกค้าสมมติระดับ ${activeBuyer.label} (${activeBuyer.title})`,
          `บุคลิก: ${activeBuyer.traits}`,
          persona.companyName ? `บริบทธุรกิจผู้ขาย: ${persona.companyName} (${persona.productService})` : '',
          rematchContext ? `โจทย์ข้อโต้แย้งหลัก: ${rematchContext.objectionToPractice}` : '',
          'ตอบสั้นกระชับเป็นธรรมชาติภาษาไทย 2–3 ประโยค เหมือนลูกค้าคุยโทรศัพท์จริง',
        ]
          .filter(Boolean)
          .join('\n');

        const apiMessages = [
          { role: 'system' as const, content: systemPrompt },
          ...nextHistory.map((m) => ({
            role: m.role === 'rep' ? ('user' as const) : ('assistant' as const),
            content: m.text,
          })),
        ];

        const res = await fetch('/api/kie/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-kie-api-key': kieSettings.apiKey.trim(),
          },
          body: JSON.stringify({
            model: kieSettings.model,
            baseUrl: kieSettings.baseUrl,
            messages: apiMessages,
            max_tokens: 260,
          }),
        });

        const data = (await res.json()) as { ok?: boolean; content?: string };
        if (res.ok && data.ok && data.content?.trim()) {
          buyerReply = data.content.trim();
          usedLive = true;
        }
      } catch {
        // Fallback smoothly to Smart Thai Demo
      }
    }

    if (!buyerReply) {
      await new Promise((r) => window.setTimeout(r, 320));
      buyerReply = buildSmartDemoBuyerReply(
        content,
        buyerId,
        rematchContext?.objectionToPractice
      );
    }

    setEngineMode(usedLive ? 'live' : 'demo');
    setMessages((prev) => [
      ...prev,
      { id: `buyer-${Date.now()}`, role: 'buyer', text: buyerReply },
    ]);
    speakThai(buyerReply);
    setSending(false);
  };

  const handleRestart = () => {
    setMessages([{ id: `init-${Date.now()}`, role: 'buyer', text: initialOpening }]);
    setScores({ opening: 68, discovery: 64, objection: 62, closing: 60 });
    setColdTimer(15);
    setColdTimerActive(mode === 'cold15');
  };

  const overallScore = Math.round(
    (scores.opening + scores.discovery + scores.objection + scores.closing) / 4
  );
  const isPass = overallScore >= 80;

  return (
    <div className="space-y-5">
      {/* Rematch Handoff Banner */}
      {rematchContext ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-5 py-3.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-700">
              โหมดซ้อมแก้มือ: {rematchContext.company}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-600">
              ข้อโต้แย้งเป้าหมาย: {rematchContext.objectionToPractice}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRematchContext(null)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            ล้างโจทย์
          </button>
        </div>
      ) : null}

      {/* Split Screen: Left Console (8 cols) + Right Scorecard (4 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Simulation Console */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-8">
          {/* Controls Header */}
          <div className="space-y-3 border-b border-slate-100 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'discovery', label: 'Discovery Call' },
                    { id: 'cold15', label: 'Cold Call 15s' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      mode === m.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {mode === 'cold15' ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                      coldTimer <= 5
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                    00:{String(coldTimer).padStart(2, '0')}
                  </span>
                ) : null}

                <button
                  type="button"
                  onClick={() => setTtsEnabled((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    ttsEnabled
                      ? 'border-blue-300 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ttsEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                  เสียงลูกค้า
                </button>

                <button
                  type="button"
                  onClick={handleRestart}
                  aria-label="เริ่มซ้อมรอบใหม่"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  เริ่มใหม่
                </button>

                <HelpTip
                  title="ตั้งค่าห้องซ้อม Role-Play"
                  what="สลับโหมด Discovery หรือ Cold Call 15 วินาที และเลือกระดับตำแหน่งลูกค้า"
                  when="เลือกก่อนเริ่มโต้ตอบเพื่อจำลองสถานการณ์ให้เหมือนสายจริงที่สุด"
                  result="ลูกค้า AI จะปรับระดับความเข้มข้นของคำถามและข้อโต้แย้งตามตำแหน่งที่เลือก"
                />
              </div>
            </div>

            {/* 4 Buyer Seniority Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {BUYER_PERSONAS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBuyerId(b.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    buyerId === b.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {b.label}
                </button>
              ))}
              <span className="ml-auto text-[11px] text-slate-400">
                {engineMode === 'live' ? 'Kie.ai Live' : 'Smart Thai Demo'}
              </span>
            </div>
          </div>

          {/* Chat Thread */}
          <div className="min-h-[320px] max-h-[420px] flex-1 space-y-3.5 overflow-y-auto px-5 py-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === 'rep' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'rep'
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200/80 bg-slate-50 text-slate-800'
                  }`}
                >
                  <p
                    className={`mb-1 text-[11px] font-medium ${
                      msg.role === 'rep' ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {msg.role === 'rep' ? 'คุณ (Sales Rep)' : activeBuyer.label}
                  </p>
                  <p>{msg.text}</p>
                </div>
              </div>
            ))}
            <div ref={scrollEndRef} />
          </div>

          {/* Quick Replies + Composer */}
          <div className="border-t border-slate-100 bg-white px-5 py-4">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {QUICK_REPLIES.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void handleSend(chip)}
                  className="max-w-full truncate rounded-lg border border-slate-200/90 bg-slate-50/70 px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                >
                  แนวตอบ {idx + 1}: {chip.slice(0, 42)}...
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={isListening ? 'หยุดรับเสียง' : 'พูดภาษาไทยด้วยไมค์'}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  isListening
                    ? 'border-rose-300 bg-rose-50 text-rose-600'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Mic className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="พิมพ์หรือพูดคำตอบของคุณเพื่อรับมือลูกค้า..."
                className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />

              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                ส่ง
              </button>
            </form>
          </div>
        </section>

        {/* Right: Live 4-Axis Scorecard & Concise 2-Line Coaching */}
        <aside className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Live Scorecard
                </h2>
                <HelpTip
                  title="คะแนนประเมิน 4 แกน"
                  what="ประเมินคำตอบของคุณแบบเรียลไทม์ทั้ง Opening, Discovery, Objection และ Closing"
                  when="สังเกตการเปลี่ยนแปลงทุกครั้งที่ส่งคำตอบ"
                  result="คะแนนเฉลี่ยตั้งแต่ 80 ขึ้นไปถือว่าผ่านเกณฑ์พร้อมลงสนามจริง (PASS)"
                />
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  isPass
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isPass ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {isPass ? 'PASS ≥80' : 'NEEDS DRILL'}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {overallScore}
              </span>
              <span className="text-sm text-slate-400">/ 100</span>
            </div>

            {/* 4 Axes */}
            <div className="mt-6 space-y-4">
              {[
                { label: 'Opening & Hook', value: scores.opening },
                { label: 'Discovery คำถาม', value: scores.discovery },
                { label: 'Objection รับมือข้อโต้แย้ง', value: scores.objection },
                { label: 'Closing ปิดนัดถัดไป', value: scores.closing },
              ].map((axis) => (
                <div key={axis.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">{axis.label}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {axis.value}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        axis.value >= 80 ? 'bg-emerald-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${axis.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Concise 2-Line Coaching + Buyer Context */}
          <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                AI Coach (2-Line Feedback)
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                1. {coaching[0]}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-blue-700">
                2. {coaching[1]}
              </p>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="text-[11px] font-medium text-slate-400">
                โฟกัสของ {activeBuyer.label}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {activeBuyer.focusAreas.join(' · ')}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
