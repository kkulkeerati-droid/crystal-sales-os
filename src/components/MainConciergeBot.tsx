'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  Compass,
  FileText,
  Loader2,
  MessageSquare,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { localTodayIsoDate } from '@/lib/formatters';
import { safeGet, safeSet } from '@/lib/storage';
import { useSalesOS } from '@/lib/store';
import {
  applyTemplateCommand,
  sectionLabel,
  setSectionEnabled,
} from '@/lib/v3/a7Template';
import {
  BOT_SUGGESTIONS,
  answerQuestion,
} from '@/lib/v3/botKnowledge';
import {
  buildFollowUpAlerts,
  countUrgentAlerts,
  type AlertBucket,
} from '@/lib/v3/followUp';

type BotTab = 'tour' | 'chat' | 'alerts' | 'template';
type QuickstartStepId = 'kb' | 'mom' | 'brief' | 'coach';

const TOUR_SEEN_KEY = 'cso.v3.tourSeen';
const QUICKSTART_STEPS_KEY = 'cso.v5.quickstartSteps';
const IS_STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';

interface ChatMsg {
  id: number;
  from: 'user' | 'bot';
  text: string;
}

interface LineNotifyFeedback {
  tone: 'success' | 'info' | 'error';
  text: string;
  preview?: string | null;
}

interface QuickstartStepDef {
  id: QuickstartStepId;
  num: number;
  badge: string;
  title: { th: string; en: string };
  desc: { th: string; en: string };
  ctaLabel: { th: string; en: string };
  secondaryLabel?: { th: string; en: string };
  icon: React.ReactNode;
}

const BUCKET_STYLE: Record<AlertBucket, string> = {
  overdue: 'border-rose-200 bg-rose-50 text-rose-700',
  today: 'border-amber-200 bg-amber-50 text-amber-800',
  week: 'border-slate-200 bg-slate-50 text-slate-600',
};

function TeammateAvatarSvg({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="csoAvatarBg" x1="8" y1="6" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#09090B" />
        </linearGradient>
        <linearGradient id="csoSuit" x1="16" y1="42" x2="48" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#18181B" />
          <stop offset="100%" stopColor="#09090B" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="32" fill="url(#csoAvatarBg)" />
      <circle cx="32" cy="32" r="30.5" stroke="#60A5FA" strokeOpacity="0.38" strokeWidth="1.5" />
      {/* Shoulders & Modern Blazer */}
      <path
        d="M12 62C12 50.4 20.8 43 32 43C43.2 43 52 50.4 52 62H12Z"
        fill="url(#csoSuit)"
      />
      {/* Crisp White Collar & Crystal Blue Tie/Pin */}
      <path d="M25.5 44L32 53L38.5 44L35.5 42.5H28.5L25.5 44Z" fill="#F8FAFC" />
      <path d="M30.5 48.5L32 58L33.5 48.5L32 46.5L30.5 48.5Z" fill="#2563EB" />
      {/* Neck */}
      <rect x="27.5" y="36" width="9" height="9" rx="4" fill="#EBB895" />
      {/* Ears */}
      <circle cx="19.5" cy="28" r="3.2" fill="#EBB895" />
      <circle cx="44.5" cy="28" r="3.2" fill="#EBB895" />
      {/* Face */}
      <rect x="20" y="15" width="24" height="25" rx="12" fill="#F4C7A6" />
      {/* Modern Thai Hair */}
      <path
        d="M19 26C19 16.5 24.8 11.5 32.2 11.5C39.6 11.5 45 16.6 45 25.6C45 25.6 43.2 21 38.5 20.5C34.2 20 31.2 17.8 29.5 16C26.5 19.6 22 21.4 19 26Z"
        fill="#111827"
      />
      {/* Eyebrows */}
      <path d="M24.2 24.4C25.4 23.6 27 23.6 28.2 24.2" stroke="#1F2937" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M35.8 24.2C37 23.6 38.6 23.6 39.8 24.2" stroke="#1F2937" strokeWidth="1.6" strokeLinecap="round" />
      {/* Friendly Eyes */}
      <circle cx="26.4" cy="27.4" r="1.7" fill="#09090B" />
      <circle cx="37.6" cy="27.4" r="1.7" fill="#09090B" />
      <circle cx="26.9" cy="26.8" r="0.55" fill="#FFFFFF" />
      <circle cx="38.1" cy="26.8" r="0.55" fill="#FFFFFF" />
      {/* Subtle Warm Smile */}
      <path
        d="M27.8 33.4C29.4 35.2 34.6 35.2 36.2 33.4"
        stroke="#9A5337"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Sleek Crystal Blue AI Headset Mic */}
      <path
        d="M19.2 28.5V31.5C19.2 34.5 22.8 36.2 26.8 36.4"
        stroke="#3B82F6"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="19.2" cy="28" r="2.2" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="0.9" />
      <circle cx="27.2" cy="36.4" r="1.3" fill="#60A5FA" />
    </svg>
  );
}

