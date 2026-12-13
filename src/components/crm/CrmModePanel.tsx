'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Download, FileSpreadsheet, Loader2, Plug } from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { downloadTextFile, escapeCsvCell, formatNumber } from '@/lib/formatters';
import { safeGet, safeSet } from '@/lib/storage';
import { useSalesOS, type CrmMode } from '@/lib/store';

const SHEETS_WEBHOOK_STORAGE_KEY = 'cso.a5.sheets_webhook';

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
  const { crmMode, setCrmMode, deals, meetingRecords, upsertDeal, t } = useSalesOS();
  const [webhookUrl, setWebhookUrl] = useState('');
  const [syncBusy, setSyncBusy] = useState<'push' | 'pull' | null>(null);
  const [syncNotice, setSyncNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const saved = safeGet('local', SHEETS_WEBHOOK_STORAGE_KEY);
    if (saved) setWebhookUrl(saved);
  }, []);

  const handleSheetsSync = async (action: 'push' | 'pull') => {
    const cleanUrl = webhookUrl.trim();
    if (cleanUrl) {
      safeSet('local', SHEETS_WEBHOOK_STORAGE_KEY, cleanUrl);
    }
    setSyncBusy(action);
    setSyncNotice(null);
    try {
      const res = await fetch('/api/a5/sheets-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          webhookUrl: cleanUrl || undefined,
          deals: action === 'push' ? deals : undefined,
          meetings: action === 'push' ? meetingRecords : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        summary?: string;
        message?: string;
        error?: string;
        remote?: { deals?: Array<Record<string, unknown>> } | null;
      };
      if (!res.ok || !json.ok) {
        setSyncNotice({
          ok: false,
          text:
            json.message ||
            json.error ||
            'ซิงก์ Google Sheets ไม่สำเร็จ กรุณาเข้าสู่ระบบและตรวจสอบ Apps Script URL',
        });
        return;
      }

      if (action === 'pull' && Array.isArray(json.remote?.deals)) {
        let imported = 0;
        for (const row of json.remote.deals) {
          const company = typeof row.company === 'string' ? row.company.trim() : '';
          if (!company) continue;
          upsertDeal({
            id: typeof row.id === 'string' && row.id ? row.id : undefined,
            company,
            contactName: typeof row.contactName === 'string' ? row.contactName : '',
            owner: typeof row.owner === 'string' ? row.owner : undefined,
            value: typeof row.value === 'number' ? row.value : Number(row.value || 0),
            nextFollowUpDate:
              typeof row.nextFollowUpDate === 'string' ? row.nextFollowUpDate : undefined,
            notes:
              typeof row.notes === 'string' && row.notes
                ? row.notes
                : typeof row.nextAction === 'string'
                ? row.nextAction
                : undefined,
          });
          imported += 1;
        }
        setSyncNotice({
          ok: true,
          text: `ดึงข้อมูลจาก Google Sheets สำเร็จ (${formatNumber(imported)} ดีล)`,
        });
        return;
      }

      setSyncNotice({
        ok: true,
        text: json.summary || 'ซิงก์ข้อมูลกับ Google Sheets สำเร็จแล้ว',
      });
    } catch {
      setSyncNotice({
        ok: false,
        text: 'ไม่สามารถเชื่อมต่อ /api/a5/sheets-sync ได้ในขณะนี้',
      });
    } finally {
      setSyncBusy(null);
    }
  };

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
          {process.env.NEXT_PUBLIC_STATIC_EXPORT !== '1' ? (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold text-slate-900">
                  Google Sheets 2-Way Sync (A5 Live Webhook)
                </p>
                <HelpTip
                  title="ซิงก์ข้อมูลกับ Google Sheets จริง"
                  what="เชื่อมต่อ Google Apps Script Web App เพื่อส่งดีล/บันทึกประชุมขึ้น Sheet (Push) หรือดึงรายการล่าสุดจาก Sheet กลับมาในแอป (Pull)"
                  when="ใช้เมื่อต้องการให้ทีมขายดูและแก้ไข Pipeline ร่วมกันบน Google Sheets"
                  result="ส่งคำขอผ่านเซิร์ฟเวอร์อย่างปลอดภัยพร้อมป้องกัน CSV Formula Injection"
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={syncBusy !== null}
                    onClick={() => handleSheetsSync('push')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
                  >
                    {syncBusy === 'push' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ArrowUpFromLine className="h-3.5 w-3.5" />
                    )}
                    ส่งขึ้น Sheet
                  </button>
                  <button
                    type="button"
                    disabled={syncBusy !== null}
                    onClick={() => handleSheetsSync('pull')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60"
                  >
                    {syncBusy === 'pull' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                    )}
                    ดึงจาก Sheet
                  </button>
                </div>
              </div>
              {syncNotice ? (
                <p
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                    syncNotice.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {syncNotice.text}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">
              Google Sheets API sync พร้อมใช้งานในโหมด Cloud Server (Vercel)
            </p>
          )}
        </div>
      )}
    </section>
  );
}
