'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Printer,
  Search,
  Sparkles,
} from 'lucide-react';
import { AgentBadge, AgentHeader, StateBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import {
  matchProductsAndCaseStudies,
  type ProductMatchResult,
} from '@/lib/agents/matcher';
import {
  buildPreMeetingResearch,
  formatPrepBriefMarkdown,
} from '@/lib/agents/researcher';
import { formatThaiDate, formatThb } from '@/lib/formatters';
import { FB_PAGE_BOOKMARKLET_JS } from '@/lib/managerPipelineAudit';
import { normalizeHttpsUrl } from '@/lib/migrations';
import { useSalesOS } from '@/lib/store';
import { AutoMatchPanel } from '@/components/v3/AutoMatchPanel';
import { ClientIntelCard } from '@/components/v3/ClientIntelCard';
import { generateClientIntel, loadIntelMap, saveIntel, type ClientIntel } from '@/lib/v3/intel';
import type {
  ConfidenceLevel,
  Deal,
  PrepBrief,
  PrepBriefItem,
  PrepSourceType,
} from '@/lib/types';

type PrepTab = 'research' | 'match';

const SOURCE_BADGE_META: Record<
  PrepSourceType,
  { label: string; className: string }
> = {
  pasted: {
    label: 'ข้อความที่วาง',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  url: {
    label: 'URL',
    className: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  hypothesis: {
    label: 'สมมติฐาน · ต้องยืนยัน',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
};

const CONFIDENCE_BADGE_META: Record<
  ConfidenceLevel,
  { label: string; className: string }
> = {
  high: {
    label: 'ความมั่นใจสูง',
    className: 'border-slate-200 bg-slate-50 text-slate-700',
  },
  medium: {
    label: 'ความมั่นใจกลาง',
    className: 'border-slate-200 bg-slate-50 text-slate-600',
  },
  low: {
    label: 'ความมั่นใจต่ำ',
    className: 'border-slate-200 bg-slate-100 text-slate-500',
  },
};

function dedupeReasons(reasons: string[]): string[] {
  const seen = new Set<string>();
  return reasons.filter((reason) => {
    const key = reason.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function BriefItemRow({ item }: { item: PrepBriefItem }) {
  const isHypothesis = item.source === 'hypothesis' || item.needsVerification;
  const sourceMeta = SOURCE_BADGE_META[item.source];
  const confMeta = CONFIDENCE_BADGE_META[item.confidence];

  return (
    <li
      className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
        isHypothesis
          ? 'border-slate-200/80 bg-slate-50/70 text-slate-500'
          : 'border-slate-200 bg-white text-slate-800'
      }`}
    >
      <p className="break-words">{item.text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${sourceMeta.className}`}
        >
          {sourceMeta.label}
        </span>
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${confMeta.className}`}
        >
          {confMeta.label}
        </span>
      </div>
    </li>
  );
}

export default function PrepPage() {
  const {
    deals,
    meetingRecords,
    persona,
    activePreset,
    knowledge,
    kieSettings,
    updateDeal,
    upsertDeal,
    setOpenDrawer,
    t,
  } = useSalesOS();

  const [activeTab, setActiveTab] = useState<PrepTab>('research');
  const [selectedDealId, setSelectedDealId] = useState<string>('');
  const [company, setCompany] = useState<string>('');
  const [websiteUrl, setWebsiteUrl] = useState<string>('');
  const [urlHint, setUrlHint] = useState<string | null>(null);
  const [briefRun, setBriefRun] = useState(0);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const briefRef = useRef<HTMLDivElement | null>(null);
  const [pastedNotes, setPastedNotes] = useState<string>('');
  const [brief, setBrief] = useState<PrepBrief | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [boundDealId, setBoundDealId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fanpageUrl, setFanpageUrl] = useState<string>('');
  const [intel, setIntel] = useState<ClientIntel | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [intelNeedsPasted, setIntelNeedsPasted] = useState(false);
  const [pastedPageText, setPastedPageText] = useState('');

  // Match tab custom pain override
  const [customPainInput, setCustomPainInput] = useState<string>('');

  // Sync URL ?tab=match & ?dealId= cleanly inside useEffect (static export safe)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'match' || tabParam === 'research') {
        setActiveTab(tabParam);
      }
      const dealParam = params.get('dealId');
      if (dealParam) {
        const matchedDeal = deals.find((d) => d.id === dealParam);
        if (matchedDeal) {
          setSelectedDealId(matchedDeal.id);
          setCompany(matchedDeal.company);
          if (matchedDeal.prepBrief) {
            setBrief(matchedDeal.prepBrief);
            if (matchedDeal.prepBrief.url) {
              setWebsiteUrl(matchedDeal.prepBrief.url);
            }
          }
        }
      }
    };
    syncFromUrl();
    window.addEventListener('cso:navtab', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('cso:navtab', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, [deals]);

  // Prefill fanpage from the Knowledge Base once
  useEffect(() => {
    if (knowledge.fanpageUrl) setFanpageUrl((cur) => cur || knowledge.fanpageUrl || '');
  }, [knowledge.fanpageUrl]);

  const linkedDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === selectedDealId) ?? null,
    [deals, selectedDealId]
  );

  // Scroll after the brief has rendered so the ref is attached
  useEffect(() => {
    if (briefRun > 0) {
      briefRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [briefRun]);

  const handleSelectDeal = (nextId: string) => {
    setSelectedDealId(nextId);
    setBoundDealId(null);
    setFormError(null);
    setBriefRun(0);
    const found = deals.find((d) => d.id === nextId);
    if (found) {
      setCompany(found.company);
      // Never carry another customer's brief over (it would drive the A3 recommendation)
      setBrief(found.prepBrief ?? null);
      setWebsiteUrl(found.prepBrief?.url ?? '');
    }
  };

  const handleUrlBlur = () => {
    const res = normalizeHttpsUrl(websiteUrl);
    if (!res.valid) {
      setUrlHint('ไม่ใช่ URL ระบบจะใช้ข้อความนี้เป็นโน้ตประกอบ Brief');
      return;
    }
    setUrlHint(null);
    setWebsiteUrl(res.value);
  };

  const handleGenerateIntel = async () => {
    const cleanCompany = company.trim() || linkedDeal?.company || '';
    if (!cleanCompany) {
      setIntelError('กรุณาระบุชื่อบริษัทลูกค้าก่อน Generate Intel');
      return;
    }

    // Bookmarklet text pasted into the left box feeds Client Intel too.
    const cleanPasted = pastedPageText.trim() || pastedNotes.trim();
    const rawUrl = fanpageUrl.trim() || websiteUrl.trim();
    const check = rawUrl ? normalizeHttpsUrl(rawUrl) : { valid: true, value: '' };
    if (cleanPasted.length < 20 && (!rawUrl || !check.valid)) {
      setIntelError('กรุณาใส่เว็บไซต์หรือ Fanpage URL ที่ถูกต้อง เช่น company.co.th หรือวางข้อความจากเพจ');
      return;
    }

    setIntelError(null);
    if (check.value) setFanpageUrl(check.value);
    setIntelLoading(true);

    // Static export fallback (no server API)
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === '1') {
      const next = generateClientIntel(cleanCompany, check.value);
      saveIntel(next);
      setIntel(next);
      setIntelLoading(false);
      return;
    }

    try {
      const recentPains = meetingRecords
        .flatMap((r) => r.mom.painPoints)
        .filter(Boolean)
        .slice(0, 6);

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (kieSettings.apiKey.trim()) {
        headers['x-kie-api-key'] = kieSettings.apiKey.trim();
      }
      if (kieSettings.baseUrl.trim()) {
        headers['x-kie-base-url'] = kieSettings.baseUrl.trim();
      }

      const res = await fetch('/api/a2/scrape-intel', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          url: check.value || undefined,
          company: cleanCompany,
          pastedText: cleanPasted.length >= 20 ? cleanPasted : undefined,
          recentPains,
          summarize: true,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        source?: string;
        mode?: 'live-ai' | 'live-scrape' | 'pasted-ai';
        provider?: string;
        products?: string[];
        price?: string;
        usp?: string[];
        insights?: string[];
        needsPastedText?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok || !json.ok) {
        if (json.needsPastedText) {
          setIntelNeedsPasted(true);
        }
        setIntelError(
          json.message ||
            json.error ||
            'ดึงข้อมูลหน้าเว็บไม่สำเร็จ กรุณาเข้าสู่ระบบหรือวางข้อความจากเพจลูกค้าแทน'
        );
        return;
      }

      const mode = json.mode ?? 'live-scrape';
      const sourceLabel =
        mode === 'live-ai'
          ? `Live Web Scrape + AI (${json.provider || 'Gemini'})`
          : mode === 'pasted-ai'
          ? `วิเคราะห์จากข้อความเพจด้วย AI (${json.provider || 'Gemini'})`
          : cleanPasted.length >= 20
          ? 'สกัดจากข้อความที่วาง (ไม่ได้ใช้ AI)'
          : 'Live Web Scrape (HTML)';

      const next: ClientIntel = {
        company: cleanCompany,
        fanpageUrl: json.source || check.value || 'pasted-text',
        products: Array.isArray(json.products) && json.products.length > 0 ? json.products : [cleanCompany],
        priceRange: json.price || 'ยังไม่ระบุราคาชัดเจน',
        sellingPoints: Array.isArray(json.usp) ? json.usp : [],
        insights: Array.isArray(json.insights) ? json.insights : [],
        generatedAt: new Date().toISOString(),
        source: mode,
        sourceLabel,
      };
      saveIntel(next);
      setIntel(next);
      setIntelNeedsPasted(false);
    } catch {
      setIntelNeedsPasted(true);
      setIntelError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ A2 ได้ กรุณาลองใหม่หรือวางข้อความจากเพจลูกค้า');
    } finally {
      setIntelLoading(false);
    }
  };

  // Restore previously generated intel when the company changes
  useEffect(() => {
    const name = (company.trim() || linkedDeal?.company || '').toLowerCase();
    if (!name) return;
    const saved = loadIntelMap()[name];
    if (saved) {
      setIntel(saved);
      setFanpageUrl((cur) => cur || saved.fanpageUrl);
    }
  }, [company, linkedDeal]);

  const handleGenerateResearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCompany = company.trim() || linkedDeal?.company || '';
    const cleanNotes = pastedNotes.trim();
    if (!cleanCompany && !linkedDeal && !cleanNotes) {
      setFormError('กรุณาระบุชื่อบริษัท เลือกดีล หรือวางข้อความเกี่ยวกับลูกค้าอย่างน้อย 1 อย่าง');
      return;
    }

    // An invalid URL never blocks the brief: its raw text is kept as a note instead
    const urlCheck = normalizeHttpsUrl(websiteUrl);
    const notes = [
      cleanNotes,
      urlCheck.valid ? '' : `เว็บไซต์/เพจที่ระบุ: ${websiteUrl.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

    setFormError(null);
    if (urlCheck.valid) {
      setUrlHint(null);
      setWebsiteUrl(urlCheck.value);
    }
    setBoundDealId(null);

    const generated = buildPreMeetingResearch({
      company: cleanCompany,
      url: urlCheck.valid ? urlCheck.value || undefined : undefined,
      pastedNotes: notes || undefined,
      deal: linkedDeal,
      persona,
      preset: activePreset,
      knowledge,
    });
    setBrief(generated);
    setBriefRun((n) => n + 1);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  };

  const handleCopyBookmarklet = async () => {
    await copyText(FB_PAGE_BOOKMARKLET_JS);
    setCopiedBookmarklet(true);
    window.setTimeout(() => setCopiedBookmarklet(false), 1800);
  };

  const handleBindBriefToCrm = () => {
    if (!brief) return;
    if (linkedDeal) {
      updateDeal(linkedDeal.id, {
        prepBrief: brief,
        preMeetingBrief:
          brief.snapshot[0]?.text || linkedDeal.preMeetingBrief,
        painPoints:
          brief.likelyPains.length > 0
            ? brief.likelyPains.slice(0, 3).map((p) => p.text)
            : linkedDeal.painPoints,
      });
      setBoundDealId(linkedDeal.id);
      return;
    }

    const created = upsertDeal({
      company: brief.company,
      stage: 'discovery',
      temp: 'warm',
      source: 'Pre-Meeting Brief (A2)',
      painPoints: brief.likelyPains.slice(0, 3).map((p) => p.text),
      preMeetingBrief:
        brief.snapshot[0]?.text ||
        `เตรียมข้อมูลก่อนพบ ${brief.company} โดย Agent A2`,
      prepBrief: brief,
    });
    setSelectedDealId(created.id);
    setBoundDealId(created.id);
  };

  const handleCopyMarkdown = async () => {
    if (!brief) return;
    await copyText(formatPrepBriefMarkdown(brief));
    setCopiedMd(true);
    window.setTimeout(() => setCopiedMd(false), 1800);
  };

  const matchInputPains = useMemo(() => {
    const customLines = customPainInput
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (customLines.length > 0) return customLines;
    if (brief?.likelyPains.length) {
      return brief.likelyPains.map((p) => p.text);
    }
    if (linkedDeal?.painPoints.length) {
      return linkedDeal.painPoints;
    }
    return [activePreset.coldEmail.hookPainFallback];
  }, [customPainInput, brief, linkedDeal, activePreset.coldEmail.hookPainFallback]);

  const matchResult: ProductMatchResult = useMemo(
    () =>
      matchProductsAndCaseStudies({
        painPoints: matchInputPains,
        deal: linkedDeal,
        notes: pastedNotes,
        persona,
        preset: activePreset,
        knowledge,
      }),
    [matchInputPains, linkedDeal, pastedNotes, persona, activePreset, knowledge]
  );

  const googleQuery = company.trim() || linkedDeal?.company || fanpageUrl.trim();

  const topProduct = matchResult.products[0];
  const matchCustomer = linkedDeal?.company || brief?.company || company.trim();
  // Up to 3 distinct reasons. A preset case fallback is not a real case, so it never gets a check mark.
  const targetCustomer =
    persona.targetCustomer.trim() || activePreset.persona.targetCustomer;
  const heroReasons = topProduct
    ? dedupeReasons([
        topProduct.reason,
        matchResult.recommendedTierReason,
        matchResult.topCaseStudy?.source === 'kb'
          ? `เคสอ้างอิง ${matchResult.topCaseStudy.customer}: ${matchResult.topCaseStudy.reason}`
          : '',
        targetCustomer ? `กลุ่มลูกค้าเป้าหมายของข้อเสนอ: ${targetCustomer}` : '',
        `ผลลัพธ์ที่คาดหวังตามตัวอย่างกลุ่มธุรกิจ (ยังไม่ใช่เคสจริง): ${activePreset.productSuggestion.caseStudyOutcome}`,
        `ปัญหาหลักที่ใช้จับคู่: ${matchInputPains[0]}`,
      ]).slice(0, 3)
    : [];

  return (
    <div className="min-w-0 space-y-5">
      {/* Print-clean rule for 1-page Pre-Meeting Brief */}
      <style>{`
        @media print {
          aside,
          header,
          nav,
          [data-no-print="true"],
          button[aria-label^="คำอธิบาย:"] {
            display: none !important;
          }
          body {
            background: #FFFFFF !important;
          }
        }
      `}</style>

      {/* Top Tab Switcher */}
      <div
        data-no-print="true"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="เลือกตัวแทนเตรียมก่อนพบลูกค้า"
            className="inline-flex rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'research'}
              onClick={() => setActiveTab('research')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'research'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AgentBadge agent="A2" variant="inline" />
              <span>Research (A2)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'match'}
              onClick={() => setActiveTab('match')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'match'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AgentBadge agent="A3" variant="inline" />
              <span>Match (A3)</span>
            </button>
          </div>

          <HelpTip
            title="เตรียมก่อนพบลูกค้า (A2 & A3)"
            what="A2 สร้าง Pre-Meeting Brief 1 หน้าพร้อมระบุแหล่งที่มาและระดับความมั่นใจ ส่วน A3 จับคู่สินค้าและ Case Study ให้ตรง Pain Point"
            when="ใช้งาน 10-15 นาทีก่อนเข้าพบลูกค้าใหม่หรือก่อนเตรียมใบเสนอราคา"
            result="ผูก Brief เข้ากับดีลใน CRM และส่งต่อแพ็กเกจที่แนะนำไปยังหน้าใบเสนอราคาได้ทันที"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="prep-deal-link"
            className="text-xs font-medium text-slate-600"
          >
            ดีลที่ผูก:
          </label>
          <select
            id="prep-deal-link"
            value={selectedDealId}
            onChange={(e) => handleSelectDeal(e.target.value)}
            className="h-9 max-w-[260px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="">-- สร้าง/ค้นหาลูกค้าใหม่ --</option>
            {deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.company} ({formatThb(d.value)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB 1: Research (A2) */}
      {activeTab === 'research' ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Left Form */}
          <div data-no-print="true" className="min-w-0 space-y-5 lg:col-span-5">
          <form
            noValidate
            onSubmit={handleGenerateResearch}
            className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
          >
            <AgentHeader
              agent="A2"
              stateBadge={
                brief ? (
                  <StateBadge
                    state={boundDealId ? 'applied' : 'draft'}
                    label={boundDealId ? 'ผูกกับ CRM แล้ว' : 'พร้อมตรวจสอบ'}
                  />
                ) : undefined
              }
            />

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
              <strong className="font-semibold text-slate-800">
                Quick Pre-Meeting Brief (ฟอร์มนี้)
              </strong>{' '}
              ใช้โน้ตที่คุณวางและโครงสร้าง URL โดยไม่ดึงหน้าเว็บ ข้อมูลที่คาดการณ์จะติดป้าย{' '}
              <strong className="font-semibold text-amber-800">
                สมมติฐาน · ต้องยืนยัน
              </strong>{' '}
              ส่วน{' '}
              <strong className="font-semibold text-slate-800">
                การ์ด Client Intel
              </strong>{' '}
              เป็นอีกส่วนหนึ่ง: บน Cloud จะดึงหน้าเว็บสด (Live Web Scrape) หรือวิเคราะห์ข้อความเพจ
              Facebook ที่วาง หากช่องข้อความในการ์ดว่าง ระบบจะใช้โน้ตในฟอร์มนี้แทนการดึงหน้าเว็บ
            </div>

            <div>
              <label
                htmlFor="prep-company-input"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                ชื่อบริษัทลูกค้า
              </label>
              <input
                id="prep-company-input"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="เช่น บริษัท สยามโลจิสติกส์ กรุ๊ป จำกัด"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prep-url-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700"
              >
                <Globe className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                เว็บไซต์บริษัท (ถ้ามี)
              </label>
              <input
                id="prep-url-input"
                type="text"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                onBlur={handleUrlBlur}
                placeholder="เช่น siamlogistics.co.th (เติม https:// ให้อัตโนมัติ)"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              {urlHint ? (
                <p className="mt-1 text-xs font-medium text-slate-500">
                  {urlHint}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="prep-fanpage-input"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700"
              >
                <Globe className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                {t('a2.fanpage')}
              </label>
              <input
                id="prep-fanpage-input"
                type="text"
                value={fanpageUrl}
                onChange={(e) => setFanpageUrl(e.target.value)}
                placeholder="เช่น facebook.com/siamlogistics"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prep-notes-textarea"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                วางข้อความเกี่ยวกับลูกค้า / หน้า About / บรีฟจากเซลส์
              </label>
              <textarea
                id="prep-notes-textarea"
                rows={5}
                value={pastedNotes}
                onChange={(e) => setPastedNotes(e.target.value)}
                placeholder="วางข้อความจากหน้าเว็บลูกค้า, แชท LINE ก่อนนัด, ปัญหาที่ลูกค้าเคยเล่า หรือข้อมูลทีมขาย..."
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {formError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {formError}
              </div>
            ) : null}

            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Search className="h-4 w-4" strokeWidth={1.75} />
              สร้าง Pre-Meeting Brief (A2)
            </button>
          </form>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-semibold text-[#09090B]">
                แก้ปัญหา Facebook ติด Login (A2)
              </h3>
              <HelpTip
                title="แก้ปัญหา Facebook ติด Login"
                what="Bookmarklet คัดลอกข้อความจากหน้าเพจที่คุณเปิดอยู่ ส่วนปุ่ม Google ใช้ค้นหาเพจของลูกค้า"
                when="ใช้เมื่อระบบดึงข้อมูลเพจ Facebook ไม่ได้เพราะติดหน้า Login"
                result="ได้ข้อความจากเพจมาวางในช่องข้อความเกี่ยวกับลูกค้า โดย Bookmarklet ทำงานเมื่อกดเท่านั้นและไม่ส่งข้อมูลออกจากเครื่อง"
              />
            </div>
            <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
              <li>คัดลอกโค้ด แล้วสร้าง Bookmark ใหม่ในเบราว์เซอร์ โดยวางโค้ดในช่อง URL</li>
              <li>เปิดเพจลูกค้าที่ล็อกอินอยู่ กด Bookmark นั้น แล้วกลับมาวางในช่องข้อความด้านบน</li>
            </ol>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyBookmarklet()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                {copiedBookmarklet ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                ) : (
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                {copiedBookmarklet ? 'คัดลอกแล้ว' : 'คัดลอก Facebook Page Bookmarklet'}
              </button>
              {googleQuery ? (
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent(`site:facebook.com ${googleQuery}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#09090B] hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ค้นหาเพจผ่าน Google (site:facebook.com)
                </a>
              ) : (
                <span className="self-center text-[11px] text-slate-400">
                  กรอกชื่อบริษัทเพื่อค้นหาเพจผ่าน Google
                </span>
              )}
            </div>
          </section>
          </div>

          {/* Right: 1-Page Structured Brief */}
          <div className="min-w-0 space-y-5 lg:col-span-7">
            <ClientIntelCard
              intel={intel}
              loading={intelLoading}
              error={intelError}
              needsPastedText={intelNeedsPasted}
              pastedPageText={pastedPageText}
              onPastedPageTextChange={setPastedPageText}
              onGenerate={() => void handleGenerateIntel()}
            />
            {brief ? (
              <div ref={briefRef} className="scroll-mt-20 space-y-3">
              {briefRun > 0 ? (
                <div
                  role="status"
                  data-no-print="true"
                  className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={1.75} />
                  สร้าง Pre-Meeting Brief ของ {brief.company} เรียบร้อยแล้ว ดูผลด้านล่าง
                </div>
              ) : null}
              <article className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
                {/* Brief Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <AgentBadge agent="A2" />
                      <span className="text-xs font-semibold text-blue-700">
                        Pre-Meeting Brief (1-Page)
                      </span>
                    </div>
                    <h2 className="mt-1.5 break-words text-lg font-semibold text-slate-900">
                      {brief.company}
                    </h2>
                    <p className="mt-0.5 break-words text-xs text-slate-500 tabular-nums">
                      {brief.url ? `${brief.url} · ` : ''}
                      สร้างเมื่อ{' '}
                      {formatThaiDate(brief.generatedAt, { includeTime: true })}
                    </p>
                  </div>

                  <div
                    data-no-print="true"
                    className="flex flex-wrap items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => void handleCopyMarkdown()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedMd ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                          คัดลอก Markdown แล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Copy Markdown
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                      พิมพ์ Brief
                    </button>
                    <button
                      type="button"
                      onClick={handleBindBriefToCrm}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Database className="h-3.5 w-3.5" strokeWidth={1.75} />
                      ผูกกับ Deal ใน CRM
                    </button>
                  </div>
                </div>

                {boundDealId ? (
                  <div
                    data-no-print="true"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-800"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
                      บันทึก Pre-Meeting Brief ลงดีลใน CRM เรียบร้อยแล้ว
                    </span>
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/crm?dealId=${encodeURIComponent(boundDealId)}`}
                        className="font-semibold underline hover:text-emerald-950"
                      >
                        เปิดดูใน CRM
                      </Link>
                      <Link
                        href={`/record?dealId=${encodeURIComponent(boundDealId)}`}
                        className="font-semibold underline hover:text-emerald-950"
                      >
                        ไปบันทึกประชุม (A4)
                      </Link>
                    </div>
                  </div>
                ) : null}

                {/* Section 1: Snapshot */}
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    1. ภาพรวมลูกค้า (Snapshot)
                  </h3>
                  <ul className="space-y-2">
                    {brief.snapshot.map((item, idx) => (
                      <BriefItemRow key={idx} item={item} />
                    ))}
                  </ul>
                </section>

                {/* Section 2: Likely Pains */}
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    2. ปัญหาที่คาดว่าพบ (Likely Pains)
                  </h3>
                  <ul className="space-y-2">
                    {brief.likelyPains.map((item, idx) => (
                      <BriefItemRow key={idx} item={item} />
                    ))}
                  </ul>
                </section>

                {/* Section 3: Talking Points */}
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    3. ประเด็นเปิดบทสนทนา (Talking Points)
                  </h3>
                  <ul className="space-y-2">
                    {brief.talkingPoints.map((item, idx) => (
                      <BriefItemRow key={idx} item={item} />
                    ))}
                  </ul>
                </section>

                {/* Section 4: Questions to Ask */}
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    4. คำถามชวนคุยเพื่อยืนยันข้อเท็จจริง (Questions to Ask)
                  </h3>
                  <ul className="space-y-2">
                    {brief.questionsToAsk.map((item, idx) => (
                      <BriefItemRow key={idx} item={item} />
                    ))}
                  </ul>
                </section>

                {/* Section 5: Suggested Products & Case Studies */}
                <section className="space-y-2.5 rounded-xl border border-blue-200/80 bg-blue-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                      5. สินค้าและเคสที่แนะนำเบื้องต้น (Suggested Match)
                    </h3>
                    <button
                      type="button"
                      data-no-print="true"
                      onClick={() => setActiveTab('match')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      ไปแท็บ Match (A3)
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {brief.suggestedProductNames.map((name) => (
                      <span
                        key={name}
                        className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-800"
                      >
                        {name}
                      </span>
                    ))}
                  </div>

                  {matchResult.topCaseStudy ? (
                    <p className="text-xs text-slate-600">
                      เคสอ้างอิงแนะนำ: <strong className="text-slate-900">{matchResult.topCaseStudy.customer}</strong> — {matchResult.topCaseStudy.reason}
                    </p>
                  ) : null}
                </section>
              </article>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-blue-600">
                  <FileText className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  พร้อมสร้าง Pre-Meeting Brief 1 หน้า (Agent A2)
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  กรอกชื่อบริษัทลูกค้าด้านซ้าย พร้อมเว็บไซต์หรือข้อความที่วางไว้ เพื่อให้ A2 แยกแยะข้อเท็จจริงและสมมติฐานก่อนเข้าพบลูกค้า
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: Match (A3) */
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#1D4ED8]/25 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#1D4ED8]" strokeWidth={1.75} />
                <p className="text-xs font-semibold text-[#1D4ED8]">
                  แนะนำอันดับ 1 สำหรับลูกค้าเจ้านี้
                </p>
                <HelpTip
                  title="คำแนะนำอันดับ 1"
                  what="สินค้าหรือบริการที่ได้คะแนนจับคู่สูงสุดจาก Pain Point ดีล และคลังข้อมูล KB (คะแนนใช้เรียงลำดับ ไม่ใช่เปอร์เซ็นต์)"
                  when="เลือกดีลที่ผูกด้านบนก่อน เพื่อให้คำแนะนำตรงกับลูกค้า"
                  result="กดสร้างใบเสนอราคาเพื่อทำต่อในหน้า Proposal ได้ทันที"
                />
              </div>
              <span className="text-xs text-slate-500">
                {matchCustomer || 'ยังไม่ได้เลือกลูกค้า'}
              </span>
            </div>

            {topProduct ? (
              <>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                  <h2 className="min-w-0 break-words text-2xl font-semibold tracking-tight text-[#09090B]">
                    {topProduct.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    คะแนนจับคู่{' '}
                    <span className="text-2xl font-semibold text-[#1D4ED8] tabular-nums">
                      {topProduct.score}
                    </span>
                  </p>
                </div>
                <ul className="mt-5 space-y-2.5">
                  {heroReasons.map((reason, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm leading-relaxed text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" strokeWidth={1.75} />
                      <span className="min-w-0 break-words">{reason}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-4 text-sm text-slate-500">ยังไม่มีสินค้าให้จับคู่ กรุณาตั้งค่าคลังข้อมูล KB</p>
            )}

            <Link
              href={linkedDeal ? `/proposals?dealId=${encodeURIComponent(linkedDeal.id)}` : '/proposals'}
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
            >
              <FileText className="h-4 w-4" strokeWidth={1.75} />
              สร้างใบเสนอราคา
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </section>

          {/* Honest Empty KB Banner */}
          {matchResult.kbEmpty ? (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  strokeWidth={1.75}
                />
                <div className="space-y-0.5">
                  <p className="font-semibold text-amber-950">
                    คลังข้อมูลสินค้าและ Case Study (Knowledge Base) ยังว่างอยู่
                  </p>
                  <p className="leading-relaxed">
                    ระบบกำลังแสดงแพ็กเกจและเคสอ้างอิงมาตรฐานจากกลุ่มธุรกิจ ({activePreset.label}) หากอัปโหลดไฟล์สินค้าและ Case Study จริงของคุณ A3 จะจับคู่ได้แม่นยำขึ้น
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenDrawer('onboarding')}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-xl bg-amber-800 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-amber-900 sm:self-auto"
              >
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                ตั้งค่าคลังข้อมูล KB
              </button>
            </div>
          ) : null}

          <details className="rounded-2xl border border-slate-200 bg-white">
            <summary className="cursor-pointer px-5 py-4 text-xs font-semibold text-[#09090B]">
              ดูตารางเปรียบเทียบและรายละเอียดเพิ่มเติม
            </summary>
            <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">
          <AutoMatchPanel dealId={selectedDealId || undefined} />
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            {/* Left: Pain Points Signal Input */}
            <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
              <AgentHeader agent="A3" />

              <div>
                <label
                  htmlFor="match-pain-input"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Pain Points ที่ต้องการจับคู่ (แยกบรรทัดหรือจุลภาค)
                </label>
                <textarea
                  id="match-pain-input"
                  rows={4}
                  value={customPainInput}
                  onChange={(e) => setCustomPainInput(e.target.value)}
                  placeholder="ปล่อยว่างเพื่อใช้ Pain Points จากดีลหรือ Brief อัตโนมัติ หรือพิมพ์เพิ่ม เช่น ตอบแชทค่ำไม่ทัน, ข้อมูล Excel กระจัดกระจาย"
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs">
                <p className="font-semibold text-slate-800">
                  สัญญาณที่ใช้คำนวณรอบนี้ ({matchInputPains.length} รายการ)
                </p>
                <ul className="space-y-1 text-slate-600">
                  {matchInputPains.map((pt, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                      <span className="break-words">{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {linkedDeal ? (
                <Link
                  href={`/proposals?dealId=${encodeURIComponent(linkedDeal.id)}`}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <FileText className="h-4 w-4" strokeWidth={1.75} />
                  ส่งไปออกใบเสนอราคา ({linkedDeal.company})
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
              ) : (
                <Link
                  href="/proposals"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
                >
                  <FileText className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
                  เปิดหน้า Proposal & ใบเสนอราคา
                </Link>
              )}
            </section>

            {/* Right: Matched Packages + Matched Case Studies */}
            <div className="min-w-0 space-y-5 lg:col-span-8">
              {/* Recommended Tier Highlight */}
              <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
                    <h2 className="text-sm font-semibold text-slate-900">
                      แพ็กเกจหลักที่ A3 แนะนำ: {matchResult.recommendedTierName}
                    </h2>
                  </div>
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 uppercase">
                    {matchResult.recommendedTierKey}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {matchResult.recommendedTierReason}
                </p>
              </section>

              {/* Ranked Products & KB Files */}
              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                    สินค้าและแพ็กเกจที่จับคู่ได้ ({matchResult.products.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    เรียงตามความสอดคล้องกับ Pain Point
                  </span>
                </div>

                <div className="space-y-2.5">
                  {matchResult.products.map((prod) => (
                    <div
                      key={prod.id}
                      className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {prod.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${
                              prod.source === 'kb'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {prod.source === 'kb' ? 'คลังข้อมูล KB' : 'Preset มาตรฐาน'}
                          </span>
                          <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                            {CONFIDENCE_BADGE_META[prod.confidence].label}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                        เหตุผลที่เหมาะ: {prod.reason}
                      </p>
                      {prod.snippet ? (
                        <p className="mt-1 text-[11px] text-slate-500">
                          ขอบเขต: {prod.snippet}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>

              {/* Matched Case Studies */}
              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                    <h3 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                      Case Study ที่ตรงบริบท ({matchResult.caseStudies.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer('onboarding')}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    + เพิ่ม Case Study ใน KB
                  </button>
                </div>

                <div className="space-y-2.5">
                  {matchResult.caseStudies.map((cs) => (
                    <div
                      key={cs.id}
                      className="rounded-xl border border-slate-200/90 bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {cs.customer}
                          {cs.industry ? ` (${cs.industry})` : ''}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${
                            cs.source === 'kb'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {cs.source === 'kb' ? 'เคสจริงจาก KB' : 'ตัวอย่าง Preset'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-blue-700">
                        เหตุผลที่เหมาะ: {cs.reason}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        ปัญหา: {cs.problem} · ทางออก: {cs.solution} · ผลลัพธ์: {cs.result}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
