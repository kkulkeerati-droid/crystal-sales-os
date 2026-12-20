'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Plug,
  Send,
  Webhook,
  Wifi,
} from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { downloadTextFile, escapeCsvCell, formatNumber } from '@/lib/formatters';
import { APPS_SCRIPT_TEMPLATE, syncGoogleSheets } from '@/lib/sheetsClient';
import { safeGet, safeSet } from '@/lib/storage';
import { useSalesOS, type CrmMode } from '@/lib/store';
import type { DealStage, DealTemp } from '@/lib/types';

const SHEETS_WEBHOOK_STORAGE_KEY = 'cso.a5.sheets_webhook';
const CRM_WEBHOOK_STORAGE_KEY = 'cso.a5.crm_webhook';

const VALID_DEAL_STAGES = new Set<DealStage>([
  'new',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
]);

const VALID_DEAL_TEMPS = new Set<DealTemp>(['hot', 'warm', 'cold']);

function parseDealStage(raw: unknown): DealStage | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase() as DealStage;
  return VALID_DEAL_STAGES.has(normalized) ? normalized : undefined;
}

function parseDealTemp(raw: unknown): DealTemp | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase() as DealTemp;
  return VALID_DEAL_TEMPS.has(normalized) ? normalized : undefined;
}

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

const SUPPORTED_WEBHOOK_CRMS = [
  'Salesforce',
  'HubSpot',
  'Zoho',
  'Pipedrive',
  'Bitrix24',
] as const;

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

