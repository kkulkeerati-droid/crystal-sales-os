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
  RefreshCw,
  Square,
  Target,
  Upload,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { useSalesOS } from '@/lib/store';
import type {
  BusinessPersona,
  DealStage,
  IndustryPreset,
  LeadTemp,
} from '@/lib/types';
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
  subScores: {
    opening: number;
    discovery: number;
    objection: number;
    nextStep: number;
  };
}

interface TranscribeResult {
  engineMode: 'cloud_whisper' | 'local_browser';
  filename: string;
  fileSizeLabel?: string;
  durationSec: number;
  transcript: string;
  mom: TranscribeMom;
}

function getMeetingConfig(preset: IndustryPreset): Record<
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
> {
  return {
    first_meeting: {
      label: 'First Meeting (สำรวจปัญหา)',
      momTitle: `First Meeting MoM — ${preset.label}`,
      leftListTitle: 'Pain Points & ความต้องการหลัก',
      rightListTitle: 'ข้อกังวลเบื้องต้นของลูกค้า',
      nextStepTitle: 'Next Steps สู่รอบ Proposal',
      targetStage: 'proposal',
      targetStageLabel: 'Proposal (เสนอราคา)',
      developItems: preset.record.firstMeetingDevelop,
    },
    proposal_meeting: {
      label: 'Proposal Meeting (เสนอราคา & ปิดดีล)',
      momTitle: `Proposal Meeting MoM — ${preset.label}`,
      leftListTitle: 'คุณค่าและแพ็กเกจที่ลูกค้าอนุมัติ',
      rightListTitle: 'เงื่อนไขราคา / ข้อต่อรองก่อนเซ็นสัญญา',
      nextStepTitle: 'Closing Actions & เงื่อนไขยืนยันสั่งซื้อ',
      targetStage: 'negotiation',
      targetStageLabel: 'Negotiation (เจรจาปิดดีล)',
      developItems: preset.record.proposalMeetingDevelop,
    },
  };
}

function formatFileSize(bytes?: number): string | undefined {
  if (!bytes || bytes <= 0) return undefined;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function probeAudioDuration(file: File | Blob): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const finish = (val: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 1500);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : null;
      finish(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    audio.src = url;
  });
}

function parsePriceEstimate(
  priceRange: string,
  meetingType: MeetingType,
  fallbackDefault = 320000
): number {
  const nums = priceRange
    .match(/\d[\d,]*/g)
    ?.map((n) => Number(n.replace(/,/g, '')))
    .filter((n) => n >= 1000);
  if (nums && nums.length > 0) {
    const avg = nums.length >= 2 ? Math.round((nums[0] + nums[1]) / 2) : nums[0];
    return Math.round(avg / 1000) * 1000;
  }
  return meetingType === 'proposal_meeting'
    ? Math.round((fallbackDefault * 1.15) / 1000) * 1000
    : fallbackDefault;
}

function buildDemoTranscriptForPersona(
  persona: BusinessPersona,
  preset: IndustryPreset,
  meetingType: MeetingType
): string {
  const isCustomBrand =
    Boolean(persona.companyName.trim()) &&
    persona.companyName.trim() !== preset.persona.companyName;

  if (!isCustomBrand && meetingType === 'first_meeting') {
    return preset.record.demoTranscript;
  }

  const brand = persona.companyName.trim() || preset.persona.companyName;
  const product = persona.productService.trim() || preset.persona.productService;
  const uvp = persona.uniqueValue.trim() || preset.persona.uniqueValue;
  const obj =
    persona.commonObjections.trim().split(',')[0]?.trim() ||
    preset.roleplay.sampleObjection;
  const price = persona.priceRange.trim() || preset.persona.priceRange;

  if (meetingType === 'proposal_meeting') {
    return [
      `เซลส์ (${brand}): สวัสดีครับ${preset.record.demoContact} วันนี้ขอทบทวนใบเสนอราคา ${product} ช่วงงบ ${price} (${preset.taxBadge}) ครับ`,
      `ลูกค้า: ครับ ทางเราดูข้อเสนอแล้วสนใจมาก แต่ยังมีข้อกังวลเรื่อง "${obj}" และอยากยืนยันเงื่อนไข "${preset.paymentTerms}" ครับ`,
      `เซลส์: เข้าใจเลยครับ จุดเด่นของเราคือ ${uvp} พร้อมรับประกันความคุ้มค่าตามข้อตกลงในเอกสารครบถ้วนครับ`,
      `ลูกค้า: ถ้าเงื่อนไขชัดเจนแบบนี้ พร้อมนัดยืนยันสั่งซื้อและส่งเอกสารภายในวันศุกร์นี้ครับ`,
    ].join('\n');
  }

  return preset.record.demoTranscript;
}

