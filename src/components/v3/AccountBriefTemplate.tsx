'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, SlidersHorizontal } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import {
  downloadTextFile,
  formatNumber,
  formatThb,
  formatThaiDate,
} from '@/lib/formatters';
import { useSalesOS } from '@/lib/store';
import { sectionLabel, type A7Section } from '@/lib/v3/a7Template';
import { findIntel, loadIntelMap, type IntelMap } from '@/lib/v3/intel';

type SourceTag = 'A4' | 'A2' | 'CRM';

interface BuiltSection {
  section: A7Section;
  lines: string[];
  sources: SourceTag[];
}

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];

export function AccountBriefTemplate() {
  const { deals, meetingRecords, a7Templates, tenantIndustry, locale, t } = useSalesOS();
  const th = locale === 'th';
  const [dealId, setDealId] = useState('');
  const [intelMap, setIntelMap] = useState<IntelMap>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setIntelMap(loadIntelMap());
  }, []);

  const deal = useMemo(
    () => deals.find((d) => d.id === dealId) ?? deals.find((d) => d.stage !== 'lost') ?? deals[0],
    [deals, dealId]
  );
  const records = useMemo(
    () =>
      deal
        ? meetingRecords
            .filter((r) => r.dealId === deal.id)
            .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
        : [],
    [meetingRecords, deal]
  );
  const intel = deal ? findIntel(intelMap, deal.company) : undefined;
  const enabled = a7Templates[tenantIndustry].filter((s) => s.enabled);

  const built: BuiltSection[] = useMemo(() => {
    if (!deal) return [];
    const none = th ? 'ยังไม่มีข้อมูล' : 'No data yet';
    const latest = records[0];
    const pains = uniq([...records.flatMap((r) => r.mom.painPoints), ...deal.painPoints]);
    const steps = uniq(records.flatMap((r) => r.mom.nextSteps));
    const makers = uniq([
      ...records.flatMap((r) => r.mom.decisionMakers),
      deal.contactName ? `${deal.contactName}${deal.contactRole ? ` (${deal.contactRole})` : ''}` : '',
    ]);
    const competitorObj = uniq(
      records.flatMap((r) => r.objections.filter((o) => o.category === 'competitor').map((o) => o.text))
    );
    const mk = (section: A7Section): BuiltSection => {
      switch (section.id) {
        case 'exec':
          return {
            section,
            lines: [
              latest?.mom.summary || deal.preMeetingBrief || none,
              `${deal.company} · ${formatThb(deal.value)} · ${deal.stage}`,
            ],
            sources: [latest ? 'A4' : 'CRM'],
          };
        case 'pain':
          return { section, lines: pains.length ? pains : [none], sources: ['A4', 'CRM'] };
        case 'authority':
          return { section, lines: makers.length ? makers : [none], sources: ['A4', 'CRM'] };
        case 'budget':
          return {
            section,
            lines: [latest?.mom.budget || `${th ? 'มูลค่าดีลใน CRM' : 'CRM deal value'}: ${formatThb(deal.value)}`],
            sources: [latest?.mom.budget ? 'A4' : 'CRM'],
          };
        case 'timeline':
          return {
            section,
            lines: [`${th ? 'นัดตามครั้งถัดไป' : 'Next follow-up'}: ${deal.nextFollowUpDate}`, ...steps.slice(0, 2)],
            sources: ['CRM', 'A4'],
          };
        case 'pricing':
          return {
            section,
            lines: [
              `${th ? 'ราคาดีล' : 'Deal value'}: ${formatThb(deal.value)}`,
              intel ? `${th ? 'ช่วงราคาของลูกค้า (A2 ตัวอย่าง)' : 'Client price range (A2 sample)'}: ${intel.priceRange}` : th ? 'ยังไม่ได้ Generate Intel (A2)' : 'No A2 intel generated yet',
            ],
            sources: intel ? ['CRM', 'A2'] : ['CRM'],
          };
        case 'competitor':
          return {
            section,
            lines: competitorObj.length ? competitorObj : [none],
            sources: ['A4'],
          };
        case 'next':
          return {
            section,
            lines: steps.length ? steps : [deal.nextBestActions.direct || none],
            sources: steps.length ? ['A4'] : ['CRM'],
          };
        case 'behavior':
          return { section, lines: intel?.insights.length ? intel.insights : [none], sources: ['A2'] };
        case 'channel':
          return {
            section,
            lines: intel ? [intel.fanpageUrl, deal.source].filter(Boolean) : [deal.source || none],
            sources: intel ? ['A2', 'CRM'] : ['CRM'],
          };
        case 'promo':
          return { section, lines: intel?.sellingPoints.length ? intel.sellingPoints : [none], sources: ['A2'] };
        default:
          return {
            section,
            lines: [th ? 'หัวข้อที่เพิ่มผ่าน Concierge: เซลล์เติมข้อมูลเองหลังประชุม' : 'Custom section added via Concierge: rep fills in after the meeting'],
            sources: [],
          };
      }
    };
    return enabled.map(mk);
  }, [deal, records, intel, enabled, th]);

  const markdown = useMemo(() => {
    if (!deal) return '';
    const head = `# Account Brief: ${deal.company} (${tenantIndustry})\n`;
    const body = built
      .map((b) => `## ${sectionLabel(b.section, locale)}\n${b.lines.map((l) => `- ${l}`).join('\n')}`)
      .join('\n\n');
    return `${head}\n${body}\n`;
  }, [built, deal, tenantIndustry, locale]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = markdown;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (!deal) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
        {t('a1.noDeals')}
      </section>
    );
  }

  return (
    <section
      aria-label={t('a7.title')}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <AgentBadge agent="A7" />
          <h2 className="text-sm font-semibold text-slate-900">{t('a7.title')}</h2>
          <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
            {tenantIndustry}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
            <SlidersHorizontal className="h-3 w-3" strokeWidth={1.75} />
            {formatNumber(enabled.length)} {th ? 'หัวข้อ (ปรับผ่าน Concierge)' : 'sections (edit via Concierge)'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Deal"
            value={deal.id}
            onChange={(e) => setDealId(e.target.value)}
            className="h-9 max-w-[220px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.company}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />}
            Copy
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(`account-brief-${deal.id}.md`, markdown, 'text/markdown;charset=utf-8')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={2} />
            .md
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <span className="tabular-nums">A4: {formatNumber(records.length)} {th ? 'บันทึก' : 'records'}</span>
        <span>·</span>
        <span>
          A2: {intel ? `${intel.sourceLabel} (${formatThaiDate(intel.generatedAt, { short: true })})` : th ? 'ยังไม่ได้ Generate Intel ในหน้า /prep' : 'No intel yet (generate it in /prep)'}
        </span>
      </div>

      {built.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
          {th ? 'ปิดทุกหัวข้ออยู่ เปิดหัวข้อผ่านแท็บ Template ของ Concierge' : 'All sections are off. Re-enable them from the Concierge Template tab.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {built.map((b) => (
            <article key={b.section.id} className="rounded-xl border border-slate-200 bg-slate-50/40 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">{sectionLabel(b.section, locale)}</h3>
                <div className="flex gap-1">
                  {b.sources.map((s) => (
                    <span key={s} className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[10px] text-slate-500">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-700">
                {b.lines.map((l, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                    <span className="break-words">{l}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
