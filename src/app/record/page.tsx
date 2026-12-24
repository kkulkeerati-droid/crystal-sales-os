'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  FileAudio,
  FileText,
  Info,
  Loader2,
  Lock,
  MessageSquareText,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import { AgentBadge, AgentHeader } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import {
  MomResultPanel,
  type SavedDataHubConfirmation,
} from '@/components/record/MomResultPanel';
import {
  extractA4SignalsFromMom,
  generateHonestMom,
  probeAudioDuration,
} from '@/components/record/momAnalyzer';
import {
  getMeetingConfig,
  type MeetingType,
  type MomAnalysisResult,
  type RecordTab,
  type SpeechRecognitionLike,
} from '@/components/record/recordTypes';
import { buildDemoTranscriptForPersona } from '@/components/record/sampleDemo';
import { buildMeetingRecordPayload } from '@/lib/agents/recorder';
import { formatDuration, formatNumber, formatThaiDate } from '@/lib/formatters';
import {
  isGeminiApiKey,
  transcribeAudioWithGeminiDirect,
} from '@/lib/kieClient';
import { TEAM_REPS } from '@/lib/mock-data';
import { analyzeCallScorecard } from '@/lib/salesIntelligence';
import { useSalesOS } from '@/lib/store';
import { RecordsTable } from '@/components/record/RecordsTable';
import {
  canTranscribeUploadedAudio,
  hasBrowserSpeechRecognition,
  isStaticExportBuild,
  resolveTranscriptionMode,
} from '@/lib/transcription';
import type {
  LeadTemp,
  MeetingObjection,
  MeetingSkills,
  ObjectionCategory,
  PdpaConsentAudit,
  StuckQuestion,
  TranscriptionMode,
} from '@/lib/types';

const MODE_LABELS: Record<TranscriptionMode, string> = {
  'server-whisper': 'โหมดถอดเสียงเซิร์ฟเวอร์',
  'client-gemini': 'โหมดถอดเสียง Gemini ตรง (BYOK)',
  'live-speech': 'โหมดไมค์สดเบราว์เซอร์ (ไม่มีเซิร์ฟเวอร์ถอดไฟล์)',
  'text-only': 'โหมดข้อความเท่านั้น (ไม่มีเซิร์ฟเวอร์ถอดเสียง)',
};

const BOT_EMAIL_KEY = 'cso.a4.bot_email';
const DEFAULT_BOT_EMAIL = 'meetings-bot@sale-aiteammate.app';