function analyzeLocalTranscript(params: {
  transcript: string;
  filename: string;
  fileSizeBytes?: number;
  durationSec: number;
  meetingType: MeetingType;
  persona: BusinessPersona;
  preset: IndustryPreset;
  engineMode?: 'cloud_whisper' | 'local_browser';
}): TranscribeResult {
  const { transcript, filename, fileSizeBytes, durationSec, meetingType, persona, preset } =
    params;
  const defaultDemoText = buildDemoTranscriptForPersona(persona, preset, meetingType);
  const cleanText = transcript.trim() || defaultDemoText;
  const isPresetDemoText = cleanText === preset.record.demoTranscript;
  const lower = cleanText.toLowerCase();

  // Extract company / contact dynamically from transcript or preset context
  const companyMatch = cleanText.match(
    /(บริษัท\s+[^\n,.:()]{3,45}|คลินิก[^\n,.:()]{3,35}|โรงงาน[^\n,.:()]{3,35}|ร้าน[^\n,.:()]{3,35}|โครงการ[^\n,.:()]{3,35})/
  );
  const contactMatch = cleanText.match(
    /(คุณ[ก-๙a-zA-Z]{2,20}|พญ\.[ก-๙]{2,20}|นพ\.[ก-๙]{2,20}|ทพญ\.[ก-๙]{2,20}|ภญ\.[ก-๙]{2,20})/
  );

  const company = isPresetDemoText
    ? preset.record.demoCompany
    : companyMatch?.[1]?.trim() || preset.record.demoCompany;

  const contactName = isPresetDemoText
    ? preset.record.demoContact
    : contactMatch?.[1]?.trim() || preset.record.demoContact;

  // Dynamic scoring across all 20 industries
  const hasGreeting = /สวัสดี|ขอบคุณ|ทบทวน|อัปเดต|ตอนนี้/.test(cleanText);
  const hasPainDiscovery = /ปัญหา|กังวล|กระจัดกระจาย|ไม่ทัน|เสียเวลา|แพง|ช้า|รั่ว|ขาด|หาย|ว่าง|ตัดราคา|หลุด/.test(
    lower
  );
  const hasRoiValue = /roi|คุ้ม|คืนทุน|ฟรี|รับประกัน|สำรอง|ประหยัด|ลด|gmp|อย\.|200%|wht|1%|3%|0%|boq|pre-approve|shortlist|mock/.test(
    lower
  );
  const hasObjection = /กังวล|แพง|ราคา|เครดิต|จัดซื้อ|ส่วนลด|งบ|เทียบ|moq|กลัว|ขอ/.test(
    lower
  );
  const hasCommitment = /ศุกร์|อังคาร|พุธ|พฤหัส|เสาร์|อาทิตย์|สัปดาห์หน้า|นัด|proposal|po|ส่ง|ยืนยัน|สำรวจ|mockup|demo|ทดลอง/.test(
    lower
  );
  const lengthBonus = Math.min(12, Math.floor(cleanText.length / 45));

  const opening = Math.min(
    98,
    62 + (hasGreeting ? 16 : 4) + Math.min(10, Math.floor(durationSec / 8)) + (lengthBonus > 6 ? 6 : 2)
  );
  const discovery = Math.min(
    98,
    56 +
      (hasPainDiscovery ? 22 : 6) +
      (cleanText.includes('?') || cleanText.includes('ไหม') ? 10 : 3) +
      Math.min(8, lengthBonus)
  );
  const objection = Math.min(
    98,
    54 +
      (hasObjection ? 14 : 6) +
      (hasRoiValue ? 20 : 5) +
      (meetingType === 'proposal_meeting' ? 4 : 0)
  );
  const nextStep = Math.min(
    98,
    55 + (hasCommitment ? 26 : 6) + (hasRoiValue ? 8 : 2) + Math.min(7, lengthBonus)
  );
  const callScore = Math.round((opening + discovery + objection + nextStep) / 4);

  const recommendedTemp: LeadTemp =
    hasCommitment && hasRoiValue ? 'hot' : hasPainDiscovery || hasObjection ? 'warm' : 'cold';

  const painPoints = isPresetDemoText
    ? preset.record.demoPainPoints
    : [
        hasPainDiscovery
          ? `ลูกค้าพบปัญหาหลักด้าน: ${preset.record.demoPainPoints[0]}`
          : preset.coldEmail.hookPainFallback,
        `ต้องการโซลูชันที่ตอบโจทย์ ${persona.productService.trim() || preset.persona.productService}`,
      ];

  const objections = isPresetDemoText
    ? preset.record.demoObjections
    : [
        hasObjection
          ? `ประเด็นต่อรอง: ${preset.record.demoObjections[0] || preset.roleplay.sampleObjection}`
          : preset.roleplay.sampleObjection,
      ];

  const nextSteps = isPresetDemoText
    ? preset.record.demoNextSteps
    : meetingType === 'proposal_meeting'
    ? [
        `ส่งใบเสนอราคา 3 ทางเลือก (${preset.taxBadge}) พร้อมเงื่อนไข: ${preset.paymentTerms}`,
        preset.record.demoNextSteps[1] || 'ติดตามผลและยืนยันกำหนดสั่งซื้อภายใน 48 ชม.',
      ]
    : preset.record.demoNextSteps;

  const excerpt = cleanText.replace(/\s+/g, ' ').slice(0, 175);
  const summary = isPresetDemoText
    ? preset.record.demoSummary
    : meetingType === 'proposal_meeting'
    ? `สรุปรอบ Proposal (${company}): ${excerpt}${cleanText.length > 175 ? '...' : ''}`
    : `สรุปรอบ First Meeting (${company}): ${excerpt}${cleanText.length > 175 ? '...' : ''}`;

  return {
    engineMode: params.engineMode ?? 'local_browser',
    filename,
    fileSizeLabel: formatFileSize(fileSizeBytes),
    durationSec: Math.max(1, durationSec),
    transcript: cleanText,
    mom: {
      summary,
      company,
      contactName,
      painPoints,
      objections,
      nextSteps,
      recommendedTemp,
      estimatedValue: parsePriceEstimate(
        persona.priceRange,
        meetingType,
        preset.defaultDealValue
      ),
      callScore,
      subScores: { opening, discovery, objection, nextStep },
    },
  };
}