export function CrmModePanel() {
  const { crmMode, setCrmMode, deals, meetingRecords, upsertDeal, t } = useSalesOS();
  const [webhookUrl, setWebhookUrl] = useState('');
  const [syncBusy, setSyncBusy] = useState<'push' | 'pull' | 'ping' | null>(null);
  const [syncNotice, setSyncNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [guideOpen, setGuideOpen] = useState(true);
  const [scriptCopied, setScriptCopied] = useState(false);
  const [crmWebhookUrl, setCrmWebhookUrl] = useState('');
  const [crmSigningSecret, setCrmSigningSecret] = useState('');
  const [crmBusy, setCrmBusy] = useState(false);
  const [crmNotice, setCrmNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const saved = safeGet('local', SHEETS_WEBHOOK_STORAGE_KEY);
    if (saved) {
      setWebhookUrl(saved);
      setGuideOpen(false);
    }
    const savedCrm = safeGet('local', CRM_WEBHOOK_STORAGE_KEY);
    if (savedCrm) setCrmWebhookUrl(savedCrm);
  }, []);

  const handleCopyAppsScript = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      } else {
        const ta = document.createElement('textarea');
        ta.value = APPS_SCRIPT_TEMPLATE;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setScriptCopied(true);
      window.setTimeout(() => setScriptCopied(false), 2000);
    } catch {
      setSyncNotice({
        ok: false,
        text: 'ไม่สามารถคัดลอกอัตโนมัติได้ กรุณากดดาวน์โหลดไฟล์ .gs หรือเลือกคัดลอกจากกล่องโค้ดด้านล่าง',
      });
    }
  };

  const handleCrmWebhookDispatch = async () => {
    const cleanUrl = crmWebhookUrl.trim();
    if (!cleanUrl) {
      setCrmNotice({
        ok: false,
        text: 'กรุณากรอก HTTPS Webhook URL ของ Make / Zapier / n8n ก่อนส่งข้อมูล',
      });
      return;
    }
    safeSet('local', CRM_WEBHOOK_STORAGE_KEY, cleanUrl);
    setCrmBusy(true);
    setCrmNotice(null);
    try {
      const res = await fetch('/api/a5/crm-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'deal.synced',
          webhookUrl: cleanUrl,
          signingSecret: crmSigningSecret.trim() || undefined,
          deals,
          meetings: meetingRecords,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        status?: number;
        summary?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setCrmNotice({
          ok: false,
          text:
            json.message ||
            json.error ||
            'ส่งข้อมูลไปยัง CRM Webhook ไม่สำเร็จ กรุณาเข้าสู่ระบบและตรวจสอบ URL ปลายทาง',
        });
        return;
      }
      setCrmNotice({
        ok: true,
        text:
          json.summary ||
          `ส่งข้อมูลไปยัง CRM Webhook สำเร็จแล้ว (HTTP ${json.status ?? 200})`,
      });
    } catch {
      setCrmNotice({
        ok: false,
        text: 'ไม่สามารถเชื่อมต่อ /api/a5/crm-webhook ได้ในขณะนี้',
      });
    } finally {
      setCrmBusy(false);
    }
  };

  const handleSheetsSync = async (action: 'push' | 'pull' | 'ping') => {
    const cleanUrl = webhookUrl.trim();
    if (cleanUrl) {
      safeSet('local', SHEETS_WEBHOOK_STORAGE_KEY, cleanUrl);
    }
    setSyncBusy(action);
    setSyncNotice(null);
    try {
      const result = await syncGoogleSheets({
        action,
        webhookUrl: cleanUrl,
        deals: action === 'push' ? deals : undefined,
        meetings: action === 'push' ? meetingRecords : undefined,
      });
      if (!result.ok) {
        setSyncNotice({
          ok: false,
          text:
            result.summary ||
            'ซิงก์ Google Sheets ไม่สำเร็จ กรุณาตรวจสอบ Apps Script URL และสิทธิ์การเข้าถึง (Anyone)',
        });
        return;
      }

      if (action === 'pull' && Array.isArray(result.remote?.deals)) {
        let imported = 0;
        for (const row of result.remote.deals) {
          const company = typeof row.company === 'string' ? row.company.trim() : '';
          if (!company) continue;
          const rawId =
            typeof row.id === 'string' && row.id.trim()
              ? row.id.trim()
              : typeof row.deal_id === 'string' && row.deal_id.trim()
              ? row.deal_id.trim()
              : undefined;
          const rawContact =
            typeof row.contactName === 'string' && row.contactName
              ? row.contactName
              : typeof row.contact_person === 'string'
              ? row.contact_person
              : '';
          const rawValue = row.value ?? row.value_thb;
          const parsedValue = typeof rawValue === 'number' ? rawValue : Number(rawValue || 0);
          const rawFollowUp =
            typeof row.nextFollowUpDate === 'string' && row.nextFollowUpDate
              ? row.nextFollowUpDate
              : typeof row.next_followup_date === 'string' && row.next_followup_date
              ? row.next_followup_date
              : undefined;
          const rawNotes =
            typeof row.notes === 'string' && row.notes
              ? row.notes
              : typeof row.nextAction === 'string' && row.nextAction
              ? row.nextAction
              : typeof row.next_step === 'string' && row.next_step
              ? row.next_step
              : typeof row.activity_log_summary === 'string' && row.activity_log_summary
              ? row.activity_log_summary
              : undefined;
          const parsedStage = parseDealStage(row.stage);
          const parsedTemp = parseDealTemp(row.temp ?? row.lead_temp);

          upsertDeal({
            id: rawId,
            company,
            contactName: rawContact,
            owner: typeof row.owner === 'string' && row.owner ? row.owner : undefined,
            stage: parsedStage,
            temp: parsedTemp,
            value: Number.isFinite(parsedValue) ? parsedValue : 0,
            nextFollowUpDate: rawFollowUp,
            notes: rawNotes,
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
        text: result.summary || 'ซิงก์ข้อมูลกับ Google Sheets สำเร็จแล้ว',
      });
    } catch {
      setSyncNotice({
        ok: false,
        text: 'ไม่สามารถเชื่อมต่อ Google Sheets Apps Script ได้ในขณะนี้ กรุณาตรวจสอบ URL และการตั้งค่าสิทธิ์ Anyone',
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
                crmMode === m.id ? 'bg-[#1D4ED8] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {crmMode === 'companion' ? (
        <div className="space-y-4 p-5">
          {/* Primary Production Integration: Outbound CRM Webhook + Make.com Blueprint */}
          {process.env.NEXT_PUBLIC_STATIC_EXPORT !== '1' ? (
            <div className="space-y-4 rounded-xl border border-blue-200/70 bg-gradient-to-b from-[#EFF4FF]/60 to-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
                    <Webhook className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Outbound CRM Webhook &amp; Make.com Blueprint
                      </h3>
                      <HelpTip
                        title="วิธีเชื่อม Make.com ไป Salesforce / HubSpot (3 ขั้นตอน)"
                        what="1) สร้าง Scenario ใน Make.com แล้วเพิ่มโมดูล Webhooks (Custom webhook) เพื่อคัดลอก URL มาวางที่นี่ 2) ต่อโมดูล Salesforce / HubSpot / Zoho / Pipedrive (เช่น Create หรือ Update Deal/Opportunity) 3) กดส่งข้อมูลเพื่อรับ JSON ฟิลด์ deals และ meetings ไปแมปลง CRM"
                        when="ใช้เมื่อต้องการส่งข้อมูลดีลและบันทึกประชุม (MoM) จาก Sale AITeamMate เข้าระบบ CRM เดิมขององค์กร"
                        result="ส่ง JSON ผ่าน HTTPS จากเซิร์ฟเวอร์พร้อมลายเซ็น HMAC-SHA256 (ถ้ากรอก Secret) และป้องกัน SSRF อัตโนมัติ"
                      />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      ส่งข้อมูลดีลและบันทึกประชุม (MoM) ไปยัง CRM องค์กรแบบ Real-time ผ่าน Make.com, Zapier หรือ n8n
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                  {formatNumber(deals.length)} ดีล · {formatNumber(meetingRecords.length)} MoM
                </span>
              </div>

              {/* Compact Emerald-Accent Supported CRMs Status Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600"
                    strokeWidth={2}
                  />
                  <span className="text-xs font-semibold text-emerald-900">
                    พร้อมเชื่อมต่อผ่าน Webhook / Make.com
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SUPPORTED_WEBHOOK_CRMS.map((crm) => (
                    <span
                      key={crm}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-white px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {crm}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-7">
                  <label
                    htmlFor="a5-crm-webhook-url"
                    className="mb-1 block text-[11px] font-medium text-slate-600"
                  >
                    Webhook URL (HTTPS)
                  </label>
                  <input
                    id="a5-crm-webhook-url"
                    type="url"
                    value={crmWebhookUrl}
                    onChange={(e) => {
                      setCrmWebhookUrl(e.target.value);
                      safeSet('local', CRM_WEBHOOK_STORAGE_KEY, e.target.value.trim());
                    }}
                    placeholder="https://hook.eu2.make.com/... หรือ https://hooks.zapier.com/..."
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <div className="md:col-span-5">
                  <label
                    htmlFor="a5-crm-signing-secret"
                    className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-600"
                  >
                    <KeyRound className="h-3 w-3 text-slate-400" strokeWidth={1.75} />
                    Signing Secret (ไม่บังคับ · HMAC-SHA256)
                  </label>
                  <input
                    id="a5-crm-signing-secret"
                    type="password"
                    autoComplete="off"
                    value={crmSigningSecret}
                    onChange={(e) => setCrmSigningSecret(e.target.value)}
                    placeholder="กรอกเพื่อแนบ Header x-aiteammate-signature"
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                <p className="text-[11px] text-slate-500">
                  ส่งออกสูงสุด 100 ดีล และ 50 บันทึกการประชุม (Event: deal.synced)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/downloads/sale-aiteammate-make-salesforce-blueprint.json"
                    download="sale-aiteammate-make-salesforce-blueprint.json"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-[#EFF4FF] px-3.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100/80"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={2} />
                    ดาวน์โหลด Make.com Blueprint (.json)
                  </a>
                  <button
                    type="button"
                    disabled={crmBusy}
                    onClick={handleCrmWebhookDispatch}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
                  >
                    {crmBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" strokeWidth={2} />
                    )}
                    ส่งข้อมูลดีล &amp; MoM ไปยัง CRM Webhook
                  </button>
                </div>
              </div>

              {crmNotice ? (
                <div
                  role="status"
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11.5px] font-medium ${
                    crmNotice.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {crmNotice.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                  )}
                  <span>{crmNotice.text}</span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600"
                    strokeWidth={2}
                  />
                  <span className="text-xs font-semibold text-emerald-900">
                    พร้อมเชื่อมต่อผ่าน Webhook / Make.com
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SUPPORTED_WEBHOOK_CRMS.map((crm) => (
                    <span
                      key={crm}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-white px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {crm}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Outbound CRM Webhook พร้อมใช้งานในโหมด Cloud Server (Vercel)
                </p>
                <a
                  href="/downloads/sale-aiteammate-make-salesforce-blueprint.json"
                  download="sale-aiteammate-make-salesforce-blueprint.json"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EFF4FF] px-3 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100/80"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={2} />
                  ดาวน์โหลด Make.com Blueprint (.json)
                </a>
              </div>
            </div>
          )}

          {/* Sleek Collapsible Native OAuth 2-Way Roadmap Accordion */}
          <details className="group rounded-xl border border-slate-200/80 bg-slate-50/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-xs font-medium text-[#64748B] transition-colors hover:text-slate-800 [&::-webkit-details-marker]:hidden">
              <div className="flex items-center gap-2">
                <Plug className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.75} />
                <span>Native OAuth 2-Way Sync Roadmap (HubSpot, Salesforce, Pipedrive, Zoho, Bitrix24)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#64748B]">
                  Roadmap
                </span>
                <ChevronDown
                  className="h-4 w-4 text-[#64748B] transition-transform duration-200 group-open:rotate-180"
                  strokeWidth={1.75}
                />
              </div>
            </summary>

            <div className="border-t border-slate-200/70 px-4 py-3.5">
              <div className="overflow-x-auto rounded-lg border border-slate-200/80 bg-white">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium tracking-wide text-[#64748B] uppercase">
                      <th className="px-3.5 py-2">CRM</th>
                      <th className="px-3 py-2">รูปแบบการเชื่อมต่อ (Native)</th>
                      <th className="px-3.5 py-2">รายละเอียด</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {MATRIX.map((r) => (
                      <tr key={r.name}>
                        <td className="px-3.5 py-2 font-semibold text-slate-800">{r.name}</td>
                        <td className="px-3 py-2 text-[#64748B]">{r.via}</td>
                        <td className="px-3.5 py-2 text-[#64748B]">{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#64748B]">
                ขณะนี้ใช้งานการส่งข้อมูลดีลและ MoM แบบ Real-time ได้ทันทีผ่าน Outbound CRM Webhook และ Make.com Blueprint ด้านบน ส่วนการเชื่อมต่อ OAuth 2-Way แบบ Native อยู่ในแผนพัฒนาถัดไป
              </p>
            </div>
          </details>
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
          <div className="space-y-3 rounded-xl border border-blue-200/70 bg-gradient-to-b from-[#EFF4FF]/60 to-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
                  <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Google Sheets 2-Way Sync (A5 Live Webhook)
                    </h3>
                    <HelpTip
                      title="ซิงก์ข้อมูลกับ Google Sheets จริง (ฟรี 100%)"
                      what="เชื่อมต่อ Google Apps Script Web App เพื่อส่งดีล/บันทึกประชุมขึ้น Sheet (Push), ดึงรายการล่าสุดกลับเข้าแอป (Pull) และทดสอบการเชื่อมต่อ (Ping)"
                      when="ใช้ได้ทั้งบน GitHub Pages และ Cloud Server (Vercel) เมื่อต้องการให้ทีมขายดูและแก้ไข Pipeline ร่วมกันบน Google Sheets"
                      result="ป้องกัน CSV Formula Injection อัตโนมัติ และทำงานตรงระหว่างเบราว์เซอร์กับ Google Sheet ของคุณโดยไม่ต้องเสียค่าเซิร์ฟเวอร์"
                    />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    เชื่อมต่อ Google Sheet ส่วนตัวของคุณแบบ 2 ทาง ใช้งานได้ทันทีทั้ง GitHub Pages และ Vercel (ฟรี 100%)
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    webhookUrl.trim() ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
                {formatNumber(deals.length)} ดีล · {formatNumber(meetingRecords.length)} MoM
              </span>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="a5-sheets-webhook-url"
                className="block text-[11px] font-medium text-slate-600"
              >
                Google Apps Script Web App URL
              </label>
              <div className="flex flex-col gap-2 lg:flex-row">
                <input
                  id="a5-sheets-webhook-url"
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => {
                    const next = e.target.value;
                    setWebhookUrl(next);
                    safeSet('local', SHEETS_WEBHOOK_STORAGE_KEY, next.trim());
                  }}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/15"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={syncBusy !== null}
                    onClick={() => handleSheetsSync('ping')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-800 disabled:cursor-wait disabled:opacity-60"
                  >
                    {syncBusy === 'ping' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wifi className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    ทดสอบการเชื่อม
                  </button>
                  <button
                    type="button"
                    disabled={syncBusy !== null}
                    onClick={() => handleSheetsSync('push')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
                  >
                    {syncBusy === 'push' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ArrowUpFromLine className="h-3.5 w-3.5" strokeWidth={2} />
                    )}
                    ส่งขึ้น Sheet
                  </button>
                  <button
                    type="button"
                    disabled={syncBusy !== null}
                    onClick={() => handleSheetsSync('pull')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-[#1D4ED8] disabled:cursor-wait disabled:opacity-60"
                  >
                    {syncBusy === 'pull' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ArrowDownToLine className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                    ดึงจาก Sheet
                  </button>
                </div>
              </div>
            </div>

            {syncNotice ? (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px] font-medium ${
                  syncNotice.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                {syncNotice.ok ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2} />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" strokeWidth={2} />
                )}
                <span className="leading-relaxed">{syncNotice.text}</span>
              </div>
            ) : null}

            <details
              open={guideOpen}
              onToggle={(e) => setGuideOpen(e.currentTarget.open)}
              className="group rounded-xl border border-slate-200/90 bg-white"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50/70 [&::-webkit-details-marker]:hidden">
                <div className="flex min-w-0 items-center gap-2">
                  <Code2 className="h-4 w-4 shrink-0 text-[#1D4ED8]" strokeWidth={1.75} />
                  <span className="truncate">
                    วิธีเชื่อม Google Sheet ของคุณใน 3 ขั้นตอน (ฟรี 100%)
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800 sm:inline-flex">
                    Apps Script
                  </span>
                  <ChevronDown
                    className="h-4 w-4 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                    strokeWidth={1.75}
                  />
                </div>
              </summary>

              <div className="space-y-3.5 border-t border-slate-100 px-4 py-4">
                <ol className="space-y-2.5 text-xs leading-relaxed text-slate-600">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#09090B] text-[10.5px] font-semibold text-white tabular-nums">
                      1
                    </span>
                    <span>
                      เปิด Google Sheet ของคุณ (หรือสร้างใหม่ที่{' '}
                      <a
                        href="https://sheets.new"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-semibold text-[#1D4ED8] underline decoration-blue-300 underline-offset-2 hover:text-blue-800"
                      >
                        sheets.new
                        <ExternalLink className="h-3 w-3" strokeWidth={2} />
                      </a>
                      ) แล้วไปที่เมนู <strong className="font-semibold text-slate-900">ส่วนขยาย (Extensions) → Apps Script</strong>
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#09090B] text-[10.5px] font-semibold text-white tabular-nums">
                      2
                    </span>
                    <span>
                      วางโค้ด Apps Script ด้านล่างแทนโค้ดเดิม แล้วกด{' '}
                      <strong className="font-semibold text-slate-900">Deploy → New deployment → Web app</strong>{' '}
                      ตั้งค่า <strong className="font-semibold text-slate-900">Execute as: Me</strong> และ{' '}
                      <strong className="font-semibold text-slate-900">Who has access: Anyone (ทุกคน)</strong>
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#09090B] text-[10.5px] font-semibold text-white tabular-nums">
                      3
                    </span>
                    <span>
                      คัดลอก <strong className="font-semibold text-slate-900">Web App URL</strong> (
                      <span className="font-mono text-[11px] text-slate-700">
                        https://script.google.com/macros/s/.../exec
                      </span>
                      ) มาวางในช่องด้านบน แล้วกด <strong className="font-semibold text-slate-900">ทดสอบการเชื่อม</strong> หรือ{' '}
                      <strong className="font-semibold text-slate-900">ส่งขึ้น Sheet</strong> ได้ทันที
                    </span>
                  </li>
                </ol>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyAppsScript}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                      scriptCopied
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'bg-[#09090B] text-white hover:bg-slate-800'
                    }`}
                  >
                    {scriptCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2.25} />
                        คัดลอกแล้ว
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                        คัดลอกโค้ด Apps Script
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'sale-aiteammate-sheets-crm.gs',
                        APPS_SCRIPT_TEMPLATE,
                        'text/plain;charset=utf-8'
                      )
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EFF4FF] px-3 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100/80"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={2} />
                    ดาวน์โหลดไฟล์ .gs
                  </button>
                  <a
                    href="https://sheets.new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-[#1D4ED8]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                    สร้าง Sheet ใหม่ (sheets.new)
                  </a>
                </div>

                <pre className="max-h-52 overflow-auto rounded-lg border border-slate-800 bg-[#09090B] p-3 font-mono text-[10.5px] leading-relaxed text-slate-100">
                  <code>{APPS_SCRIPT_TEMPLATE}</code>
                </pre>
              </div>
            </details>
          </div>
        </div>
      )}
    </section>
  );
}