function loadSavedQuickstart(): Record<QuickstartStepId, boolean> {
  const empty: Record<QuickstartStepId, boolean> = {
    kb: false,
    mom: false,
    brief: false,
    coach: false,
  };
  const raw = safeGet('local', QUICKSTART_STEPS_KEY);
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<QuickstartStepId, boolean>>;
    return {
      kb: Boolean(parsed.kb),
      mom: Boolean(parsed.mom),
      brief: Boolean(parsed.brief),
      coach: Boolean(parsed.coach),
    };
  } catch {
    return empty;
  }
}

export function MainConciergeBot() {
  const router = useRouter();
  const {
    hydrated,
    openDrawer,
    setOpenDrawer,
    onboarding,
    completenessPct,
    deals,
    locale,
    t,
    tenantIndustry,
    a7Templates,
    setA7Templates,
  } = useSalesOS();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BotTab>('tour');
  const [doneSteps, setDoneSteps] = useState<Record<QuickstartStepId, boolean>>(loadSavedQuickstart);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState('');
  const [cmd, setCmd] = useState('');
  const [cmdFeedback, setCmdFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [newSection, setNewSection] = useState('');
  const [tourSeen, setTourSeen] = useState(true);
  const [lineSending, setLineSending] = useState(false);
  const [lineFeedback, setLineFeedback] = useState<LineNotifyFeedback | null>(null);

  const msgId = useRef(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const prevBadgeRef = useRef(0);

  const alerts = useMemo(
    () => buildFollowUpAlerts(deals, localTodayIsoDate(0)),
    [deals]
  );
  const badgeCount = countUrgentAlerts(alerts);

  // Re-show proactive speech bubble only if new urgent follow-ups arrive
  useEffect(() => {
    if (badgeCount > prevBadgeRef.current) {
      setBubbleDismissed(false);
    }
    prevBadgeRef.current = badgeCount;
  }, [badgeCount]);

  // Auto-open the quickstart once for first-time visitors (after onboarding is settled)
  useEffect(() => {
    if (!hydrated) return;
    const seen = safeGet('local', TOUR_SEEN_KEY) === '1';
    setTourSeen(seen);
    if (!seen && onboarding !== null && openDrawer === 'none') {
      setTab('tour');
      setOpen(true);
    }
  }, [hydrated, onboarding, openDrawer]);

  // Greeting once per locale change
  useEffect(() => {
    msgId.current += 1;
    const greeting =
      locale === 'th'
        ? 'สวัสดีครับ ผมคือ AI Teammate ประจำทีมขาย ถามได้ทั้ง A1–A10, ทดลองฟรี 30 วัน, ราคาแพ็กเกจ ฿6,000–9,900/ด. และค่า AI Token แบบ Pay-per-use'
        : 'Hi! I am your AI Teammate. Ask me about A1-A10, the 30-day Free Trial, ฿6,000-9,900/mo plans, or Pay-per-use Gemini AI Tokens.';
    setMessages([{ id: msgId.current, from: 'bot', text: greeting }]);
  }, [locale]);

  const markTourSeen = () => {
    safeSet('local', TOUR_SEEN_KEY, '1');
    setTourSeen(true);
  };

  const closeBot = () => {
    markTourSeen();
    setOpen(false);
  };

  const closeBotRef = useRef(closeBot);
  closeBotRef.current = closeBot;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBotRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, tab]);

  const persistStep = (id: QuickstartStepId, value: boolean) => {
    setDoneSteps((prev) => {
      const next = { ...prev, [id]: value };
      safeSet('local', QUICKSTART_STEPS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const quickstartSteps: QuickstartStepDef[] = useMemo(
    () => [
      {
        id: 'kb',
        num: 1,
        badge: 'KB · 5 นาที',
        title: {
          th: 'ตั้งค่าธุรกิจ / KB (5 นาที)',
          en: 'Set Up Business & KB (5 min)',
        },
        desc: {
          th: `กรอกข้อมูลสินค้า จุดขาย และราคา เพื่อให้ AI เข้าใจธุรกิจคุณ (ความครบถ้วนตอนนี้ ${completenessPct}%)`,
          en: `Add products, pricing, and positioning so AI understands your business (${completenessPct}% complete).`,
        },
        ctaLabel: { th: 'ตั้งค่า KB', en: 'Open KB Setup' },
        icon: <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />,
      },
      {
        id: 'mom',
        num: 2,
        badge: 'A4',
        title: {
          th: 'อัดเสียง / วาง MoM ใน A4',
          en: 'Record Audio or Paste MoM in A4',
        },
        desc: {
          th: 'บันทึกประชุม First หรือ Proposal เพื่อสกัด Pain Points, ข้อโต้แย้ง และ Next Steps อัตโนมัติ',
          en: 'Capture First or Proposal meetings to extract pain points, objections, and next steps.',
        },
        ctaLabel: { th: 'ไปหน้า A4', en: 'Open A4 Recorder' },
        icon: <Mic className="h-3.5 w-3.5" strokeWidth={1.75} />,
      },
      {
        id: 'brief',
        num: 3,
        badge: 'A7 + A6',
        title: {
          th: 'รับ One-Page Brief A7 & เตือน A6',
          en: 'Get A7 One-Page Brief & A6 Alerts',
        },
        desc: {
          th: 'อ่านสรุปข้อมูลลูกค้า 1 หน้าก่อนเข้าห้องประชุม พร้อมเช็กแจ้งเตือนดีลที่ต้องตามวันนี้',
          en: 'Review the 1-page account brief before meetings and track urgent follow-ups.',
        },
        ctaLabel: { th: 'เปิด Brief A7', en: 'Open A7 Brief' },
        secondaryLabel: { th: 'ดูเตือน A6', en: 'View A6 Alerts' },
        icon: <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />,
      },
      {
        id: 'coach',
        num: 4,
        badge: 'A8 + A10',
        title: {
          th: 'โค้ชทีม A8 & ซ้อม Role-Play A10',
          en: 'Coach Team (A8) & Role-Play (A10)',
        },
        desc: {
          th: 'สอนสไตล์ Sales Manager ใน Shadow Coach (A8) และให้ทีมซ้อมปิดการขายกับ AI (A10)',
          en: 'Save your Sales Manager playbook in A8 Shadow Coach and drill objections in A10.',
        },
        ctaLabel: { th: 'โค้ชทีม A8', en: 'Open A8 Coach' },
        secondaryLabel: { th: 'ซ้อม A10', en: 'Try A10' },
        icon: <Users className="h-3.5 w-3.5" strokeWidth={1.75} />,
      },
    ],
    [completenessPct]
  );

  const completedCount = useMemo(
    () => quickstartSteps.filter((s) => doneSteps[s.id]).length,
    [quickstartSteps, doneSteps]
  );
  const progressPct = Math.round((completedCount / quickstartSteps.length) * 100);

  const runQuickstartAction = (id: QuickstartStepId, target: 'primary' | 'secondary' = 'primary') => {
    persistStep(id, true);
    if (id === 'kb') {
      setOpen(false);
      setOpenDrawer('persona');
      return;
    }
    if (id === 'mom') {
      setOpen(false);
      router.push('/record');
      return;
    }
    if (id === 'brief') {
      if (target === 'secondary') {
        setTab('alerts');
        return;
      }
      setOpen(false);
      router.push('/insights?tab=brief');
      return;
    }
    if (id === 'coach') {
      setOpen(false);
      router.push(target === 'secondary' ? '/roleplay' : '/team?tab=coaching');
    }
  };

  const handleSkip = () => {
    markTourSeen();
    setOpen(false);
  };

  const ask = (text: string) => {
    const q = text.trim();
    if (!q) return;
    const reply = answerQuestion(q, locale) || t('bot.chat.fallback');
    setMessages((prev) => {
      msgId.current += 2;
      return [
        ...prev,
        { id: msgId.current - 1, from: 'user', text: q },
        { id: msgId.current, from: 'bot', text: reply },
      ];
    });
    setDraft('');
  };

  const runCommand = (text: string) => {
    const res = applyTemplateCommand(a7Templates, tenantIndustry, text, locale);
    if (res.ok) setA7Templates(res.templates);
    setCmdFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setCmd('');
  };

  const addSection = () => {
    const name = newSection.trim();
    if (!name) return;
    runCommand(`add ${name}`);
    setNewSection('');
  };

  const jumpToDeal = (dealId: string) => {
    setOpen(false);
    router.push(`/crm?dealId=${encodeURIComponent(dealId)}`);
  };

  const sendLineNotify = async () => {
    if (lineSending || IS_STATIC_EXPORT) return;
    setLineSending(true);
    setLineFeedback(null);
    try {
      const res = await fetch('/api/a6/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deals,
          today: localTodayIsoDate(0),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        sent?: boolean;
        dryRun?: boolean;
        overdueCount?: number;
        summary?: string;
        message?: string | null;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        const errMsg =
          data?.message ||
          data?.error ||
          (res.status === 401
            ? 'กรุณาเข้าสู่ระบบ Workspace ก่อนส่งแจ้งเตือน LINE'
            : 'ไม่สามารถส่งแจ้งเตือน LINE ได้ในขณะนี้');
        setLineFeedback({ tone: 'error', text: errMsg });
        return;
      }

      if (data.sent) {
        setLineFeedback({
          tone: 'success',
          text: data.summary || `ส่งแจ้งเตือนดีลเกินกำหนด ${data.overdueCount ?? 0} รายการเข้า LINE แล้ว`,
          preview: data.message,
        });
      } else {
        setLineFeedback({
          tone: 'info',
          text: data.summary || 'ไม่มีดีลเกินกำหนดติดตามในวันนี้',
          preview: data.message,
        });
      }
    } catch {
      setLineFeedback({
        tone: 'error',
        text: 'ไม่สามารถเชื่อมต่อระบบแจ้งเตือน LINE ได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setLineSending(false);
    }
  };

  const tabs: Array<{ id: BotTab; label: string; icon: React.ReactNode; count?: number }> = [
    {
      id: 'tour',
      label: locale === 'th' ? 'เริ่มต้น' : 'Quickstart',
      icon: <Compass className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    {
      id: 'chat',
      label: t('bot.tab.chat'),
      icon: <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
    {
      id: 'alerts',
      label: t('bot.tab.alerts'),
      icon: <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />,
      count: badgeCount,
    },
    {
      id: 'template',
      label: t('bot.tab.template'),
      icon: <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />,
    },
  ];

  const sections = a7Templates[tenantIndustry];

  return (
    <div data-print-hide="true" className="print:hidden">
      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="AI Teammate"
          className="cso-slide-up fixed right-3 bottom-36 z-[45] flex h-[min(580px,calc(100vh-11rem))] w-[calc(100vw-1.5rem)] max-w-[404px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_14px_42px_rgba(9,9,11,0.2)] md:right-6 md:bottom-24 md:h-[min(580px,calc(100vh-7rem))]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-[#09090B] to-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <TeammateAvatarSvg size={36} />
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#09090B] bg-emerald-400"
                />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-semibold tracking-tight text-white">AI Teammate</p>
                  <span className="rounded-full bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-200">
                    Online
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  {locale === 'th' ? 'ผู้ช่วยทีมขายเชิงรุก (A1–A10)' : 'Proactive Sales Teammate (A1-A10)'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <HelpTip
                title="AI Teammate"
                what="ผู้ช่วยทีมขายอัจฉริยะ: แนะนำ Quickstart 4 ขั้นตอน ตอบคำถามระบบ A1–A10 เตือนดีลค้าง (A6) พร้อมส่ง LINE และปรับหัวข้อ Brief A7"
                when="ใช้ตอนเริ่มทดลองใช้งาน 30 วัน ตรวจสอบดีลต้องตามประจำวัน หรือส่งแจ้งเตือน LINE ให้ทีม"
                result="ช่วยทีมขายเริ่มงานได้ภายใน 5 นาทีและไม่หลุดนัดลูกค้าสำคัญ"
                className="border-slate-700 bg-slate-800/80 text-slate-300 hover:border-blue-400 hover:bg-blue-900/60 hover:text-white"
              />
              <button
                type="button"
                onClick={closeBot}
                aria-label={t('bot.close')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Tab Switcher */}
          <div role="tablist" className="grid grid-cols-4 gap-1 border-b border-slate-100 bg-slate-50/80 p-1.5">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-1 text-[11.5px] font-semibold transition-colors ${
                  tab === item.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
                {item.count ? (
                  <span className="rounded-full bg-rose-500 px-1.5 text-[10px] leading-4 font-semibold text-white tabular-nums">
                    {item.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'tour' ? (
              <div className="space-y-3.5 p-4">
                {/* Netflix-Style Self-Serve Quickstart Progress */}
                <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/80 via-white to-slate-50 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          <Sparkles className="h-2.5 w-2.5" strokeWidth={2} />
                          Self-Serve 5 นาที
                        </span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Free Trial 30 วัน
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                        {locale === 'th' ? 'เริ่มต้นใช้งานใน 4 ขั้นตอน' : '4-Step Quickstart'}
                      </h3>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-blue-700 tabular-nums">
                        {completedCount}/4
                      </span>
                      <p className="text-[10.5px] text-slate-500 tabular-nums">{progressPct}%</p>
                    </div>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
                      style={{ width: `${Math.max(8, progressPct)}%` }}
                    />
                  </div>
                </div>

                {/* 4 Steps Checklist */}
                <ol className="space-y-2">
                  {quickstartSteps.map((qs) => {
                    const isDone = doneSteps[qs.id];
                    return (
                      <li
                        key={qs.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          isDone
                            ? 'border-emerald-200/80 bg-emerald-50/30'
                            : 'border-slate-200 bg-white hover:border-blue-200'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => persistStep(qs.id, !isDone)}
                            aria-label={
                              isDone
                                ? `ยกเลิกสถานะเสร็จสิ้นขั้นที่ ${qs.num}`
                                : `ทำเครื่องหมายเสร็จสิ้นขั้นที่ ${qs.num}`
                            }
                            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition-colors tabular-nums ${
                              isDone
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white text-slate-600 hover:border-blue-500 hover:text-blue-600'
                            }`}
                          >
                            {isDone ? <Check className="h-3 w-3" strokeWidth={2.5} /> : qs.num}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-xs font-semibold ${
                                  isDone ? 'text-slate-700' : 'text-slate-900'
                                }`}
                              >
                                {qs.title[locale]}
                              </p>
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                                {qs.icon}
                                {qs.badge}
                              </span>
                            </div>
                            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                              {qs.desc[locale]}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => runQuickstartAction(qs.id, 'primary')}
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#1D4ED8] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-800"
                              >
                                {qs.ctaLabel[locale]}
                                <ArrowRight className="h-3 w-3" strokeWidth={2} />
                              </button>
                              {qs.secondaryLabel ? (
                                <button
                                  type="button"
                                  onClick={() => runQuickstartAction(qs.id, 'secondary')}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700"
                                >
                                  {qs.secondaryLabel[locale]}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {tourSeen && completedCount === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    {locale === 'th'
                      ? 'กดที่ปุ่มของแต่ละขั้นเพื่อเริ่มต้น หรือติ๊กเลขขั้นเพื่อเช็กความคืบหน้า'
                      : 'Click any step action to begin, or toggle step numbers to track progress.'}
                  </p>
                ) : null}

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="h-8 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                  >
                    {completedCount === 4 ? t('bot.tour.finish') : t('bot.tour.skip')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('chat')}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700"
                  >
                    <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {locale === 'th' ? 'ถามเรื่อง A1–A10 & ราคา' : 'Ask A1-A10 & Pricing'}
                  </button>
                </div>
              </div>
            ) : null}

            {tab === 'chat' ? (
              <div className="flex h-full flex-col">
                <div ref={logRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
                  {messages.map((m) => (
                    <div key={m.id} className={m.from === 'user' ? 'flex justify-end' : 'flex items-end gap-2'}>
                      {m.from === 'bot' ? <TeammateAvatarSvg size={22} /> : null}
                      <div
                        className={`max-w-[84%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          m.from === 'user'
                            ? 'bg-[#1D4ED8] text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))}
                  <div className="pt-1">
                    <p className="mb-1.5 text-[11px] font-medium text-slate-400">{t('bot.chat.suggest')}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {BOT_SUGGESTIONS.map((sg) => (
                        <button
                          key={sg.en}
                          type="button"
                          onClick={() => ask(sg[locale])}
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
                        >
                          {sg[locale]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <form
                  className="flex items-center gap-2 border-t border-slate-100 p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask(draft);
                  }}
                >
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      locale === 'th'
                        ? 'ถามได้ เช่น A8 ทำอะไร, Free Trial, ค่า Token'
                        : 'Ask e.g. What does A8 do? Free Trial, AI Tokens'
                    }
                    aria-label={t('bot.chat.placeholder')}
                    className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label={t('bot.chat.send')}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4ED8] text-white transition-colors hover:bg-blue-800"
                  >
                    <Send className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </form>
              </div>
            ) : null}

            {tab === 'alerts' ? (
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-semibold text-slate-900">{t('bot.alerts.title')}</h3>
                    <HelpTip
                      title="แจ้งเตือนติดตามดีล (A6)"
                      what="รวมรายชื่อดีลที่เลยกำหนด ครบกำหนดวันนี้ และภายในสัปดาห์นี้ พร้อมส่งสรุปเข้ากลุ่ม LINE ใน 1 คลิก"
                      when="ใช้ตรวจเช็กงานติดตามลูกค้าประจำวันหรือกดส่งเตือนทีมขายทาง LINE"
                      result="ระบบยิง POST /api/a6/notify เพื่อผลักแจ้งเตือนดีลเกินกำหนดไปยัง LINE OA ของทีม"
                    />
                  </div>
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
                    {badgeCount}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{t('bot.alerts.source')}</p>

                {!IS_STATIC_EXPORT ? (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <button
                      type="button"
                      onClick={sendLineNotify}
                      disabled={lineSending}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#09090B] px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {lineSending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                      ) : (
                        <Send className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} />
                      )}
                      {lineSending ? 'กำลังส่งแจ้งเตือน LINE...' : 'ส่งแจ้งเตือน LINE (A6)'}
                    </button>
                    {lineFeedback ? (
                      <div
                        role="status"
                        className={`rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${
                          lineFeedback.tone === 'success'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : lineFeedback.tone === 'error'
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        <p className="font-medium">{lineFeedback.text}</p>
                        {lineFeedback.preview ? (
                          <p className="mt-1 line-clamp-3 whitespace-pre-line text-[10.5px] opacity-85">
                            {lineFeedback.preview}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {alerts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    {t('bot.alerts.empty')}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {alerts.map((a) => (
                      <li key={a.dealId} className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">{a.company}</p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">{a.owner}</p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${BUCKET_STYLE[a.bucket]}`}
                          >
                            {a.bucket === 'overdue'
                              ? t('bot.alerts.late', { n: a.daysLate })
                              : a.bucket === 'today'
                                ? t('bot.alerts.today')
                                : t('bot.alerts.dueIn', { n: Math.abs(a.daysLate) })}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {a.isProposalStage ? `${t('bot.alerts.proposal')} · ` : ''}
                            {a.dueDate}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToDeal(a.dealId)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                          >
                            {t('bot.alerts.jump')}
                            <ArrowRight className="h-3 w-3" strokeWidth={2} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}

            {tab === 'template' ? (
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">{t('bot.template.title')}</h3>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                    {tenantIndustry}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-500">{t('bot.template.hint')}</p>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    runCommand(cmd);
                  }}
                >
                  <input
                    value={cmd}
                    onChange={(e) => setCmd(e.target.value)}
                    placeholder={t('bot.template.placeholder')}
                    aria-label={t('bot.template.placeholder')}
                    className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-[#1D4ED8] px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
                  >
                    {t('bot.template.run')}
                  </button>
                </form>
                {cmdFeedback ? (
                  <p
                    role="status"
                    className={`text-xs font-medium ${cmdFeedback.ok ? 'text-emerald-700' : 'text-rose-600'}`}
                  >
                    {cmdFeedback.text}
                    {cmdFeedback.ok ? ` · ${t('bot.template.saved')}` : ''}
                  </p>
                ) : null}
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                    {t('bot.template.sections')}
                  </p>
                  <ul className="space-y-1">
                    {sections.map((sec) => (
                      <li key={sec.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={sec.enabled}
                            onChange={(e) =>
                              setA7Templates(
                                setSectionEnabled(a7Templates, tenantIndustry, sec.id, e.target.checked)
                              )
                            }
                            className="h-3.5 w-3.5 accent-blue-600"
                          />
                          <span className={sec.enabled ? '' : 'text-slate-400 line-through'}>
                            {sectionLabel(sec, locale)}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={newSection}
                    onChange={(e) => setNewSection(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSection();
                      }
                    }}
                    placeholder={t('bot.template.newName')}
                    aria-label={t('bot.template.newName')}
                    className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addSection}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    {t('bot.template.add')}
                  </button>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => runCommand('reset')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                    {t('bot.template.reset')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      router.push('/insights?tab=brief');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                  >
                    {t('bot.template.openA7')}
                    <ArrowRight className="h-3 w-3" strokeWidth={2} />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Digital Teammate Launcher + Proactive Speech Bubble */}
      <div className="pointer-events-none fixed right-3 bottom-20 z-[45] flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-2.5 md:right-6 md:bottom-6">
        {!open && badgeCount > 0 && !bubbleDismissed ? (
          <div
            role="status"
            className="pointer-events-auto flex max-w-[260px] items-center gap-1.5 rounded-2xl border border-blue-200 bg-white py-1.5 pr-1.5 pl-3 text-xs text-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.14)]"
          >
            <button
              type="button"
              onClick={() => {
                setTab('alerts');
                setOpen(true);
              }}
              className="flex min-w-0 items-center gap-1.5 text-left transition-colors hover:text-[#1D4ED8]"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />
              <span className="font-medium leading-snug tabular-nums">
                {locale === 'th'
                  ? `มี ${badgeCount} ดีลต้องติดตามวันนี้ — คลิกให้ช่วยเตือน`
                  : `${badgeCount} deals need follow-up today — click to review`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setBubbleDismissed(true)}
              aria-label={locale === 'th' ? 'ซ่อนข้อความเตือน' : 'Dismiss reminder'}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3 w-3" strokeWidth={2} />
            </button>
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? t('bot.close') : 'AI Teammate'}
          aria-expanded={open}
          className="pointer-events-auto group relative inline-flex items-center gap-2.5 rounded-full border border-slate-800/90 bg-[#09090B] py-1.5 pr-3.5 pl-1.5 text-white shadow-[0_10px_28px_rgba(9,9,11,0.34)] transition-all hover:border-blue-500/70 hover:bg-slate-900"
        >
          <span className="relative flex h-9 w-9 items-center justify-center rounded-full ring-2 ring-[#1D4ED8]/70">
            {open ? (
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1D4ED8] text-white">
                <X className="h-4 w-4" strokeWidth={2} />
              </span>
            ) : (
              <TeammateAvatarSvg size={36} />
            )}
            <span
              aria-hidden="true"
              className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#09090B] bg-emerald-400"
            />
          </span>
          <span className="flex flex-col items-start leading-tight">
            <span className="text-xs font-semibold tracking-tight text-white">AI Teammate</span>
            <span className="text-[10px] font-medium text-blue-300">
              {open
                ? locale === 'th'
                  ? 'ปิดหน้าต่าง'
                  : 'Close'
                : badgeCount > 0
                  ? locale === 'th'
                    ? `${badgeCount} ดีลรอติดตาม`
                    : `${badgeCount} alerts`
                  : locale === 'th'
                    ? 'พร้อมช่วยขาย'
                    : 'Online'}
            </span>
          </span>
          {!open && badgeCount > 0 ? (
            <span className="absolute -top-1.5 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-semibold text-white tabular-nums">
              {badgeCount}
            </span>
          ) : null}
        </button>
      </div>
    </div>
  );
}