export default function RecordMomPage() {
  const router = useRouter();
  const {
    hydrated,
    deals,
    meetingRecords,
    persona,
    activePreset,
    upsertDeal,
    addMeetingRecord,
    setRematchContext,
    kieSettings,
  } = useSalesOS();

  const [transcriptionMode, setTranscriptionMode] =
    useState<TranscriptionMode>('text-only');
  const [modeResolved, setModeResolved] = useState(false);
  const [activeTab, setActiveTab] = useState<RecordTab>('text');
  const userSelectedTabRef = useRef(false);

  const [pdpaFlags, setPdpaFlags] = useState({
    recordingConsent: false,
    aiProcessingConsent: false,
    coachingConsent: true,
    noExternalShareConsent: true,
  });
  const [pdpaConsentedAt, setPdpaConsentedAt] = useState<string | null>(null);
  const [pdpaGuardMsg, setPdpaGuardMsg] = useState<string | null>(null);
  const pdpaConsented =
    pdpaFlags.recordingConsent && pdpaFlags.aiProcessingConsent;

  // Which action was held back because consent 2 (AI processing) is not ticked.
  const [aiConsentWarning, setAiConsentWarning] = useState<
    'text' | 'reanalyze' | null
  >(null);
  const aiConsentWarningRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    aiConsentWarningRef.current?.scrollIntoView({ block: 'nearest' });
  }, [aiConsentWarning]);

  const updatePdpaFlag = (
    key: keyof typeof pdpaFlags,
    checked: boolean
  ) => {
    if (key === 'aiProcessingConsent' && checked) setAiConsentWarning(null);
    setPdpaFlags((prev) => {
      const next = { ...prev, [key]: checked };
      const requiredOk = next.recordingConsent && next.aiProcessingConsent;
      if (requiredOk) {
        setPdpaConsentedAt((old) => old ?? new Date().toISOString());
        setPdpaGuardMsg(null);
        setErrorMsg((curr) =>
          curr && curr.includes('PDPA') ? null : curr
        );
      } else {
        setPdpaConsentedAt(null);
      }
      return next;
    });
  };
  const [meetingType, setMeetingType] = useState<MeetingType>('first_meeting');
  const [selectedRepId, setSelectedRepId] = useState<string>(
    TEAM_REPS[0]?.id ?? 'rep-nat'
  );
  const [selectedDealId, setSelectedDealId] = useState<string>('');
  const [showHubRecords, setShowHubRecords] = useState(false);
  const [repFilter, setRepFilter] = useState<string>('all');
  const [botEmail, setBotEmail] = useState(DEFAULT_BOT_EMAIL);
  const [botCopied, setBotCopied] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(BOT_EMAIL_KEY);
      if (saved) setBotEmail(saved);
    } catch {
      // Storage blocked: keep the default.
    }
  }, []);

  const handleBotEmailChange = (value: string) => {
    setBotEmail(value);
    try {
      window.localStorage.setItem(BOT_EMAIL_KEY, value.trim());
    } catch {
      // Storage blocked: the value still applies to this session.
    }
  };

  const handleCopyBotEmail = async () => {
    const email = botEmail.trim();
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = email;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setBotCopied(true);
    window.setTimeout(() => setBotCopied(false), 1800);
  };

  // Text tab state
  const [pastedText, setPastedText] = useState('');

  // Upload tab honesty guard state
  const [blockedUploadFilename, setBlockedUploadFilename] = useState<
    string | null
  >(null);

  // Live Mic tab state
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');

  // Shared processing / error / MoM state
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<MomAnalysisResult | null>(null);

  // Editable CRM fields on MoM
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [temp, setTemp] = useState<LeadTemp>('warm');
  const [estimatedValue, setEstimatedValue] = useState(
    activePreset.defaultDealValue
  );
  const [editableTranscript, setEditableTranscript] = useState('');
  const [showTranscript, setShowTranscript] = useState(false);
  const [structuredObjections, setStructuredObjections] = useState<
    MeetingObjection[]
  >([]);
  const [stuckQuestions, setStuckQuestions] = useState<StuckQuestion[]>([]);
  const [meetingSkills, setMeetingSkills] = useState<MeetingSkills>({
    discovery: 70,
    objection: 70,
    closing: 70,
    rapport: 70,
  });
  const [savedHubResult, setSavedHubResult] =
    useState<SavedDataHubConfirmation | null>(null);

  // Hardware & timer refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Latest state refs for async recorder callbacks
  const elapsedSecRef = useRef(0);
  const liveTranscriptRef = useRef('');
  const meetingTypeRef = useRef<MeetingType>(meetingType);
  const personaRef = useRef(persona);
  const presetRef = useRef(activePreset);
  const kieSettingsRef = useRef(kieSettings);
  const transcriptionModeRef = useRef<TranscriptionMode>(transcriptionMode);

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

  useEffect(() => {
    kieSettingsRef.current = kieSettings;
  }, [kieSettings]);

  useEffect(() => {
    transcriptionModeRef.current = transcriptionMode;
  }, [transcriptionMode]);

  // Resolve transcription mode safely on client mount & whenever API key changes
  useEffect(() => {
    let cancelled = false;
    const hasKey = Boolean(kieSettings.apiKey.trim());

    void resolveTranscriptionMode({
      hasClientApiKey: hasKey,
      isGeminiKey: isGeminiApiKey(kieSettings.apiKey),
    }).then((mode) => {
      if (cancelled) return;
      setTranscriptionMode(mode);
      setModeResolved(true);
      if (mode === 'text-only' && !userSelectedTabRef.current) {
        setActiveTab('text');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [hydrated, kieSettings.apiKey]);

  // Sync optional ?dealId= shortcut from /prep or /crm on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const dealParam = params.get('dealId');
    if (dealParam && deals.some((d) => d.id === dealParam)) {
      setSelectedDealId(dealParam);
    }
  }, [deals]);

  // Cleanup active mic/timers on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recognitionRef.current?.stop();
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const activeMeetingCfg = getMeetingConfig(activePreset)[meetingType];

  const renderAiConsentWarning = (onUseLocal: () => void) => (
    <div
      ref={aiConsentWarningRef}
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-900"
    >
      <span className="flex min-w-0 flex-1 items-start gap-2">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
          strokeWidth={1.75}
        />
        <span>
          กรุณาติ๊กยินยอมข้อ 2 (ให้ AI ประมวลผล) ก่อนส่งข้อความเข้า AI ภายนอก
          หรือใช้งานต่อด้วย Smart Template ในเครื่อง
        </span>
      </span>
      <button
        type="button"
        disabled={processing}
        onClick={onUseLocal}
        className="inline-flex h-8 shrink-0 items-center rounded-lg bg-amber-800 px-3 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-50"
      >
        ใช้ Smart Template ในเครื่อง
      </button>
    </div>
  );

  const switchTab = (nextTab: RecordTab) => {
    userSelectedTabRef.current = true;
    setActiveTab(nextTab);
    setErrorMsg(null);
  };

  const applyMomResult = (data: MomAnalysisResult) => {
    const signals = extractA4SignalsFromMom(data, presetRef.current);
    setResult(data);
    const linked = deals.find((d) => d.id === selectedDealId);
    setCompany(linked?.company || data.mom.company);
    setContactName(linked?.contactName || data.mom.contactName);
    setTemp(data.mom.recommendedTemp);
    setEstimatedValue(linked?.value ?? data.mom.estimatedValue);
    setEditableTranscript(data.transcript);
    setStructuredObjections(signals.objections);
    setStuckQuestions(signals.stuckQuestions);
    setMeetingSkills(signals.skills);
    setSavedHubResult(null);
    setErrorMsg(null);
  };

  const buildAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {};
    const key = kieSettingsRef.current.apiKey.trim();
    const base = kieSettingsRef.current.baseUrl.trim();
    if (key) headers['x-kie-api-key'] = key;
    if (base) headers['x-kie-base-url'] = base;
    return headers;
  };

  /**
   * Calls server `/api/audio/transcribe` for REAL audio only.
   * Files > 3.5 MB automatically upload directly to Supabase Storage via `/api/audio/upload-url`
   * to bypass Vercel's 4.5 MB serverless body cap cleanly.
   * NEVER sends `mode: 'demo'` and NEVER fabricates a transcript on failure.
   */
  const requestServerAudioTranscription = async (
    file: File | Blob,
    filename: string,
    durationSec: number | null
  ): Promise<{ ok: true; transcript: string } | { ok: false; error: string }> => {
    if (isStaticExportBuild()) {
      const activeKey = kieSettingsRef.current.apiKey.trim();
      if (isGeminiApiKey(activeKey)) {
        return transcribeAudioWithGeminiDirect(
          activeKey,
          file,
          filename,
          kieSettingsRef.current.model
        );
      }
      return {
        ok: false,
        error:
          'โหมดนี้ไม่มีเซิร์ฟเวอร์ถอดเสียง ระบบจะไม่สร้างบันทึกการประชุมจากไฟล์เสียง กรุณาวางข้อความแชทหรือพิมพ์สรุปแทน',
      };
    }

    const LARGE_FILE_THRESHOLD = 3.5 * 1024 * 1024;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 58_000);

    try {
      let res: Response;

      if (file.size > LARGE_FILE_THRESHOLD) {
        // Step 1: Request signed Supabase Storage upload URL
        const urlRes = await fetch('/api/audio/upload-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename,
            size: file.size,
            type: file.type || 'audio/mpeg',
          }),
          signal: controller.signal,
        });
        const urlJson = (await urlRes.json().catch(() => ({}))) as {
          ok?: boolean;
          path?: string;
          signedUrl?: string;
          error?: string;
          message?: string;
        };
        if (!urlRes.ok || !urlJson.ok || !urlJson.signedUrl || !urlJson.path) {
          window.clearTimeout(timer);
          return {
            ok: false,
            error:
              urlJson.message ||
              urlJson.error ||
              'ไฟล์เสียงใหญ่กว่า 3.5 MB กรุณาเข้าสู่ระบบ Cloud Workspace เพื่ออัปโหลดไฟล์สูงสุด 25 MB',
          };
        }

        // Step 2: PUT file directly into private Supabase Storage bucket
        const putRes = await fetch(urlJson.signedUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': file.type || 'audio/mpeg',
          },
          body: file,
          signal: controller.signal,
        });
        if (!putRes.ok) {
          window.clearTimeout(timer);
          return {
            ok: false,
            error: `อัปโหลดไฟล์เสียงขึ้นพื้นที่จัดเก็บชั่วคราวไม่สำเร็จ (HTTP ${putRes.status})`,
          };
        }

        // Step 3: Trigger server-to-server Gemini/Whisper transcription by storage path
        res = await fetch('/api/audio/transcribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...buildAuthHeaders(),
          },
          body: JSON.stringify({
            path: urlJson.path,
            filename,
            mimeType: file.type || 'audio/mpeg',
            durationSec:
              typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
                ? durationSec
                : undefined,
          }),
          signal: controller.signal,
        });
      } else {
        const formData = new FormData();
        formData.append('file', file, filename);
        if (
          typeof durationSec === 'number' &&
          Number.isFinite(durationSec) &&
          durationSec > 0
        ) {
          formData.append('durationSec', String(durationSec));
        }

        res = await fetch('/api/audio/transcribe', {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: formData,
          signal: controller.signal,
        });
      }
      window.clearTimeout(timer);

      const ct = res.headers.get('content-type') || '';
      if (!ct.toLowerCase().includes('application/json')) {
        return {
          ok: false,
          error: `เซิร์ฟเวอร์ถอดเสียงไม่พร้อมใช้งาน (HTTP ${res.status}) ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาใช้แท็บวางข้อความแทน`,
        };
      }

      const payload = (await res.json()) as {
        ok?: boolean;
        mode?: string;
        transcript?: string;
        error?: string;
        message?: string;
      };

      if (
        res.ok &&
        payload.ok === true &&
        payload.mode === 'live' &&
        typeof payload.transcript === 'string' &&
        payload.transcript.trim()
      ) {
        return { ok: true, transcript: payload.transcript.trim() };
      }

      return {
        ok: false,
        error:
          payload.error ||
          payload.message ||
          `ถอดเสียงจากเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ${res.status}) ระบบจะไม่สร้างบันทึกจำลอง กรุณาวางข้อความแทน`,
      };
    } catch {
      window.clearTimeout(timer);
      return {
        ok: false,
        error:
          'เชื่อมต่อเซิร์ฟเวอร์ถอดเสียงไม่สำเร็จหรือหมดเวลา ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาวางข้อความแทน',
      };
    }
  };

  // Same condition under which generateHonestMom sends the transcript to an external model.
  const needsAiConsent =
    Boolean(kieSettings.apiKey.trim()) &&
    kieSettings.tier !== 'demo' &&
    !pdpaFlags.aiProcessingConsent;
  // Without a key, generateHonestMom stays on the on-device Smart Template.
  const localOnlySettings = { ...kieSettings, apiKey: '' };

  // 1. Text Tab Flow ("วิเคราะห์ข้อความเป็น MoM")
  const handleAnalyzePastedText = async (localOnly = false) => {
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setErrorMsg('กรุณาวางข้อความแชท LINE หรือสรุปการคุยก่อนกดวิเคราะห์');
      return;
    }

    if (!localOnly && needsAiConsent) {
      setAiConsentWarning('text');
      return;
    }

    setAiConsentWarning(null);
    setProcessing(true);
    setErrorMsg(null);
    setBlockedUploadFilename(null);

    const generated = await generateHonestMom({
      transcript: trimmed,
      sourceLabel: 'ข้อความแชท / บันทึกที่วาง',
      durationSec: null,
      meetingType,
      persona,
      preset: activePreset,
      isSampleDemo: false,
      kieSettings: localOnly ? localOnlySettings : kieSettings,
    });

    setProcessing(false);
    if (!generated) {
      setErrorMsg('ไม่สามารถวิเคราะห์ข้อความว่างได้ กรุณาตรวจสอบข้อความอีกครั้ง');
      return;
    }
    applyMomResult(generated);
  };

  // 2. Audio Upload Tab Flow (STRICT HONESTY GUARD)
  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!pdpaConsented) {
      setPdpaGuardMsg(
        'กรุณาติ๊กยืนยันข้อ 1 (ยินยอมบันทึกเสียง) และข้อ 2 (ยินยอมให้ AI ประมวลผล) ในด่าน PDPA ด้านบนก่อนอัปโหลดไฟล์เสียง'
      );
      return;
    }

    setErrorMsg(null);

    // STRICT HONESTY (§1.4 & §4.1): Never fabricate MoM when server transcription is unavailable
    if (!canTranscribeUploadedAudio(transcriptionMode)) {
      setResult(null);
      setSavedHubResult(null);
      setBlockedUploadFilename(file.name);
      return;
    }

    setBlockedUploadFilename(null);
    setProcessing(true);

    const probedDuration = await probeAudioDuration(file);
    const finalDuration = probedDuration;

    const transcription = await requestServerAudioTranscription(
      file,
      file.name,
      finalDuration
    );

    if (!transcription.ok) {
      setProcessing(false);
      setResult(null);
      setSavedHubResult(null);
      setErrorMsg(transcription.error);
      return;
    }

    const generated = await generateHonestMom({
      transcript: transcription.transcript,
      sourceLabel: file.name,
      fileSizeBytes: file.size,
      durationSec: finalDuration,
      meetingType: meetingTypeRef.current,
      persona: personaRef.current,
      preset: presetRef.current,
      isSampleDemo: false,
      kieSettings: kieSettingsRef.current,
    });

    setProcessing(false);
    if (!generated) {
      setResult(null);
      setSavedHubResult(null);
      setErrorMsg(
        'ไม่พบข้อความเสียงพูดที่นำมาสรุปได้ กรุณาวางข้อความในแท็บวางข้อความแทน'
      );
      return;
    }

    applyMomResult(generated);
  };

  // 3. Live Microphone Flow (STRICT HONESTY GUARD)
  const finalizeLiveRecording = async (recordedBlob?: Blob) => {
    const duration = Math.max(1, elapsedSecRef.current);
    const browserSpeechText = liveTranscriptRef.current.trim();
    const canUseWhisper = canTranscribeUploadedAudio(
      transcriptionModeRef.current
    );

    setProcessing(true);
    setErrorMsg(null);

    let finalTranscript = '';
    let sourceLabel = 'บันทึกไมค์สด';

    if (canUseWhisper && recordedBlob && recordedBlob.size > 0) {
      const whisperRes = await requestServerAudioTranscription(
        recordedBlob,
        `live-mic-${Date.now()}.webm`,
        duration
      );
      if (whisperRes.ok) {
        finalTranscript = whisperRes.transcript;
        sourceLabel =
          transcriptionModeRef.current === 'client-gemini'
            ? 'บันทึกไมค์สด (Gemini Direct)'
            : 'บันทึกไมค์สด (Server Whisper)';
      } else if (browserSpeechText) {
        finalTranscript = browserSpeechText;
        sourceLabel = 'บันทึกไมค์สด (Web Speech)';
      } else {
        setProcessing(false);
        setResult(null);
        setSavedHubResult(null);
        setErrorMsg(whisperRes.error);
        return;
      }
    } else if (browserSpeechText) {
      finalTranscript = browserSpeechText;
      sourceLabel = 'บันทึกไมค์สด (Web Speech)';
    } else {
      setProcessing(false);
      setResult(null);
      setSavedHubResult(null);
      setErrorMsg(
        'ระบบตรวจไม่พบข้อความเสียงพูดจากไมโครโฟน ระบบจะไม่สร้างบันทึกจำลอง กรุณาลองพูดใหม่อีกครั้ง หรือใช้แท็บวางแชท LINE / ข้อความแทน'
      );
      return;
    }

    const generated = await generateHonestMom({
      transcript: finalTranscript,
      sourceLabel,
      fileSizeBytes: recordedBlob?.size,
      durationSec: duration,
      meetingType: meetingTypeRef.current,
      persona: personaRef.current,
      preset: presetRef.current,
      isSampleDemo: false,
      kieSettings: kieSettingsRef.current,
    });

    setProcessing(false);
    if (!generated) {
      setResult(null);
      setSavedHubResult(null);
      setErrorMsg(
        'ไม่สามารถสรุปข้อความจากไมค์สดได้ กรุณาใช้แท็บวางแชท LINE / ข้อความแทน'
      );
      return;
    }

    applyMomResult(generated);
  };

  const handleStartRecording = async () => {
    if (!pdpaConsented) {
      setPdpaGuardMsg(
        'กรุณาติ๊กยืนยันข้อ 1 (ยินยอมบันทึกเสียง) และข้อ 2 (ยินยอมให้ AI ประมวลผล) ในด่าน PDPA ด้านบนก่อนเริ่มบันทึกไมค์สด'
      );
      return;
    }

    setErrorMsg(null);
    setBlockedUploadFilename(null);
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    setElapsedSec(0);
    elapsedSecRef.current = 0;
    chunksRef.current = [];

    const hasSpeechApi = hasBrowserSpeechRecognition();
    const canUseServerAudio = canTranscribeUploadedAudio(transcriptionMode);
    const hasGetUserMedia =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia);

    if (!hasGetUserMedia || (!hasSpeechApi && !canUseServerAudio)) {
      setResult(null);
      setSavedHubResult(null);
      setErrorMsg(
        'เบราว์เซอร์นี้ไม่รองรับการถอดเสียงจากไมค์สด (เช่น เปิดในแอป LINE/Facebook หรือ Safari รุ่นเก่า) กรุณาเปลี่ยนไปใช้แท็บวางแชท LINE / ข้อความแทน'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      if (canUseServerAudio && typeof MediaRecorder !== 'undefined') {
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          void finalizeLiveRecording(blob);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      }

      if (hasSpeechApi) {
        const win = window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionLike;
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        };
        const SpeechCtor =
          win.SpeechRecognition || win.webkitSpeechRecognition;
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
            const joined = texts.join(' ').trim();
            liveTranscriptRef.current = joined;
            setLiveTranscript(joined);
          };
          recog.onerror = () => {
            // Handled cleanly when user stops recording if no speech text was captured
          };
          recog.start();
          recognitionRef.current = recog;
        }
      }

      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        elapsedSecRef.current += 1;
        setElapsedSec(elapsedSecRef.current);
      }, 1000);
    } catch {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      setResult(null);
      setSavedHubResult(null);
      setErrorMsg(
        'ไม่สามารถเข้าถึงไมโครโฟนได้ (สิทธิ์ถูกปฏิเสธหรือไม่พบไมโครโฟน) กรุณาอนุญาตสิทธิ์ไมค์ในเบราว์เซอร์ หรือไปที่แท็บวางแชท LINE / ข้อความแทน'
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

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    } else {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      void finalizeLiveRecording();
    }
  };

  // 4. Separate Sample Demo Button ONLY ("ดูตัวอย่างการทำงาน" tagged with "ข้อมูลตัวอย่าง")
  const handleRunSampleDemo = async () => {
    setProcessing(true);
    setErrorMsg(null);
    setBlockedUploadFilename(null);

    const sampleTranscript = buildDemoTranscriptForPersona(
      personaRef.current,
      presetRef.current,
      meetingTypeRef.current
    );

    const generated = await generateHonestMom({
      transcript: sampleTranscript,
      sourceLabel:
        meetingTypeRef.current === 'first_meeting'
          ? 'ชุดบทสนทนาตัวอย่าง (First Meeting)'
          : 'ชุดบทสนทนาตัวอย่าง (Proposal Meeting)',
      durationSec: 15,
      meetingType: meetingTypeRef.current,
      persona: personaRef.current,
      preset: presetRef.current,
      isSampleDemo: true,
      kieSettings: kieSettingsRef.current,
    });

    setProcessing(false);
    if (generated) {
      applyMomResult(generated);
    }
  };

  const handleReanalyzeEditableTranscript = async (localOnly = false) => {
    if (!result || !editableTranscript.trim()) return;
    if (!localOnly && needsAiConsent) {
      setAiConsentWarning('reanalyze');
      return;
    }
    setAiConsentWarning(null);
    setProcessing(true);
    setErrorMsg(null);

    const updated = await generateHonestMom({
      transcript: editableTranscript,
      sourceLabel: result.sourceLabel,
      durationSec: result.durationSec,
      meetingType,
      persona,
      preset: activePreset,
      isSampleDemo: result.isSampleDemo,
      kieSettings: localOnly ? localOnlySettings : kieSettings,
    });

    setProcessing(false);
    if (updated) {
      updated.fileSizeLabel = result.fileSizeLabel;
      applyMomResult(updated);
    }
  };

  const handleSaveToDataHub = () => {
    if (!result) return;
    const targetRep =
      TEAM_REPS.find((r) => r.id === selectedRepId) ?? TEAM_REPS[0];
    const cleanCompany = company.trim() || result.mom.company;
    const cleanContact = contactName.trim() || result.mom.contactName;

    let targetDealId = selectedDealId;
    if (!targetDealId || !deals.some((d) => d.id === targetDealId)) {
      const created = upsertDeal({
        company: cleanCompany,
        contactName: cleanContact,
        temp: 'warm',
        value: estimatedValue,
        stage: meetingType === 'first_meeting' ? 'new' : 'discovery',
        owner: targetRep ? `${targetRep.name} (${targetRep.role})` : 'ทีมขาย',
        source:
          meetingType === 'first_meeting'
            ? 'First Meeting MoM (A4)'
            : 'Proposal Meeting MoM (A4)',
        painPoints: result.mom.painPoints,
        objection:
          structuredObjections[0]?.text ||
          result.mom.objections[0] ||
          activePreset.roleplay.sampleObjection,
        preMeetingBrief: result.mom.summary,
      });
      targetDealId = created.id;
      setSelectedDealId(created.id);
    }

    const payload = buildMeetingRecordPayload({
      result,
      dealId: targetDealId,
      repId: targetRep?.id ?? 'rep-nat',
      stage: meetingType === 'first_meeting' ? 'first' : 'proposal',
      estimatedValue,
      contactName: cleanContact,
      objectionsOverride: structuredObjections,
      stuckQuestionsOverride: stuckQuestions,
      skillsOverride: meetingSkills,
      preset: activePreset,
    });

    const transcriptForScore = editableTranscript.trim() || result.transcript;
    const pdpaConsent: PdpaConsentAudit = {
      recordingConsent: pdpaFlags.recordingConsent,
      aiProcessingConsent: pdpaFlags.aiProcessingConsent,
      coachingConsent: pdpaFlags.coachingConsent,
      noExternalShareConsent: pdpaFlags.noExternalShareConsent,
      consentedAt: pdpaConsentedAt ?? new Date().toISOString(),
    };
    const callScorecard = analyzeCallScorecard(transcriptForScore);

    const { record, draft } = addMeetingRecord({
      ...payload,
      pdpaConsent,
      callScorecard,
    });
    setSavedHubResult({
      recordId: record.id,
      draftId: draft.id,
      dealId: targetDealId,
      companyName: cleanCompany,
    });
  };

  const handleObjectionCategoryChange = (
    index: number,
    category: ObjectionCategory
  ) => {
    setStructuredObjections((prev) =>
      prev.map((obj, idx) => (idx === index ? { ...obj, category } : obj))
    );
  };

  const handleToggleStuckAnswered = (index: number) => {
    setStuckQuestions((prev) =>
      prev.map((sq, idx) =>
        idx === index ? { ...sq, answered: !sq.answered } : sq
      )
    );
  };

  const handleAddStuckQuestion = (question: string) => {
    setStuckQuestions((prev) => [
      ...prev,
      { question: question.trim(), answered: false },
    ]);
  };

  const handleRemoveStuckQuestion = (index: number) => {
    setStuckQuestions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const dealMap = useMemo(
    () => new Map(deals.map((d) => [d.id, d])),
    [deals]
  );

  const repMap = useMemo(
    () => new Map(TEAM_REPS.map((r) => [r.id, r])),
    []
  );

  const repOptions = useMemo(() => {
    const ids = new Set<string>([
      ...TEAM_REPS.map((r) => r.id),
      ...meetingRecords.map((r) => r.repId),
    ]);
    return [...ids].map((id) => ({
      id,
      label: repMap.get(id)?.name ?? id,
      count: meetingRecords.filter((r) => r.repId === id).length,
    }));
  }, [meetingRecords, repMap]);

  const filteredRecords = useMemo(
    () =>
      repFilter === 'all'
        ? meetingRecords
        : meetingRecords.filter((r) => r.repId === repFilter),
    [meetingRecords, repFilter]
  );

  const liveCallScorecard = useMemo(
    () =>
      result
        ? analyzeCallScorecard(editableTranscript.trim() || result.transcript)
        : undefined,
    [result, editableTranscript]
  );

  const handleRematchRolePlay = () => {
    if (!result) return;
    setRematchContext({
      dealId: savedHubResult?.dealId || selectedDealId || undefined,
      company: company.trim() || result.mom.company,
      contactName: contactName.trim() || result.mom.contactName,
      buyerLevel:
        meetingType === 'proposal_meeting' ? 'procurement' : 'manager',
      scenario: result.mom.summary,
      objectionToPractice:
        structuredObjections[0]?.text ||
        result.mom.objections[0] ||
        activePreset.roleplay.sampleObjection,
      source: 'record',
    });
    router.push('/roleplay');
  };

  return (
    <div className="min-w-0 space-y-5">
      {/* Meeting Bot Email & Calendar Invite */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold text-[#09090B]">
            ศูนย์รวมบันทึกการประชุม · Meeting Record Hub
          </h2>
          <HelpTip
            title="เชิญ Meeting Bot เข้าประชุม"
            what="เก็บอีเมลของ Meeting Bot ไว้ให้คัดลอกไปเชิญในปฏิทินประชุม"
            when="ใช้ตอนสร้างนัดกับลูกค้าใน Google Meet, Zoom หรือ MS Teams"
            result="อีเมลบอทอยู่ในรายชื่อผู้เข้าร่วม โดยหน้านี้ยังไม่ได้ดึงไฟล์บันทึกจากบอทให้อัตโนมัติ"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="email"
            aria-label="อีเมล Meeting Bot"
            value={botEmail}
            onChange={(e) => handleBotEmailChange(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#09090B] focus:border-[#1D4ED8] focus:outline-none sm:max-w-sm"
          />
          <button
            type="button"
            onClick={() => void handleCopyBotEmail()}
            disabled={!botEmail.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
          >
            {botCopied ? (
              <Check className="h-3.5 w-3.5" strokeWidth={2} />
            ) : (
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {botCopied ? 'คัดลอกแล้ว' : 'Copy Email'}
          </button>
        </div>

        <ul className="mt-3 space-y-1 text-xs leading-relaxed text-slate-600">
          <li>
            <strong className="font-semibold text-[#09090B]">Google Meet:</strong>{' '}
            เปิดนัดใน Google Calendar แล้ววางอีเมลในช่อง &quot;เพิ่มผู้เข้าร่วม&quot; จากนั้นกดบันทึกและส่งคำเชิญ
          </li>
          <li>
            <strong className="font-semibold text-[#09090B]">Zoom:</strong>{' '}
            แก้ไขนัดในปฏิทินที่ใช้ส่งคำเชิญ แล้วเพิ่มอีเมลเป็นผู้เข้าร่วม (Invitees)
          </li>
          <li>
            <strong className="font-semibold text-[#09090B]">MS Teams:</strong>{' '}
            เปิดนัดในปฏิทิน Teams แล้วเพิ่มอีเมลในช่อง Required attendees จากนั้นกด Send
          </li>
        </ul>
        <p className="mt-2 text-[11px] text-slate-500">
          ก่อนใช้จริง ตรวจสอบว่ากล่องอีเมลนี้เป็นของทีมคุณและมีบอทรับอยู่ และแจ้งผู้เข้าร่วมประชุมเรื่องการบันทึกเสียงตาม PDPA
        </p>
      </section>

      {/* 1. Mandatory 4-Toggle Thai PDPA Consent Gate */}
      <section
        aria-label="ด่านขอความยินยอม PDPA พ.ศ. 2562 (4 ข้อ)"
        className={`rounded-2xl border p-4 transition-colors sm:p-5 ${
          pdpaConsented
            ? 'border-blue-200 bg-blue-50/40'
            : 'border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                pdpaConsented
                  ? 'border-blue-200 bg-white text-blue-600'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  ด่านขอความยินยอม PDPA พ.ศ. 2562 (4 ข้อ)
                </h2>
                <HelpTip
                  title="ด่านขอความยินยอม PDPA พ.ศ. 2562"
                  what="ตรวจสอบความยินยอม 4 ข้อก่อนบันทึกเสียงหรืออัปโหลดไฟล์เสียงจริงของลูกค้า โดยข้อ 1 และข้อ 2 เป็นเงื่อนไขบังคับ"
                  when="ต้องยืนยันข้อ 1–2 ทุกครั้งก่อนเริ่มไมค์สดหรืออัปโหลดไฟล์เสียง (แท็บวางข้อความใช้งานได้ทันที)"
                  result="บันทึกหลักฐานความยินยอมพร้อมเวลาที่กดยินยอม (consentedAt) แนบไปกับ MeetingRecord ในคลัง A4"
                />
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                ยืนยันข้อ 1 และข้อ 2 เพื่อปลดล็อกไมค์สดและอัปโหลดไฟล์เสียง · แนบ Audit Log อัตโนมัติเมื่อบันทึกเข้า Data Hub
              </p>
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              pdpaConsented
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {pdpaConsented ? (
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {pdpaConsented ? 'ผ่านเกณฑ์บังคับ 2/2 ข้อ' : 'รอติ๊กข้อบังคับ 1–2'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {(
            [
              {
                key: 'recordingConsent',
                id: 'pdpa-consent-recording',
                title: '1. แจ้งผู้เข้าร่วมและได้รับความยินยอมให้บันทึกเสียงแล้ว',
                badge: 'จำเป็นสำหรับไมค์/อัปโหลด',
                required: true,
              },
              {
                key: 'aiProcessingConsent',
                id: 'pdpa-consent-ai',
                title: '2. ยินยอมให้ AI ประมวลผลถอดเสียงและสรุป MoM',
                badge: 'จำเป็นสำหรับไมค์/อัปโหลด',
                required: true,
              },
              {
                key: 'coachingConsent',
                id: 'pdpa-consent-coaching',
                title: '3. อนุญาตให้นำบทสรุปไปใช้โค้ชทีมขายภายในองค์กร',
                badge: 'ตัวเลือกองค์กร',
                required: false,
              },
              {
                key: 'noExternalShareConsent',
                id: 'pdpa-consent-no-external',
                title:
                  '4. ยืนยันไม่นำข้อมูลลูกค้าจริงไปเผยแพร่หรือใช้ในโหมดเดโมภายนอก',
                badge: 'การคุ้มครองข้อมูล',
                required: false,
              },
            ] as const
          ).map((item) => {
            const isChecked = pdpaFlags[item.key];
            return (
              <label
                key={item.key}
                htmlFor={item.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                  isChecked
                    ? 'border-blue-200 bg-white'
                    : item.required
                      ? 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <input
                  id={item.id}
                  type="checkbox"
                  checked={isChecked}
                  onChange={(e) => updatePdpaFlag(item.key, e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block text-xs font-medium leading-snug text-slate-900">
                    {item.title}
                  </span>
                  <span
                    className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      item.required
                        ? isChecked
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        {pdpaGuardMsg ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-900"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              strokeWidth={1.75}
            />
            <span className="min-w-0 break-words">{pdpaGuardMsg}</span>
          </div>
        ) : pdpaConsentedAt ? (
          <p className="mt-3 text-[11px] text-slate-500 tabular-nums">
            บันทึกเวลายืนยันความยินยอมแล้ว:{' '}
            {formatThaiDate(pdpaConsentedAt, { includeTime: true })}
          </p>
        ) : null}
      </section>

      {/* 2. Studio Capture Card with Meeting Type, Sample Demo Trigger, and 3 Clean Tabs */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {/* Top Bar: Meeting Type Selector + Mode Status + Sample Demo Button */}
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="เลือกประเภทการประชุม"
              className="inline-flex max-w-full flex-wrap rounded-xl bg-slate-100 p-1"
            >
              {(
                [
                  {
                    id: 'first_meeting',
                    label: 'First Meeting (สำรวจปัญหา)',
                  },
                  {
                    id: 'proposal_meeting',
                    label: 'Proposal Meeting (เสนอราคา)',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMeetingType(opt.id);
                    setSavedHubResult(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    meetingType === opt.id
                      ? 'bg-white font-semibold text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <HelpTip
              title="ประเภทการประชุม"
              what="กำหนดบริบทการสรุป MoM และขั้นดีลเป้าหมายที่จะอัปเดตลง CRM"
              when="เลือก First Meeting เมื่อเพิ่งสำรวจความต้องการ หรือเลือก Proposal Meeting เมื่อคุยใบเสนอราคา"
              result="First Meeting จะเตรียมส่งดีลไปขั้นเสนอราคา ส่วน Proposal Meeting จะส่งไปขั้นเจรจาเงื่อนไข"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
            <div className="inline-flex items-center gap-1.5">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                {modeResolved
                  ? MODE_LABELS[transcriptionMode]
                  : 'กำลังตรวจสอบโหมดถอดเสียง...'}
              </span>
              <HelpTip
                title="สถานะระบบถอดเสียง"
                what="ตรวจสอบอัตโนมัติว่าสภาพแวดล้อมปัจจุบันมีเซิร์ฟเวอร์ถอดเสียง (Whisper) หรือรองรับเฉพาะไมค์สด/ข้อความ"
                when="ระบบตรวจสอบให้เองเมื่อเปิดหน้านี้โดยไม่ปลอมแปลงผลถอดเสียง"
                result="หากไม่มีเซิร์ฟเวอร์ถอดเสียง ระบบจะตั้งแท็บวางข้อความเป็นค่าเริ่มต้นและแจ้งเตือนอย่างตรงไปตรงมา"
              />
            </div>

            {/* Separate Sample Demo Button clearly tagged with pill "ข้อมูลตัวอย่าง" */}
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={processing || isRecording}
                onClick={() => void handleRunSampleDemo()}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 disabled:opacity-50"
              >
                {processing ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-blue-600"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Play
                    className="h-3.5 w-3.5 text-blue-600"
                    strokeWidth={1.75}
                  />
                )}
                <span>ดูตัวอย่างการทำงาน</span>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  ข้อมูลตัวอย่าง
                </span>
              </button>
              <HelpTip
                title="ดูตัวอย่างการทำงาน"
                what="โหลดบทสนทนาจำลองตามกลุ่มธุรกิจที่เลือกเพื่อดูรูปแบบรายงาน MoM และการให้คะแนน"
                when="ใช้เมื่อต้องการทดลองดูตัวอย่างผลลัพธ์ก่อนใช้งานกับข้อมูลลูกค้าจริง"
                result="สร้างตัวอย่าง MoM ที่ติดป้าย ข้อมูลตัวอย่าง ชัดเจน แยกจากไฟล์เสียงจริงของผู้ใช้ 100%"
              />
            </div>
          </div>
        </div>

        {/* A4 Central Hub Metadata Strip: Agent Header + Rep Selector + Link Existing Deal */}
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/40 px-4 py-3.5 sm:px-6">
          <AgentHeader
            agent="A4"
            rightSlot={
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
                <Database className="h-3 w-3 text-blue-600" strokeWidth={1.75} />
                คลังบันทึกประชุม A4: {formatNumber(meetingRecords.length)} รายการ
              </span>
            }
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="record-rep-select"
                className="mb-1 block text-[11px] font-medium text-slate-600"
              >
                พนักงานขายที่เข้าประชุม (Rep)
              </label>
              <select
                id="record-rep-select"
                value={selectedRepId}
                onChange={(e) => setSelectedRepId(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {TEAM_REPS.map((rep) => (
                  <option key={rep.id} value={rep.id}>
                    {rep.name} ({rep.role}) — คะแนนเฉลี่ย {rep.score}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="record-deal-select"
                className="mb-1 block text-[11px] font-medium text-slate-600"
              >
                ผูกกับดีลใน CRM (สร้างใหม่ได้อัตโนมัติ)
              </label>
              <select
                id="record-deal-select"
                value={selectedDealId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedDealId(nextId);
                  setSavedHubResult(null);
                  const found = deals.find((d) => d.id === nextId);
                  if (found) {
                    setCompany(found.company);
                    setContactName(found.contactName);
                    setEstimatedValue(found.value);
                  }
                }}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">-- สร้างดีลใหม่ใน CRM อัตโนมัติ --</option>
                {deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.company} — {d.contactName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 3 Clean Input Mode Tabs */}
        <div
          role="tablist"
          aria-label="ช่องทางนำเข้าบทสนทนา"
          className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/70"
        >
          {(
            [
              {
                id: 'text',
                label: 'วางแชท LINE / ข้อความ',
                icon: MessageSquareText,
              },
              {
                id: 'upload',
                label: 'อัปโหลดเสียง',
                icon: Upload,
              },
              {
                id: 'mic',
                label: 'ไมค์สด',
                icon: Mic,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => switchTab(tab.id)}
                className={`flex min-w-0 items-center justify-center gap-1.5 border-b-2 px-2 py-3 text-center text-xs font-semibold transition-colors sm:px-4 ${
                  isActive
                    ? 'border-blue-600 bg-white text-blue-700'
                    : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Panels */}
        <div className="p-4 sm:p-6">
          {/* TAB 1: วางแชท LINE / ข้อความ */}
          {activeTab === 'text' ? (
            <div role="tabpanel" className="space-y-4">
              <div className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                <div className="flex min-w-0 items-start gap-2">
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-blue-600"
                    strokeWidth={1.75}
                  />
                  <span className="min-w-0">
                    คำแนะนำด้านข้อมูลส่วนบุคคล (PDPA): กรุณาปกปิดเลขบัตรประชาชน เลขบัญชีธนาคาร หรือข้อมูลอ่อนไหวก่อนวางข้อความแชท
                  </span>
                </div>
                <HelpTip
                  title="การวางแชท LINE หรือข้อความสรุป"
                  what="วางบทสนทนาจากแชท LINE OA อีเมล หรือจดบันทึกสั้น ๆ หลังคุยกับลูกค้าเพื่อสร้าง MoM"
                  when="ใช้งานได้ทันทีทุกอุปกรณ์รวมถึงโหมด Static และเมื่อเปิดในแอป LINE/Facebook"
                  result="สกัดประเด็นปัญหา ข้อโต้แย้ง ขั้นตอนถัดไป และเตรียมบันทึกเข้า CRM ทันที"
                />
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="record-line-chat-textarea"
                    className="text-xs font-semibold text-slate-900"
                  >
                    ข้อความแชท LINE / บันทึกการประชุม ({activeMeetingCfg.label})
                  </label>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    ความยาว {formatNumber(pastedText.trim().length)} ตัวอักษร
                  </span>
                </div>
                <textarea
                  id="record-line-chat-textarea"
                  rows={6}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="วางข้อความแชทลูกค้าจาก LINE หรือพิมพ์สรุปสิ่งที่คุย เช่น บริษัทลูกค้า ปัญหาที่พบ งบประมาณ และนัดหมายถัดไป..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  ขั้นดีลเป้าหมายหลังบันทึก:{' '}
                  <strong className="font-semibold text-slate-800">
                    {activeMeetingCfg.targetStageLabel}
                  </strong>
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={processing || !pastedText.trim()}
                    onClick={() => void handleAnalyzePastedText()}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                  >
                    {processing ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                    )}
                    วิเคราะห์ข้อความเป็น MoM
                  </button>
                  <HelpTip
                    title="วิเคราะห์ข้อความเป็น MoM"
                    what="ประมวลผลข้อความที่วางไว้ให้กลายเป็นบันทึกการประชุม (MoM) พร้อมคะแนนการขาย"
                    when="กดหลังจากวางแชท LINE หรือพิมพ์สรุปการประชุมลงในกล่องข้อความแล้ว"
                    result="แสดงผลสรุป MoM ด้านล่างพร้อมป้ายระบุแหล่งสร้าง (Smart Template หรือ AI (Kie.ai)) ตามจริง"
                  />
                </div>
              </div>

              {aiConsentWarning === 'text'
                ? renderAiConsentWarning(() => void handleAnalyzePastedText(true))
                : null}
            </div>
          ) : null}

          {/* TAB 2: อัปโหลดเสียง */}
          {activeTab === 'upload' ? (
            <div role="tabpanel" className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    อัปโหลดไฟล์เสียงบันทึกการประชุม (.mp3, .m4a, .wav, .webm)
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {pdpaConsented
                      ? 'เลือกไฟล์เสียงจากเครื่องเพื่อส่งถอดความ (เฉพาะโหมดที่มีเซิร์ฟเวอร์ถอดเสียงจริง)'
                      : 'กรุณาติ๊กยืนยันความยินยอม PDPA ด้านบนก่อนเลือกไฟล์เสียง'}
                  </p>
                </div>
                <HelpTip
                  title="อัปโหลดไฟล์เสียง"
                  what="ส่งไฟล์เสียงไปยังเซิร์ฟเวอร์ Whisper เพื่อถอดเป็นข้อความภาษาไทยและสรุป MoM"
                  when="ต้องติ๊กยินยอม PDPA ก่อนเสมอ และใช้ได้เฉพาะเมื่อเชื่อมต่อเซิร์ฟเวอร์ถอดเสียง"
                  result="หากอยู่ในโหมดที่ไม่มีเซิร์ฟเวอร์ถอดเสียง ระบบจะแจ้งเตือนตรงไปตรงมาและไม่สร้าง MoM ปลอมเด็ดขาด"
                />
              </div>

              <input
                ref={fileInputRef}
                id="record-audio-file-input"
                type="file"
                accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg"
                disabled={processing || isRecording}
                onChange={(e) => void handleFileSelected(e)}
                className="sr-only"
              />

              <button
                type="button"
                aria-disabled={!pdpaConsented}
                disabled={processing || isRecording}
                onClick={() => {
                  if (!pdpaConsented) {
                    setPdpaGuardMsg(
                      'กรุณาติ๊กยืนยันข้อ 1 (ยินยอมบันทึกเสียง) และข้อ 2 (ยินยอมให้ AI ประมวลผล) ในด่าน PDPA ด้านบนก่อนอัปโหลดไฟล์เสียง'
                    );
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  pdpaConsented
                    ? 'border-slate-300 bg-slate-50/60 text-slate-700 hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-700'
                    : 'border-amber-300 bg-amber-50/40 text-amber-900 hover:bg-amber-50'
                }`}
              >
                {processing ? (
                  <>
                    <Loader2
                      className="h-5 w-5 animate-spin text-blue-600"
                      strokeWidth={1.75}
                    />
                    <span>กำลังส่งไฟล์เสียงไปถอดความจริงบนเซิร์ฟเวอร์...</span>
                  </>
                ) : (
                  <>
                    <FileAudio
                      className={`h-5 w-5 ${pdpaConsented ? 'text-slate-400' : 'text-amber-600'}`}
                      strokeWidth={1.75}
                    />
                    <span>
                      {pdpaConsented
                        ? 'เลือกไฟล์เสียง (.mp3, .m4a, .wav, .webm) จากอุปกรณ์'
                        : 'กรุณาติ๊กยืนยัน PDPA ข้อ 1–2 ด้านบนก่อนอัปโหลดไฟล์เสียง'}
                    </span>
                  </>
                )}
              </button>

              {!pdpaConsented ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    strokeWidth={1.75}
                  />
                  <span>
                    ต้องยืนยันความยินยอม PDPA ข้อ 1 และข้อ 2 ด้านบนก่อนจึงจะเลือกไฟล์เสียงเพื่อถอดความได้
                  </span>
                </div>
              ) : null}

              {/* Honest Guard Amber Callout when !canTranscribeUploadedAudio(mode) */}
              {blockedUploadFilename ? (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                      strokeWidth={1.75}
                    />
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <p className="break-words font-semibold text-amber-950">
                        ไฟล์ที่เลือก: {blockedUploadFilename}
                      </p>
                      <p>
                        โหมดนี้ไม่มีเซิร์ฟเวอร์ถอดเสียง ระบบจะไม่สร้างบันทึกการประชุมจากไฟล์เสียง กรุณาวางข้อความแชทหรือพิมพ์สรุปแทน
                      </p>
                      <div>
                        <button
                          type="button"
                          onClick={() => switchTab('text')}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-800 px-3 text-xs font-semibold text-white transition-colors hover:bg-amber-900"
                        >
                          ไปแท็บวางข้อความ
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* TAB 3: ไมค์สด */}
          {activeTab === 'mic' ? (
            <div role="tabpanel" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    บันทึกเสียงพูดผ่านไมโครโฟนสด (ภาษาไทย)
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {pdpaConsented
                      ? 'กดเริ่มไมค์สดเพื่อพูดสรุปประเด็นหลังจบการประชุม แล้วกดหยุดเพื่อสร้าง MoM'
                      : 'กรุณาติ๊กยืนยันความยินยอม PDPA ด้านบนก่อนเริ่มใช้ไมค์สด'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
                    {formatDuration(elapsedSec)}
                  </span>
                  <HelpTip
                    title="บันทึกไมค์สด"
                    what="รับเสียงจากไมโครโฟนจริงผ่าน Web Speech API หรือ Server Whisper เพื่อสรุป MoM"
                    when="ต้องติ๊กยินยอม PDPA ก่อนกดเริ่ม และเบราว์เซอร์ต้องอนุญาตสิทธิ์ไมโครโฟน"
                    result="หากไมค์ถูกปฏิเสธหรือจับเสียงพูดไม่ได้ ระบบจะแจ้งข้อผิดพลาดตามจริงและไม่สร้างข้อความปลอม"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!isRecording ? (
                  <button
                    type="button"
                    aria-disabled={!pdpaConsented}
                    disabled={processing}
                    onClick={() => void handleStartRecording()}
                    className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      pdpaConsented
                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                        : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    <Mic className="h-4 w-4" strokeWidth={1.75} />
                    {pdpaConsented
                      ? 'เริ่มบันทึกไมค์สด'
                      : 'ติ๊กยินยอม PDPA ข้อ 1–2 ก่อนเริ่มไมค์สด'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
                  >
                    <Square
                      className="h-3.5 w-3.5 fill-current"
                      strokeWidth={1.75}
                    />
                    หยุดบันทึกและสรุป MoM
                  </button>
                )}
              </div>

              {!pdpaConsented ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    strokeWidth={1.75}
                  />
                  <span>
                    ต้องยืนยันความยินยอม PDPA ข้อ 1 และข้อ 2 ด้านบนก่อนจึงจะเปิดไมโครโฟนเพื่อบันทึกเสียงลูกค้าได้
                  </span>
                </div>
              ) : null}

              {liveTranscript ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                  <p className="mb-1 font-semibold text-slate-900">
                    ข้อความที่จับได้แบบเรียลไทม์:
                  </p>
                  <p className="break-words">{liveTranscript}</p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {/* Honest Error Callout with Shortcut to Text Tab */}
      {errorMsg ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              strokeWidth={1.75}
            />
            <span className="min-w-0 break-words font-medium leading-relaxed">
              {errorMsg}
            </span>
          </div>
          {activeTab !== 'text' ? (
            <button
              type="button"
              onClick={() => switchTab('text')}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 sm:self-auto"
            >
              ไปแท็บวางข้อความ
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          ) : null}
        </div>
      ) : null}

      {/* 3. Generated MoM Output OR Clean Empty State */}
      {result && aiConsentWarning === 'reanalyze'
        ? renderAiConsentWarning(() => void handleReanalyzeEditableTranscript(true))
        : null}

      {result ? (
        <MomResultPanel
          result={result}
          meetingType={meetingType}
          meetingCfg={activeMeetingCfg}
          company={company}
          onCompanyChange={setCompany}
          contactName={contactName}
          onContactNameChange={setContactName}
          estimatedValue={estimatedValue}
          onEstimatedValueChange={setEstimatedValue}
          temp={temp}
          onTempChange={setTemp}
          editableTranscript={editableTranscript}
          onEditableTranscriptChange={setEditableTranscript}
          showTranscript={showTranscript}
          onToggleTranscript={() => setShowTranscript((v) => !v)}
          onReanalyze={() => void handleReanalyzeEditableTranscript()}
          processing={processing}
          objections={structuredObjections}
          onObjectionCategoryChange={handleObjectionCategoryChange}
          stuckQuestions={stuckQuestions}
          onToggleStuckAnswered={handleToggleStuckAnswered}
          onAddStuckQuestion={handleAddStuckQuestion}
          onRemoveStuckQuestion={handleRemoveStuckQuestion}
          skills={meetingSkills}
          callScorecard={liveCallScorecard}
          savedHubResult={savedHubResult}
          onSaveToDataHub={handleSaveToDataHub}
          onRematchRolePlay={handleRematchRolePlay}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-blue-600">
            <FileText className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            พร้อมสร้างบันทึกการประชุม ({activeMeetingCfg.label})
          </p>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-500">
            วางข้อความแชท LINE ในแท็บแรกเพื่อสรุป MoM ได้ทันที หรือกดปุ่ม ดูตัวอย่างการทำงาน ด้านบนเพื่อพรีวิวรูปแบบรายงาน
          </p>
        </div>
      )}

      {/* A4: 1 Record = 1 Row compact table + right slide-over */}
      <RecordsTable />

      {/* 4. Collapsible A4 Data Hub Records List */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <button
          type="button"
          aria-expanded={showHubRecords}
          onClick={() => setShowHubRecords((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50/70"
        >
          <div className="flex flex-wrap items-center gap-2">
            <AgentBadge agent="A4" />
            <span className="text-sm font-semibold text-slate-900">
              ประวัติบันทึกประชุมใน Data Hub ({formatNumber(meetingRecords.length)} รายการ)
            </span>
            <span className="text-xs text-slate-500">
              ข้อมูลจริงที่เชื่อมต่อไปยัง A5–A10
            </span>
          </div>
          {showHubRecords ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} />
          )}
        </button>

        {/* Rep filter for the archive list */}
        <div
          role="group"
          aria-label="กรองบันทึกตามพนักงานขาย"
          className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-5 py-3"
        >
          {[{ id: 'all', label: 'ทั้งทีม', count: meetingRecords.length }, ...repOptions].map(
            (opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={repFilter === opt.id}
                onClick={() => {
                  setRepFilter(opt.id);
                  setShowHubRecords(true);
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  repFilter === opt.id
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]'
                }`}
              >
                {opt.label} <span className="tabular-nums">{opt.count}</span>
              </button>
            )
          )}
          <HelpTip
            title="กรองตามพนักงานขาย"
            what="แสดงเฉพาะบันทึกประชุมของพนักงานขายที่เลือกในรายการประวัติด้านล่าง"
            when="ใช้ตอนหัวหน้าทีมรีวิวการประชุมรายคนก่อนคุย 1-on-1"
            result="เห็นบันทึกล่าสุดของคนนั้นสูงสุด 12 รายการ"
          />
        </div>

        {showHubRecords ? (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {filteredRecords.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">
                ยังไม่มีบันทึกประชุมใน Data Hub
              </p>
            ) : (
              filteredRecords.slice(0, 12).map((rec) => {
                const deal = dealMap.get(rec.dealId);
                const rep = repMap.get(rec.repId);
                const avgSkill = Math.round(
                  (rec.skills.discovery +
                    rec.skills.objection +
                    rec.skills.closing +
                    rec.skills.rapport) /
                    4
                );
                return (
                  <div
                    key={rec.id}
                    className="flex flex-col gap-2 px-5 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            rec.stage === 'proposal'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {rec.stage === 'proposal'
                            ? 'Proposal Meeting'
                            : 'First Meeting'}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {deal?.company || `ดีล ${rec.dealId}`}
                        </span>
                        <span className="text-slate-500">
                          · {rep ? `${rep.name} (${rep.role})` : rec.repId}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-slate-600">
                        {rec.mom.summary}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatThaiDate(rec.recordedAt, { includeTime: true })} ·{' '}
                        ข้อโต้แย้ง {rec.objections.length} ข้อ · คำถามติด{' '}
                        {rec.stuckQuestions.length} ข้อ · คะแนนเฉลี่ย {avgSkill}/100
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {deal ? (
                        <Link
                          href={`/crm?dealId=${encodeURIComponent(deal.id)}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          ดูดีล / A5
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}
