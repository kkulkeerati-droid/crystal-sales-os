'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Film,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { BUYER_PERSONAS } from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type { BuyerSeniorityId } from '@/lib/types';

type RolePlayMode = 'discovery' | 'cold15' | 'leader_benchmark';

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

interface LeaderCheckpoint {
  id: string;
  time: string;
  label: string;
  scriptHint: string;
  keywords: string[];
}

const LEADER_CHECKPOINTS: LeaderCheckpoint[] = [
  {
    id: 'cp-hook',
    time: '00:00',
    label: 'เปิดประเด็น Pain หน้างาน',
    scriptHint: 'ทักถึงปัญหาทีมขายจดใน Excel/LINE ทำให้ผู้บริหารไม่เห็น Pipeline Real-time',
    keywords: ['excel', 'line', 'ไลน์', 'pipeline', 'ตกหล่น', 'ปัญหา', 'ทีมขาย', 'เข้าใจ'],
  },
  {
    id: 'cp-voice',
    time: '00:25',
    label: 'ชูจุดขาย Voice-to-MoM 15 วิ',
    scriptHint: 'เล่าว่าอัดเสียงสรุปหลังสาย 15 วินาที ระบบสร้าง MoM และอัปเดต CRM อัตโนมัติ',
    keywords: ['15 วิ', 'อัดเสียง', 'เสียง', 'mom', 'อัตโนมัติ', 'crm', 'สรุป'],
  },
  {
    id: 'cp-roi',
    time: '00:55',
    label: 'ย้ำ ROI + โอนข้อมูลฟรี 48 ชม.',
    scriptHint: 'เทียบความคุ้มค่า ปิดเพิ่ม 1 เคสคืนทุน พร้อมทีม CS โอนข้อมูลฟรีใน 48 ชม. / 14 วัน',
    keywords: ['roi', 'คืนทุน', 'คุ้ม', '48', '14 วัน', 'ฟรี', 'โอนข้อมูล', 'onboarding'],
  },
  {
    id: 'cp-close',
    time: '01:25',
    label: 'ปิดนัด Demo / Pilot 7 วัน',
    scriptHint: 'ชวนยืนยันวันเวลานัด Demo 15 นาที หรือเปิด Sandbox ทดลองใช้ 7 วัน',
    keywords: ['นัด', 'demo', 'sandbox', 'ทดลอง', '15 นาที', 'วัน', '7 วัน', 'ไหม'],
  },
];