export default function RecordMomPage() {
  const router = useRouter();
  const { persona, activePreset, upsertDeal, setRematchContext, kieSettings } =
    useSalesOS();

  const [meetingType, setMeetingType] = useState<MeetingType>('first_meeting');
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<TranscribeResult | null>(null);

  // Editable MoM + local transcript re-analysis fields
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [temp, setTemp] = useState<LeadTemp>('hot');
  const [estimatedValue, setEstimatedValue] = useState(activePreset.defaultDealValue);
  const [editableTranscript, setEditableTranscript] = useState('');
  const [showTranscript, setShowTranscript] = useState(false);
  const [savedDealId, setSavedDealId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Refs to prevent stale closures inside MediaRecorder.onstop
  const elapsedSecRef = useRef(0);
  const liveTranscriptRef = useRef('');
  const meetingTypeRef = useRef<MeetingType>(meetingType);
  const personaRef = useRef(persona);
  const presetRef = useRef(activePreset);

  useEffect(() => {
    elapsedSecRef.current = elapsedSec;
  }, [elapsedSec]);

  useEffect(() => {
    liveTranscriptRef.current = liveTranscript;
  }, [liveTranscript]);

  useEffect(() => {
    meetingTypeRef.current = meetingType;
  }, [meetingType]);

  useEffect(() => {
    personaRef.current = persona;
  }, [persona]);

  useEffect(() => {
    presetRef.current = activePreset;
  }, [activePreset]);

  const activeMeetingCfg = getMeetingConfig(activePreset)[meetingType];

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
    setEditableTranscript(data.transcript);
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

  const tryServerTranscribe = async (
    init: RequestInit
  ): Promise<{ transcript: string; isCloud: boolean } | null> => {
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === '1') {
      return null;
    }
    try {
      const res = await fetch('/api/audio/transcribe', init);
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.toLowerCase().includes('application/json')) {
        return null;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        mode?: 'live' | 'demo';
        transcript?: string;
      };
      if (data.ok && typeof data.transcript === 'string' && data.transcript.trim()) {
        return {
          transcript: data.transcript.trim(),
          isCloud: data.mode === 'live',
        };
      }
      return null;
    } catch {
      return null;
    }
  };

  const runDemo15s = async () => {
    setProcessing(true);
    setErrorMsg(null);
    const fname =
      meetingTypeRef.current === 'first_meeting'
        ? 'demo-first-meeting-15s.webm'
        : 'demo-proposal-meeting-15s.webm';

    const serverHit = await tryServerTranscribe({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(),
      },
      body: JSON.stringify({
        mode: 'demo',
        filename: fname,
        durationSec: 15,
      }),
    });

    // Always analyze dynamically with current persona + activePreset + meetingType
    const transcriptToAnalyze = buildDemoTranscriptForPersona(
      personaRef.current,
      presetRef.current,
      meetingTypeRef.current
    );

    const analyzed = analyzeLocalTranscript({
      transcript: serverHit?.isCloud ? serverHit.transcript : transcriptToAnalyze,
      filename: fname,
      durationSec: 15,
      meetingType: meetingTypeRef.current,
      persona: personaRef.current,
      preset: presetRef.current,
      engineMode: serverHit?.isCloud ? 'cloud_whisper' : 'local_browser',
    });

    hydrateResult(analyzed);
    setProcessing(false);
  };

  const uploadAudioBlob = async (
    file: File | Blob,
    filename: string,
    fallbackDurationSec: number,
    capturedLiveText?: string
  ) => {
    setProcessing(true);
    setErrorMsg(null);

    const probedDuration = await probeAudioDuration(file);
    const finalDuration = probedDuration ?? Math.max(1, fallbackDurationSec);

    const formData = new FormData();
    formData.append('file', file, filename);
    formData.append('durationSec', String(finalDuration));

    const serverHit = await tryServerTranscribe({
      method: 'POST',
      headers: buildAuthHeaders(),
      body: formData,
    });

    const realText = capturedLiveText?.trim() || '';
    const transcriptToUse = serverHit?.isCloud
      ? serverHit.transcript
      : realText
      ? realText
      : buildDemoTranscriptForPersona(
          personaRef.current,
          presetRef.current,
          meetingTypeRef.current
        );

    const analyzed = analyzeLocalTranscript({
      transcript: transcriptToUse,
      filename,
      fileSizeBytes: file.size,
      durationSec: finalDuration,
      meetingType: meetingTypeRef.current,
      persona: personaRef.current,
      preset: presetRef.current,
      engineMode: serverHit?.isCloud ? 'cloud_whisper' : 'local_browser',
    });

    hydrateResult(analyzed);
    if (!serverHit?.isCloud) {
      setShowTranscript(true);
    }
    setProcessing(false);
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    setElapsedSec(0);
    elapsedSecRef.current = 0;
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
          const finalSec = Math.max(1, elapsedSecRef.current);
          const finalTranscript = liveTranscriptRef.current;
          void uploadAudioBlob(
            blob,
            `live-call-${Date.now()}.webm`,
            finalSec,
            finalTranscript
          );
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
          const joined = texts.join(' ');
          liveTranscriptRef.current = joined;
          setLiveTranscript(joined);
        };
        recog.onerror = () => {
          // Keep MediaRecorder running cleanly
        };
        recog.start();
        recognitionRef.current = recog;
      }

      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        elapsedSecRef.current += 1;
        setElapsedSec(elapsedSecRef.current);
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
      const analyzed = analyzeLocalTranscript({
        transcript: liveTranscriptRef.current,
        filename: `live-speech-${Date.now()}.webm`,
        durationSec: Math.max(1, elapsedSecRef.current),
        meetingType: meetingTypeRef.current,
        persona: personaRef.current,
        preset: presetRef.current,
        engineMode: 'local_browser',
      });
      hydrateResult(analyzed);
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void uploadAudioBlob(file, file.name, 45);
    e.target.value = '';
  };

  const handleReanalyzeEditableTranscript = () => {
    if (!result) return;
    const updated = analyzeLocalTranscript({
      transcript: editableTranscript,
      filename: result.filename,
      durationSec: result.durationSec,
      meetingType,
      persona,
      preset: activePreset,
      engineMode: 'local_browser',
    });
    updated.fileSizeLabel = result.fileSizeLabel;
    hydrateResult(updated);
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
          when="ใช้ทันทีหลังจบสายหรือประชุมกับลูกค้า ทำงานได้ทั้ง Cloud Whisper และ Local Browser Mode"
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
                  ไฟล์: {result.filename}
                  {result.fileSizeLabel ? ` (${result.fileSizeLabel})` : ''} ·{' '}
                  {formatDuration(result.durationSec)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    result.engineMode === 'cloud_whisper'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-100 text-slate-700'
                  }`}
                >
                  {result.engineMode === 'cloud_whisper'
                    ? 'Cloud Whisper Mode'
                    : 'Local Browser Mode'}
                </span>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  Stage: {activeMeetingCfg.targetStageLabel}
                </span>
              </div>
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

              {/* Collapsible & Editable Transcript for Local Browser Re-Analysis */}
              <div className="pt-3.5">
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-700"
                >
                  {showTranscript ? (
                    <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  {showTranscript
                    ? 'ซ่อนบทถอดเสียง / แก้ไขเพื่อวิเคราะห์ใหม่'
                    : 'ดูหรือวางบทถอดเสียงจริงเพื่อวิเคราะห์ MoM ใหม่'}
                </button>

                {showTranscript ? (
                  <div className="mt-3 space-y-2.5">
                    <textarea
                      rows={5}
                      value={editableTranscript}
                      onChange={(e) => setEditableTranscript(e.target.value)}
                      placeholder="วางหรือแก้ไขบทสนทนาจริงจากการประชุม แล้วกดปุ่ม วิเคราะห์ MoM ใหม่..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleReanalyzeEditableTranscript}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100/70"
                      >
                        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                        วิเคราะห์ MoM ใหม่จากข้อความนี้
                      </button>
                    </div>
                  </div>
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
