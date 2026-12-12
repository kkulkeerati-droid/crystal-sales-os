'use client';

import React, { useMemo } from 'react';
import { Download, FileSpreadsheet, Plug } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { downloadTextFile, escapeCsvCell, formatNumber } from '@/lib/formatters';
import { useSalesOS, type CrmMode } from '@/lib/store';

interface MatrixRow {
  name: string;
  via: string;
  note: string;
}

const MATRIX: MatrixRow[] = [
  { name: 'HubSpot', via: 'OAuth + REST API', note: 'API เปิดกว้าง เริ่มก่อน' },
  { name: 'Salesforce', via: 'OAuth + REST/Bulk', note: 'ต้องมี Connected App / สิทธิ์ admin' },
  { name: 'Pipedrive', via: 'API token / OAuth', note: 'ตั้งค่าง่าย' },
  { name: 'Zoho CRM', via: 'OAuth + REST', note: 'แยก data center ตามภูมิภาค' },
  { name: 'Bitrix24', via: 'Inbound webhook / REST', note: 'ใช้ inbound webhook ได้ง่าย' },
];

export const SHEET_TEMPLATE_HEADERS = [
  'Date',
  'Customer',
  'Contact',
  'Stage (First/Proposal)',
  'Rep',
  'Meeting Outcome',
  'Next Meeting',
  'Status (Hot/Warm/Cold/Win/Lost)',
  'Deal Value (THB)',
  'Notes',
];

export function buildSheetTemplateCsv(): string {
  const example = [
    '2026-01-15',
    'ตัวอย่าง: บริษัท เอบีซี จำกัด',
    'คุณสมชาย',
    'First',
    'นัท',
    'สนใจ ขอใบเสนอราคา',
    '2026-01-22',
    'Hot',
    '120000',
    'แถวตัวอย่าง ลบได้',
  ];
  const head = SHEET_TEMPLATE_HEADERS.map((h) => escapeCsvCell(h)).join(',');
  const row = example.map((c) => escapeCsvCell(c)).join(',');
  return `﻿${head}\n${row}\n`;
}

function Chip({ tone, children }: { tone: 'blue' | 'slate' | 'amber'; children: React.ReactNode }) {
  const cls =
    tone === 'blue'
      ? 'border-blue-200 bg-blue-50 text-blue-700'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-slate-200 bg-slate-50 text-slate-600';
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}>
      {children}
    </span>
  );
}

export function CrmModePanel() {
  const { crmMode, setCrmMode, deals, t } = useSalesOS();

  const statusCounts = useMemo(() => {
    const c = { Hot: 0, Warm: 0, Cold: 0, Win: 0, Lost: 0 };
    for (const d of deals) {
      if (d.stage === 'won') c.Win += 1;
      else if (d.stage === 'lost') c.Lost += 1;
      else if (d.temp === 'hot') c.Hot += 1;
      else if (d.temp === 'warm') c.Warm += 1;
      else c.Cold += 1;
    }
    return c;
  }, [deals]);

  const modes: Array<{ id: CrmMode; label: string }> = [
    { id: 'companion', label: t('crm.mode.companion') },
    { id: 'native', label: t('crm.mode.native') },
  ];

  return (
    <section
      aria-label={t('crm.mode.label')}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <AgentBadge agent="A5" />
          <h2 className="text-sm font-semibold text-slate-900">{t('crm.mode.label')}</h2>
          <HelpTip
            title="Companion vs Native Sheet"
            what="Companion เสริม CRM เดิมของลูกค้า ส่วน Native ใช้ Google Sheet CRM ของเราและ A5 กรอกสถานะให้อัตโนมัติ"
            when="เลือกตามว่าลูกค้ามี CRM อยู่แล้วหรือเพิ่งเริ่มธุรกิจ"
            result="หน้านี้แสดงเมทริกซ์การเชื่อมต่อ (Companion) หรือเทมเพลตชีท (Native)"
          />
        </div>
        <div role="group" aria-label={t('crm.mode.label')} className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={crmMode === m.id}
              onClick={() => setCrmMode(m.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                crmMode === m.id ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {crmMode === 'companion' ? (
        <div className="space-y-3 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Plug className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
            {t('crm.matrix.title')}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                  <th className="px-4 py-2.5">CRM</th>
                  <th className="px-3 py-2.5">Connect via</th>
                  <th className="px-3 py-2.5">Read</th>
                  <th className="px-3 py-2.5">Write</th>
                  <th className="px-3 py-2.5">Webhook</th>
                  <th className="px-4 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MATRIX.map((r) => (
                  <tr key={r.name}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.name}</td>
                    <td className="px-3 py-2.5 text-slate-600">{r.via}</td>
                    <td className="px-3 py-2.5"><Chip tone="blue">Planned</Chip></td>
                    <td className="px-3 py-2.5"><Chip tone="blue">Planned</Chip></td>
                    <td className="px-3 py-2.5"><Chip tone="blue">Planned</Chip></td>
                    <td className="px-4 py-2.5 text-slate-500">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11.5px] leading-relaxed text-amber-900">
            {t('crm.matrix.note')}
          </p>
        </div>
      ) : (
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <FileSpreadsheet className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
              {t('crm.native.title')}
            </div>
            <button
              type="button"
              onClick={() => downloadTextFile('sale-aiteammate-crm-template.csv', buildSheetTemplateCsv(), 'text/csv;charset=utf-8')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={2} />
              {t('crm.native.download')}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">{t('crm.native.autofill')}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(Object.keys(statusCounts) as Array<keyof typeof statusCounts>).map((k) => (
              <div key={k} className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5">
                <p className="text-[11px] font-medium text-slate-500">{k}</p>
                <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">{formatNumber(statusCounts[k])}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">
            Google Sheets API sync: Planned (Cloud). Static demo reads deals saved in this browser.
          </p>
        </div>
      )}
    </section>
  );
}