function evaluateRepTurn(
  text: string,
  prev: AxisScores,
  mode: RolePlayMode
): { scores: AxisScores; coaching: [string, string] } {
  const lower = text.toLowerCase();
  const hasQuestion =
    text.includes('?') ||
    text.includes('ไหม') ||
    text.includes('อย่างไร') ||
    text.includes('ยังไง');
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
    lower.includes('demo') ||
    text.includes('ทดลอง') ||
    text.includes('ส่ง');

  const scores: AxisScores = {
    opening: Math.min(
      100,
      prev.opening +
        (text.length >= 25 ? 8 : 3) +
        (mode === 'cold15' && text.length <= 160 ? 6 : 0) +
        (mode === 'leader_benchmark' && text.length >= 45 ? 6 : 0)
    ),
    discovery: Math.min(100, prev.discovery + (hasQuestion ? 14 : 4)),
    objection: Math.min(
      100,
      prev.objection + (hasRoi ? 14 : 4) + (hasEmpathy ? 6 : 0)
    ),
    closing: Math.min(100, prev.closing + (hasNextStep ? 16 : 3)),
  };

  let line1 = 'คุมโทนการสื่อสารได้ชัดเจนและตรงประเด็นลูกค้ามากขึ้น';
  let line2 = 'รอบถัดไปลองปิดท้ายด้วยคำถามยืนยันวัน-เวลานัด 15 นาทีให้ชัดเจน';

  if (mode === 'leader_benchmark') {
    line1 = hasRoi
      ? 'การพรีเซนต์เกาะโครงสร้างต้นแบบหัวหน้าได้ดี ชูความคุ้มค่าและแผน Onboarding ชัดเจน'
      : 'ยังขาดจุดเน้นเรื่อง ROI และทีมช่วยโอนข้อมูลฟรี 48 ชม. ตามคลิปต้นแบบหัวหน้า';
    line2 = hasNextStep
      ? 'ปิดท้ายด้วยการชวนนัด Demo/Pilot ได้ตรงจังหวะ พร้อมรับคำถาม Q&A จากลูกค้าต่อ'
      : 'เติมประโยคปิดนัด Demo 15 นาทีหรือทดลอง Sandbox 7 วัน เพื่อดันคะแนน Similarity เกิน 80%';
    return { scores, coaching: [line1, line2] };
  }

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

function scoreLeaderSimilarity(allRepTexts: string[]): {
  similarity: number;
  hitIds: string[];
} {
  if (allRepTexts.length === 0) return { similarity: 0, hitIds: [] };
  const combined = allRepTexts.join(' ').toLowerCase();
  const hitIds: string[] = [];

  LEADER_CHECKPOINTS.forEach((cp) => {
    const matched = cp.keywords.some((kw) => combined.includes(kw.toLowerCase()));
    if (matched) hitIds.push(cp.id);
  });

  const checkpointScore = (hitIds.length / LEADER_CHECKPOINTS.length) * 80;
  const fluencyBonus = Math.min(20, Math.round(combined.length / 8));
  return {
    similarity: Math.min(100, Math.round(checkpointScore + fluencyBonus)),
    hitIds,
  };
}

function buildSmartDemoBuyerReply(
  repText: string,
  buyerLevel: BuyerSeniorityId,
  mode: RolePlayMode,
  objectionHint?: string,
  missedCheckpointLabel?: string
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

  if (mode === 'leader_benchmark') {
    if (missedCheckpointLabel) {
      return `ขอบคุณสำหรับการพรีเซนต์ครับ ภาพรวมฟังเข้าใจง่าย แต่ผมยังมีคำถาม Q&A เพิ่มเติมเรื่อง "${missedCheckpointLabel}" ช่วยอธิบายรายละเอียดให้ทีมผมมั่นใจหน่อยครับ`;
    }
    return 'พรีเซนต์ได้ครบประเด็นมากครับ ขอถาม Q&A ข้อสุดท้าย: หากทีมผมเริ่ม Sandbox สัปดาห์หน้า ต้องเตรียมไฟล์หรือทีม IT เข้าร่วมมากน้อยแค่ไหนครับ';
  }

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

const LEADER_QUICK_PITCH =
  'สวัสดีครับ จากปัญหาที่ทีมขายยังจดใน Excel และ LINE ทำให้ผู้บริหารไม่เห็น Pipeline Real-time ระบบของเราช่วยให้อัดเสียงสรุป 15 วินาทีหลังจบสายแล้วสร้าง MoM อัปเดต CRM อัตโนมัติ พร้อมทีม CS โอนข้อมูลเดิมฟรีใน 48 ชม. และ Onboarding 14 วัน ปิดเพิ่มเพียง 1 เคสต่อเดือนก็คืนทุน ROI แล้วครับ ขอนัด Demo 15 นาทีหรือเปิด Sandbox ทดลองใช้ 7 วันดีไหมครับ?';

export default function RolePlayStudioPage() {
  const { rematchContext, setRematchContext, persona, kieSettings } = useSalesOS();

  const [mode, setMode] = useState<RolePlayMode>('discovery');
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

  // Leader Benchmark Video state
  const [leaderVideoUrl, setLeaderVideoUrl] = useState<string | null>(null);
  const [leaderVideoName, setLeaderVideoName] = useState<string | null>(null);
  const [demoLeaderLoaded, setDemoLeaderLoaded] = useState(false);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const activeBuyer = useMemo(
    () => BUYER_PERSONAS.find((b) => b.id === buyerId) ?? BUYER_PERSONAS[0],
    [buyerId]
  );

  const initialOpening = useMemo(() => {
    if (mode === 'leader_benchmark') {
      return 'พร้อมฟังการพรีเซนต์ของคุณแล้วครับ เริ่มนำเสนอตามโครงสร้างต้นแบบหัวหน้าได้เลย จากนั้นผมจะยิงคำถาม Q&A แบบลูกค้าจริงต่อครับ';
    }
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

  useEffect(() => {
    return () => {
      if (leaderVideoUrl) URL.revokeObjectURL(leaderVideoUrl);
    };
  }, [leaderVideoUrl]);

  useEffect(() => {
    if (rematchContext) {
      setBuyerId(rematchContext.buyerLevel);
    }
  }, [rematchContext]);

  useEffect(() => {
    setMessages([{ id: `init-${Date.now()}`, role: 'buyer', text: initialOpening }]);
    setScores({ opening: 68, discovery: 64, objection: 62, closing: 60 });
    setColdTimer(15);
    setColdTimerActive(mode === 'cold15');
  }, [initialOpening, mode]);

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

  const repTurns = useMemo(
    () => messages.filter((m) => m.role === 'rep').map((m) => m.text),
    [messages]
  );

  const leaderMatch = useMemo(
    () => scoreLeaderSimilarity(repTurns),
    [repTurns]
  );

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (leaderVideoUrl) URL.revokeObjectURL(leaderVideoUrl);
    const url = URL.createObjectURL(file);
    setLeaderVideoUrl(url);
    setLeaderVideoName(file.name);
    setDemoLeaderLoaded(true);
    e.target.value = '';
  };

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

    const evaluation = evaluateRepTurn(content, scores, mode);
    setScores(evaluation.scores);
    setCoaching(evaluation.coaching);

    const nextRepTexts = [...repTurns, content];
    const nextSimilarity = scoreLeaderSimilarity(nextRepTexts);
    const firstMissed = LEADER_CHECKPOINTS.find(
      (cp) => !nextSimilarity.hitIds.includes(cp.id)
    );

    let buyerReply = '';
    let usedLive = false;

    if (kieSettings.apiKey.trim() && kieSettings.tier !== 'demo') {
      try {
        const systemPrompt = [
          `คุณคือลูกค้าสมมติระดับ ${activeBuyer.label} (${activeBuyer.title})`,
          `บุคลิก: ${activeBuyer.traits}`,
          mode === 'leader_benchmark'
            ? 'พนักงานเพิ่งพรีเซนต์ตามคลิปต้นแบบหัวหน้า ให้ตั้งคำถาม Q&A เชิงลึก 1 ข้อแบบลูกค้าจริง'
            : '',
          persona.companyName
            ? `บริบทธุรกิจผู้ขาย: ${persona.companyName} (${persona.productService})`
            : '',
          rematchContext
            ? `โจทย์ข้อโต้แย้งหลัก: ${rematchContext.objectionToPractice}`
            : '',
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
        mode,
        rematchContext?.objectionToPractice,
        firstMissed?.label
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

  const overallScore =
    mode === 'leader_benchmark' && repTurns.length > 0
      ? Math.round(
          (leaderMatch.similarity * 0.5 +
            ((scores.opening + scores.discovery + scores.objection + scores.closing) / 4) * 0.5)
        )
      : Math.round(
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
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'discovery', label: 'Discovery' },
                    { id: 'cold15', label: 'Cold Call 15 วิ' },
                    { id: 'leader_benchmark', label: 'พรีเซนต์ตามต้นแบบหัวหน้า' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      mode === m.id
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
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
                  what="สลับโหมด Discovery, Cold Call 15 วิ หรือ พรีเซนต์ตามต้นแบบหัวหน้า (Leader Benchmark)"
                  when="ใช้ซ้อมพูดพรีเซนต์เทียบคลิปหัวหน้าหรือฝึกโต้ตอบข้อโต้แย้งก่อนออกพบลูกค้า"
                  result="วัดคะแนน Pitch Similarity เทียบหัวหน้า พร้อม AI ยิงคำถาม Q&A แบบลูกค้าจริง"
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

          {/* Leader Benchmark Reference Video & Talking-Point Checkpoints */}
          {mode === 'leader_benchmark' ? (
            <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
                  <h2 className="text-xs font-semibold text-slate-900">
                    คลิปต้นแบบจากหัวหน้า (Leader Reference Video)
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/*"
                    onChange={handleVideoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
                    อัปโหลดคลิป (.mp4/.webm)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoLeaderLoaded(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Play className="h-3 w-3" strokeWidth={2} />
                    โหลดต้นแบบพรีเซนต์หัวหน้า (Demo)
                  </button>
                </div>
              </div>

              {leaderVideoUrl ? (
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                  <video
                    src={leaderVideoUrl}
                    controls
                    className="max-h-52 w-full object-contain"
                  />
                  <p className="bg-white px-3 py-1.5 text-[11px] text-slate-500">
                    ไฟล์ต้นแบบ: {leaderVideoName}
                  </p>
                </div>
              ) : null}

              {demoLeaderLoaded ? (
                <div className="mt-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      ต้นแบบ: นัท (Top AE · Win Rate 34%) — 4 จุดสำคัญที่ต้องพูดให้ครบ
                    </span>
                    <span className="font-semibold text-blue-700 tabular-nums">
                      ครอบคลุม {leaderMatch.hitIds.length}/{LEADER_CHECKPOINTS.length} จุด
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {LEADER_CHECKPOINTS.map((cp) => {
                      const hit = leaderMatch.hitIds.includes(cp.id);
                      return (
                        <div
                          key={cp.id}
                          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                            hit
                              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                              : 'border-slate-200/80 bg-white text-slate-700'
                          }`}
                        >
                          <CheckCircle2
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              hit ? 'text-emerald-600' : 'text-slate-300'
                            }`}
                            strokeWidth={2}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold">
                              <span className="mr-1 font-normal text-slate-400 tabular-nums">
                                {cp.time}
                              </span>
                              {cp.label}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                              {cp.scriptHint}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="mt-2.5 text-xs text-slate-500">
                  อัปโหลดวิดีโอต้นแบบของหัวหน้าทีม หรือกด โหลดต้นแบบพรีเซนต์หัวหน้า (Demo) เพื่อดูเช็กลิสต์จุดพูดสำคัญก่อนซ้อมพรีเซนต์
                </p>
              )}
            </div>
          ) : null}

          {/* Chat Thread */}
          <div className="min-h-[280px] max-h-[400px] flex-1 space-y-3.5 overflow-y-auto px-5 py-5">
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
              {mode === 'leader_benchmark' ? (
                <button
                  type="button"
                  onClick={() => {
                    setDemoLeaderLoaded(true);
                    void handleSend(LEADER_QUICK_PITCH);
                  }}
                  className="max-w-full truncate rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-[11px] font-medium text-blue-700 transition-colors hover:bg-blue-100/70"
                >
                  ทดลองส่งบทพรีเซนต์ตามต้นแบบหัวหน้า (ครบ 4 Checkpoints)
                </button>
              ) : (
                QUICK_REPLIES.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => void handleSend(chip)}
                    className="max-w-full truncate rounded-lg border border-slate-200/90 bg-slate-50/70 px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                  >
                    แนวตอบ {idx + 1}: {chip.slice(0, 42)}...
                  </button>
                ))
              )}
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
                placeholder={
                  mode === 'leader_benchmark'
                    ? 'กดไมค์พูดหรือพิมพ์บทพรีเซนต์ตามต้นแบบหัวหน้า...'
                    : 'พิมพ์หรือพูดคำตอบของคุณเพื่อรับมือลูกค้า...'
                }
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

        {/* Right: Live 4-Axis Scorecard + Pitch Similarity vs Leader + 2-Line Coaching */}
        <aside className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Live Scorecard
                </h2>
                <HelpTip
                  title="คะแนนประเมิน 4 แกน & Pitch Similarity"
                  what="ประเมินคำตอบของคุณแบบเรียลไทม์ทั้ง Opening, Discovery, Objection, Closing และความแม่นยำเทียบต้นแบบหัวหน้า"
                  when="สังเกตการเปลี่ยนแปลงทุกครั้งที่ส่งคำตอบหรือพรีเซนต์"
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

            {/* Pitch Similarity vs Leader Bar (highlighted in Leader Benchmark mode) */}
            {mode === 'leader_benchmark' ? (
              <div className="mt-5 border-y border-slate-100 py-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-blue-700">
                    Pitch Similarity vs Leader
                  </span>
                  <span className="font-semibold text-blue-700 tabular-nums">
                    {leaderMatch.similarity} / 100
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100/70">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      leaderMatch.similarity >= 80 ? 'bg-emerald-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${leaderMatch.similarity}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                  เก็บประเด็นต้นแบบหัวหน้าได้ {leaderMatch.hitIds.length}/
                  {LEADER_CHECKPOINTS.length} จุดสำคัญ
                </p>
              </div>
            ) : null}

            {/* 4 Axes */}
            <div className="mt-5 space-y-4">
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
