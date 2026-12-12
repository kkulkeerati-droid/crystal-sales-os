'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bell,
  Bot,
  Compass,
  FileText,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { localTodayIsoDate } from '@/lib/formatters';
import { safeGet, safeSet } from '@/lib/storage';
import { useSalesOS } from '@/lib/store';
import {
  applyTemplateCommand,
  sectionLabel,
  setSectionEnabled,
} from '@/lib/v3/a7Template';
import {
  BOT_AGENTS,
  BOT_SUGGESTIONS,
  answerQuestion,
} from '@/lib/v3/botKnowledge';
import {
  buildFollowUpAlerts,
  countUrgentAlerts,
  type AlertBucket,
} from '@/lib/v3/followUp';

type BotTab = 'tour' | 'chat' | 'alerts' | 'template';

const TOUR_SEEN_KEY = 'cso.v3.tourSeen';

interface ChatMsg {
  id: number;
  from: 'user' | 'bot';
  text: string;
}

const BUCKET_STYLE: Record<AlertBucket, string> = {
  overdue: 'border-rose-200 bg-rose-50 text-rose-700',
  today: 'border-amber-200 bg-amber-50 text-amber-800',
  week: 'border-slate-200 bg-slate-50 text-slate-600',
};

export function MainConciergeBot() {
  const router = useRouter();
  const {
    hydrated,
    openDrawer,
    onboarding,
    deals,
    locale,
    t,
    tenantIndustry,
    a7Templates,
    setA7Templates,
  } = useSalesOS();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BotTab>('tour');
  const [tourStep, setTourStep] = useState(0);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState('');
  const [cmd, setCmd] = useState('');
  const [cmdFeedback, setCmdFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [newSection, setNewSection] = useState('');
  const [tourSeen, setTourSeen] = useState(true);
  const msgId = useRef(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);

  const alerts = useMemo(
    () => buildFollowUpAlerts(deals, localTodayIsoDate(0)),
    [deals]
  );
  const badgeCount = countUrgentAlerts(alerts);

  // Auto-open the tour once for first-time visitors (after onboarding is settled)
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
    setMessages([{ id: msgId.current, from: 'bot', text: t('bot.chat.hello') }]);
  }, [t]);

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

  const step = BOT_AGENTS[tourStep];
  const isLastStep = tourStep === BOT_AGENTS.length - 1;

  const goToStep = (idx: number) => {
    const clamped = Math.max(0, Math.min(BOT_AGENTS.length - 1, idx));
    setTourStep(clamped);
    router.push(BOT_AGENTS[clamped].href);
  };

  const handleNext = () => {
    if (isLastStep) {
      markTourSeen();
      setTourStep(0);
      setOpen(false);
      return;
    }
    goToStep(tourStep + 1);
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

  const tabs: Array<{ id: BotTab; label: string; icon: React.ReactNode; count?: number }> = [
    { id: 'tour', label: t('bot.tab.tour'), icon: <Compass className="h-3.5 w-3.5" strokeWidth={1.75} /> },
    { id: 'chat', label: t('bot.tab.chat'), icon: <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} /> },
    { id: 'alerts', label: t('bot.tab.alerts'), icon: <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />, count: badgeCount },
    { id: 'template', label: t('bot.tab.template'), icon: <FileText className="h-3.5 w-3.5" strokeWidth={1.75} /> },
  ];

  const sections = a7Templates[tenantIndustry];

  return (
    <div data-print-hide="true" className="print:hidden">
      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={t('bot.title')}
          className="cso-slide-up fixed right-3 bottom-36 z-[45] flex h-[min(560px,calc(100vh-11rem))] w-[calc(100vw-1.5rem)] max-w-[392px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.18)] md:right-6 md:bottom-24 md:h-[min(560px,calc(100vh-7rem))]"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
                <Bot className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">{t('bot.title')}</p>
                <p className="text-[11px] text-slate-500">{t('brand.name')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeBot}
              aria-label={t('bot.close')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <div role="tablist" className="grid grid-cols-4 gap-1 border-b border-slate-100 bg-slate-50/70 p-1.5">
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
              <div className="space-y-4 p-4">
                <div className="flex items-center gap-1" aria-hidden="true">
                  {BOT_AGENTS.map((a, i) => (
                    <span
                      key={a.id}
                      className={`h-1 flex-1 rounded-full ${i <= tourStep ? 'bg-blue-600' : 'bg-slate-200'}`}
                    />
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                      {step.id}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {t('bot.tour.step')} {tourStep + 1}/{BOT_AGENTS.length}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-slate-900">{step.name[locale]}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{step.what[locale]}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">{step.how[locale]}</p>
                  <button
                    type="button"
                    onClick={() => {
                      router.push(step.href);
                    }}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                  >
                    {t('bot.tour.go')}
                    <ArrowRight className="h-3 w-3" strokeWidth={2} />
                  </button>
                </div>
                {tourSeen && tourStep === 0 ? (
                  <p className="text-[11px] text-slate-400">{t('bot.tour.done')}</p>
                ) : null}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="h-9 rounded-xl px-3 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                  >
                    {t('bot.tour.skip')}
                  </button>
                  <div className="flex items-center gap-2">
                    {tourStep > 0 ? (
                      <button
                        type="button"
                        onClick={() => goToStep(tourStep - 1)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        {t('bot.tour.prev')}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                    >
                      {isLastStep ? t('bot.tour.finish') : t('bot.tour.next')}
                      {!isLastStep ? <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} /> : null}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {tab === 'chat' ? (
              <div className="flex h-full flex-col">
                <div ref={logRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
                  {messages.map((m) => (
                    <div key={m.id} className={m.from === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                      <div
                        className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          m.from === 'user'
                            ? 'bg-blue-600 text-white'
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
                    placeholder={t('bot.chat.placeholder')}
                    aria-label={t('bot.chat.placeholder')}
                    className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label={t('bot.chat.send')}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white transition-colors hover:bg-blue-700"
                  >
                    <Send className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </form>
              </div>
            ) : null}

            {tab === 'alerts' ? (
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">{t('bot.alerts.title')}</h3>
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
                    {badgeCount}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{t('bot.alerts.source')}</p>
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
                    className="h-9 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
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

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('bot.open')}
        aria-expanded={open}
        className="fixed right-3 bottom-20 z-[45] inline-flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-[0_6px_20px_rgba(29,78,216,0.35)] transition-colors hover:bg-blue-700 md:right-6 md:bottom-6"
      >
        {open ? <X className="h-5 w-5" strokeWidth={1.75} /> : <Bot className="h-5 w-5" strokeWidth={1.75} />}
        {!open && badgeCount > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-semibold text-white tabular-nums">
            {badgeCount}
          </span>
        ) : null}
      </button>
    </div>
  );
}
