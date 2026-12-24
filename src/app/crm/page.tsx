'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  GripVertical,
  Kanban,
  Mail,
  MessageSquare,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AgentBadge, StateBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { BantPills, DealAgingBadge } from '@/components/crm/DealBadges';
import { DealInspector } from '@/components/crm/DealInspector';
import { LossReasonModal } from '@/components/crm/LossReasonModal';
import { summarizePendingCrmDrafts } from '@/lib/agents/crmMapper';
import {
  LOSS_REASON_LABELS,
  STAGE_LABELS,
  TEMP_META,
  downloadTextFile,
  escapeCsvCell,
  formatCompactThb,
  formatThaiDate,
  formatThb,
} from '@/lib/formatters';
import {
  MEDDIC_LABELS,
  STAKEHOLDER_ROLE_LABELS,
  buildFlowAccountHandoffPacket,
  computeDealHealthScore,
  generateThaiFollowUpScripts,
} from '@/lib/salesIntelligence';
import { safeGet, safeSet } from '@/lib/storage';
import {
  UNASSIGNED_OWNER,
  buildManagerPipelineAudit,
  normalizeOwner,
  parsePipelineCsvToAuditInput,
} from '@/lib/managerPipelineAudit';
import { useSalesOS } from '@/lib/store';
import { CrmModePanel } from '@/components/crm/CrmModePanel';
import type {
  BusinessPersona,
  BuyingStakeholder,
  Deal,
  DealStage,
  IndustryPreset,
  LeadTemp,
  LossReason,
  MeddicFlags,
  StakeholderRole,
  StakeholderStance,
} from '@/lib/types';

type CrmViewMode = 'table' | 'kanban';
type IntelligenceTab = 'meddic' | 'followup' | 'accounting';
type FollowUpMode = 'stalled_quote' | 'gentle_nudge' | 'keep_warm';

const CRM_VIEW_MODE_SESSION_KEY = 'cso.crm.viewMode';

const ALL_STAGES: readonly DealStage[] = [
  'new',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

const KANBAN_COLUMNS: readonly {
  id: 'new' | 'discovery' | 'proposal' | 'negotiation' | 'closed';
  title: string;
  stages: readonly DealStage[];
  defaultDropStage: DealStage;
}[] = [
  { id: 'new', title: STAGE_LABELS.new, stages: ['new'], defaultDropStage: 'new' },
  {
    id: 'discovery',
    title: STAGE_LABELS.discovery,
    stages: ['discovery'],
    defaultDropStage: 'discovery',
  },
  {
    id: 'proposal',
    title: STAGE_LABELS.proposal,
    stages: ['proposal'],
    defaultDropStage: 'proposal',
  },
  {
    id: 'negotiation',
    title: STAGE_LABELS.negotiation,
    stages: ['negotiation'],
    defaultDropStage: 'negotiation',
  },
  {
    id: 'closed',
    title: 'ปิดดีล (Won / Lost)',
    stages: ['won', 'lost'],
    defaultDropStage: 'won',
  },
];

const MEDDIC_KEYS: readonly (keyof MeddicFlags)[] = [
  'metrics',
  'economicBuyer',
  'decisionCriteria',
  'decisionProcess',
  'identifyPain',
  'champion',
  'paperProcess',
] as const;

const EMPTY_MEDDIC: MeddicFlags = {
  metrics: false,
  economicBuyer: false,
  decisionCriteria: false,
  decisionProcess: false,
  identifyPain: false,
  champion: false,
  paperProcess: false,
};

const STAKEHOLDER_ROLE_KEYS: readonly StakeholderRole[] = [
  'owner',
  'specifier',
  'purchasing',
  'approver',
  'dealer',
] as const;

const STAKEHOLDER_STANCE_META: Record<
  StakeholderStance,
  { label: string; shortLabel: string; badge: string }
> = {
  champion: {
    label: 'ผู้สนับสนุน (Champion)',
    shortLabel: 'Champion',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  neutral: {
    label: 'เป็นกลาง (Neutral)',
    shortLabel: 'กลาง',
    badge: 'border-slate-200 bg-slate-100 text-slate-600',
  },
  blocker: {
    label: 'ผู้คัดค้าน (Blocker)',
    shortLabel: 'Blocker',
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

const FOLLOWUP_MODE_OPTIONS: readonly { id: FollowUpMode; label: string }[] = [
  { id: 'stalled_quote', label: 'ขอใบเสนอราคาแล้วเงียบ' },
  { id: 'gentle_nudge', label: 'สะกิดเบาๆ' },
  { id: 'keep_warm', label: 'เลี้ยงความสัมพันธ์' },
] as const;

function getScoreBadgeClasses(deal: Deal, score: number): string {
  if (deal.stage === 'won') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (deal.stage === 'lost') {
    return 'border-slate-200 bg-slate-100 text-slate-500';
  }
  if (score >= 80) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (score >= 55) {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
  return 'border-rose-200 bg-rose-50 text-rose-700';
}

function formatThbDecimals(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

function buildPdpaSafeMktCsv(deals: Deal[]): string {
  const headers = [
    'Company',
    'ContactName',
    'Role',
    'Phone',
    'Email',
    'LeadTemp',
    'Stage',
    'ValueTHB',
    'Owner',
    'Source',
  ];

  const rows = deals.map((d) =>
    [
      escapeCsvCell(d.company),
      escapeCsvCell(d.contactName),
      escapeCsvCell(d.contactRole),
      escapeCsvCell(d.phone),
      escapeCsvCell(d.email),
      escapeCsvCell(d.temp.toUpperCase()),
      escapeCsvCell(d.stage),
      escapeCsvCell(d.value),
      escapeCsvCell(d.owner),
      escapeCsvCell(d.source),
    ].join(',')
  );

  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
}

function buildCsvTemplate(defaultValue: number): string {
  const headers = [
    'Company',
    'ContactName',
    'Role',
    'Phone',
    'Email',
    'LeadTemp',
    'Stage',
    'ValueTHB',
    'Owner',
    'Source',
  ];
  const sampleRows = [
    [
      'บริษัท ตัวอย่างเทคโนโลยี จำกัด',
      'คุณธนพล ศรีสุข',
      'Managing Director',
      '081-234-5678',
      'thanapol@example.co.th',
      'hot',
      'new',
      String(defaultValue || 250000),
      'นัท (AE)',
      'LINE OA',
    ],
    [
      'บริษัท สยามเทรดดิ้ง พาร์ทเนอร์ จำกัด',
      'คุณศิริพร ใจดี',
      'Purchasing Manager',
      '089-876-5432',
      'siriporn@siamtrading.co.th',
      'warm',
      'new',
      String(Math.round((defaultValue || 250000) * 0.75)),
      'มิน (SDR)',
      'Facebook Ads',
    ],
  ];

  const lines = [headers.join(','), ...sampleRows.map((r) => r.join(','))];
  return `\uFEFF${lines.join('\n')}`;
}

function buildColdEmailSequence(
  targetCompany: string,
  targetContact: string,
  painHint: string,
  persona: BusinessPersona,
  preset: IndustryPreset
) {
  const senderBrand = persona.companyName.trim() || preset.persona.companyName;
  const product =
    persona.productService.trim() || preset.persona.productService;
  const uvp = persona.uniqueValue.trim() || preset.persona.uniqueValue;
  const company = targetCompany.trim() || 'ทีมผู้บริหาร';
  const contact = targetContact.trim() || 'คุณลูกค้า';
  const effectivePain = painHint.trim() || preset.coldEmail.hookPainFallback;

  return [
    {
      step: 'Step 1 · Day 1 (Hook & Pain)',
      subject: `แนวทางดูแลเรื่อง "${effectivePain.slice(0, 42)}" สำหรับ ${company}`,
      body: `เรียน${contact}\n\nจากที่ติดตามธุรกิจของ ${company} พบว่าลูกค้ากลุ่มเดียวกันมักกังวลเรื่อง "${effectivePain}"\n\nทาง ${senderBrand} ขอแนะนำ ${product} โดยมีจุดเด่นคือ ${uvp}\n\n${preset.coldEmail.ctaLine}`,
    },
    {
      step: 'Step 2 · Day 4 (Case Study & ROI)',
      subject: `${preset.productSuggestion.caseStudyTitle} — ตัวอย่างผลลัพธ์สำหรับ ${company}`,
      body: `เรียน${contact}\n\nขออนุญาตแชร์ผลลัพธ์จากลูกค้ากลุ่มใกล้เคียงกับ ${company}: ${preset.productSuggestion.caseStudyOutcome}\n\nโดยเฉลี่ยลูกค้าของเราจะได้ผลลัพธ์: ${preset.coldEmail.roiMetricText}\n\nหากสะดวก ผมสามารถจัดเตรียมรายละเอียดและเงื่อนไข (${preset.taxBadge}) เฉพาะของ ${company} ส่งให้พิจารณาเพิ่มเติมได้ครับ`,
    },
    {
      step: 'Step 3 · Day 9 (Soft Breakup & Next Step)',
      subject: `สรุปข้อเสนอเบื้องต้นจาก ${senderBrand} — ${company}`,
      body: `เรียน${contact}\n\nเข้าใจว่าช่วงนี้อาจติดภารกิจสำคัญ ผมขออนุญาตส่งสรุป 1 หน้าเกี่ยวกับ ${product} พร้อมช่วงงบประมาณ (${persona.priceRange.trim() || preset.persona.priceRange}) ไว้เป็นข้อมูลอ้างอิงครับ\n\n${preset.coldEmail.ctaLine} — สามารถตอบกลับอีเมลนี้ได้ตลอดเวลาครับ`,
    },
  ];
}

const REP_TARGETS_STORAGE_KEY = 'cso.a5.rep_targets';
const DEFAULT_REP_TARGET = 1_500_000;

function readRepTargets(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(
      safeGet('local', REP_TARGETS_STORAGE_KEY) ?? '{}'
    );
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (e): e is [string, number] => Number.isFinite(e[1]) && e[1] >= 0
      )
    );
  } catch {
    return {};
  }
}

/** Team label taken from the owner suffix, e.g. "นัท (AE)" -> "AE". */
function teamFromOwner(owner: string): string | null {
  return owner.match(/\(([^()]+)\)\s*$/)?.[1]?.trim() || null;
}

function gapLabel(gap: number, target: number): string {
  if (target <= 0) return 'ยังไม่ตั้งเป้า';
  return gap < 0 ? `ขาด ${formatThb(-gap)}` : `เกิน ${formatThb(gap)}`;
}

function qualityPillClasses(score: number): string {
  if (score >= 80) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (score >= 60) return 'border-amber-200 bg-amber-50 text-amber-800';
  return 'border-rose-200 bg-rose-50 text-rose-700';
}

const AUDIT_CARD =
  'min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5';

type AuditCsv = ReturnType<typeof parsePipelineCsvToAuditInput> & {
  fileName: string;
};

/** Stable reference so CSV mode never mixes in live meeting records. */
const NO_RECORDS: ReturnType<typeof useSalesOS>['meetingRecords'] = [];

/** Reacts to client-side URL changes. Needs Suspense for the static export. */
function DealParamWatcher({ onParam }: { onParam: (dealId: string | null) => void }) {
  const dealId = useSearchParams().get('dealId');
  useEffect(() => onParam(dealId), [dealId, onParam]);
  return null;
}

function ManagerAuditView({
  csv,
  setCsv,
}: {
  csv: AuditCsv | null;
  setCsv: React.Dispatch<React.SetStateAction<AuditCsv | null>>;
}) {
  const store = useSalesOS();
  const { hydrated } = store;
  const deals = csv ? csv.deals : store.deals;
  const meetingRecords = csv ? NO_RECORDS : store.meetingRecords;
  const [csvError, setCsvError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [targets, setTargets] = useState<Record<string, number>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [discountDealId, setDiscountDealId] = useState<string | null>(null);

  const owners = useMemo(
    () => Array.from(new Set(deals.map((d) => normalizeOwner(d.owner)))),
    [deals]
  );

  // Set after mount: overdue counts depend on today, which static HTML cannot know.
  const [auditNow, setAuditNow] = useState<Date | null>(null);
  useEffect(() => setAuditNow(new Date()), []);

  // Read only: nothing is written until the user edits a target.
  useEffect(() => {
    if (hydrated) setTargets(readRepTargets());
  }, [hydrated]);

  /** A target from the CSV or one the user saved; undefined means not set yet. */
  const realTarget = useCallback(
    (owner: string): number | undefined => {
      for (const source of [csv?.repTargets, targets]) {
        if (source && Object.prototype.hasOwnProperty.call(source, owner)) {
          return source[owner];
        }
      }
      return undefined;
    },
    [csv, targets]
  );

  const unsetOwners = useMemo(
    () =>
      new Set(
        owners.filter((o) => o !== UNASSIGNED_OWNER && realTarget(o) === undefined)
      ),
    [owners, realTarget]
  );

  const audit = useMemo(() => {
    const repTargets = Object.fromEntries(
      owners
        .filter((owner) => owner !== UNASSIGNED_OWNER)
        .map((owner) => [owner, realTarget(owner) ?? DEFAULT_REP_TARGET])
    );
    const teamMap = Object.fromEntries(
      owners.flatMap((owner) => {
        const team =
          csv && Object.prototype.hasOwnProperty.call(csv.teamMap, owner)
            ? csv.teamMap[owner]
            : teamFromOwner(owner);
        return team ? [[owner, team]] : [];
      })
    );
    return buildManagerPipelineAudit(deals, meetingRecords, {
      repTargets,
      teamMap,
      now: auditNow ?? new Date(0),
    });
  }, [deals, meetingRecords, owners, csv, realTarget, auditNow]);

  const commitTarget = (owner: string, raw: string) => {
    if (raw.trim() === '') return;
    const value = Math.max(0, Math.round(Number(raw) || 0));
    const next = { ...readRepTargets(), [owner]: value };
    safeSet('local', REP_TARGETS_STORAGE_KEY, JSON.stringify(next));
    setTargets(next);
    setCsv((prev) =>
      prev ? { ...prev, repTargets: { ...prev.repTargets, [owner]: value } } : prev
    );
  };

  const importCsvFile = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buffer);
      // Thai Excel often saves CSV as TIS-620 instead of UTF-8.
      if (text.includes('\uFFFD')) text = new TextDecoder('windows-874').decode(buffer);
      const parsed = parsePipelineCsvToAuditInput(text);
      if (parsed.importedCount === 0) {
        setCsvError(
          'ไม่พบข้อมูลดีลในไฟล์ ตรวจหัวคอลัมน์ เช่น บริษัท, ผู้ดูแล, ทีม, เป้า, มูลค่า, สถานะ'
        );
        return;
      }
      setCsvError(null);
      setDiscountDealId(null);
      setCsv({ ...parsed, fileName: file.name });
    } catch {
      setCsvError('อ่านไฟล์ไม่สำเร็จ กรุณาลองเลือกไฟล์ .csv อีกครั้ง');
    }
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      window.prompt('คัดลอกข้อความนี้ (Ctrl/Cmd+C)', text);
    }
  };

  const copyButton = (key: string, text: string) => (
    <button
      type="button"
      onClick={() => void copy(key, text)}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-[#1D4ED8]"
    >
      {copiedKey === key ? (
        <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
      ) : (
        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
      )}
      {copiedKey === key ? 'คัดลอกแล้ว' : 'คัดลอก'}
    </button>
  );

  const { totals } = audit;
  const activeDiscount =
    audit.discountRequests.find((r) => r.id === discountDealId) ??
    audit.discountRequests[0] ??
    null;

  const kpis = [
    { label: 'ยอดปิดจริง', value: formatThb(totals.actual) },
    { label: 'เป้ารวม', value: formatThb(totals.target) },
    { label: 'Attainment', value: `${totals.attainmentPct}%` },
    { label: 'ส่วนต่างจากเป้า', value: gapLabel(totals.gap, totals.target) },
    { label: 'ดีลเลยกำหนด', value: `${totals.totalOverdue} รายการ` },
    { label: 'ยังไม่มียอดปิด', value: `${totals.zeroSalesReps.length} คน` },
  ];

  if (!auditNow) {
    return (
      <div className={AUDIT_CARD}>
        <p className="text-xs text-slate-500">กำลังคำนวณสรุป Pipeline…</p>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className={`${AUDIT_CARD} flex flex-wrap items-center justify-between gap-3`}>
        <p className="min-w-0 text-xs break-words text-slate-600 tabular-nums">
          {csv
            ? `ข้อมูลจากไฟล์ ${csv.fileName} (${csv.importedCount} ดีล) ไม่ได้บันทึกเข้า CRM`
            : 'ข้อมูลจากดีลในระบบ'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importCsvFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
            นำเข้าไฟล์ Pipeline CSV
          </button>
          {csv ? (
            <button
              type="button"
              onClick={() => {
                setCsv(null);
                setCsvError(null);
                setDiscountDealId(null);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-[#1D4ED8]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              กลับไปใช้ดีลในระบบ
            </button>
          ) : null}
          <HelpTip
            title="นำเข้า Pipeline CSV"
            what="อ่านไฟล์ CSV หัวคอลัมน์ไทยหรืออังกฤษ เช่น บริษัท, ผู้ดูแล, ทีม, เป้า, มูลค่า, สถานะ, วันติดตาม, หมายเหตุ"
            when="ใช้ประเมินทีมจากไฟล์ฐานข้อมูลขายโดยยังไม่ต้องนำเข้า CRM"
            result="รายงานคำนวณจากไฟล์ในเบราว์เซอร์นี้เท่านั้น รีเฟรชหน้าแล้วข้อมูลไฟล์จะหายไป"
          />
        </div>
        {csvError ? (
          <p role="alert" className="w-full text-xs text-rose-700">{csvError}</p>
        ) : null}
      </div>

      <section className="rounded-2xl border border-[#09090B] bg-[#09090B] p-5 text-white sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">สรุปผู้บริหาร (Executive Summary)</h2>
          <HelpTip
            title="สรุปผู้บริหารจาก Pipeline"
            what="รวมยอดปิด (ดีลสถานะ Won) เทียบเป้ารายคน พร้อมดีลเลยกำหนดและประเด็นส่วนลด"
            when="เปิดดูก่อนประชุมทีมขายหรือรายงานผู้บริหาร"
            result="ตัวเลขคำนวณใหม่ทันทีเมื่อดีลหรือเป้ารายคนเปลี่ยน (ยอดปิดนับรวมทุกช่วงเวลา)"
          />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {kpis.map((k) => (
            <div key={k.label} className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3">
              <dt className="text-[11px] text-blue-200">{k.label}</dt>
              <dd className="mt-1 text-lg font-semibold break-words tabular-nums">{k.value}</dd>
            </div>
          ))}
        </dl>
        {unsetOwners.size > 0 ? (
          <p className="mt-3 text-[11px] text-amber-300 tabular-nums">
            เป้ารวมและส่วนต่างยังรวมเป้าตัวอย่างของ {unsetOwners.size} คนที่ยังไม่ตั้งเป้าจริง
          </p>
        ) : null}
        <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-4 text-xs leading-relaxed text-slate-200 tabular-nums">
          {audit.executiveSummary.map((line) => (
            <li key={line} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={AUDIT_CARD}>
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold text-[#09090B]">
            ยอดจริงเทียบเป้า (ขาดมากสุดอยู่บน)
          </h2>
          <HelpTip
            title="ตารางเป้าและคุณภาพ Pipeline รายคน"
            what="แก้เป้าของแต่ละคนได้ในช่องเป้า คะแนนคุณภาพ 0-100 วัดความครบของดีลที่เปิดอยู่: ไม่เลยกำหนด มีวันนัด มีผู้ติดต่อ มีมูลค่า และมี Pain Point"
            when="ใช้หาว่าใครขาดเป้ามากสุดและใครกรอกข้อมูลดีลไม่ครบ"
            result="กด Enter หรือคลิกออกจากช่องเพื่อบันทึกเป้าไว้ในเบราว์เซอร์นี้ แล้วตารางจะเรียงใหม่"
          />
        </div>
        <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
          คนที่ยังไม่เคยตั้งเป้าจะได้เป้าตัวอย่าง {formatThb(DEFAULT_REP_TARGET)} กรุณาแก้เป็นเป้าจริง
          · ทีมอ่านจากคอลัมน์ทีมในไฟล์ หรือวงเล็บท้ายชื่อเจ้าของดีล
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {audit.teamRows.map((t) => (
            <div key={t.team} className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3 tabular-nums">
              <p className="text-xs font-semibold text-slate-900">ทีม {t.team}</p>
              <p className="mt-1 text-xs text-slate-600">
                {formatThb(t.actual)} / {formatThb(t.target)} ({t.attainmentPct}%)
              </p>
              <p className={`text-xs font-medium ${t.gap < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {gapLabel(t.gap, t.target)}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full min-w-[760px] text-left text-xs tabular-nums">
            <thead className="bg-slate-50 text-[11px] text-slate-500">
              <tr>
                {['เซลส์', 'ทีม', 'เป้า (บาท)', 'ยอดจริง', 'Attainment', 'ส่วนต่าง', 'เลยกำหนด', 'คุณภาพ'].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {audit.repRows.map((r) => (
                <tr key={r.rep}>
                  <td className="px-3 py-2 font-semibold text-slate-900">
                    {r.rep}
                    {r.actual === 0 && r.rep !== UNASSIGNED_OWNER ? (
                      <span className="ml-1.5 rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-rose-700">
                        ยอด 0
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{r.team}</td>
                  <td className="px-3 py-2">
                    {r.rep === UNASSIGNED_OWNER ? (
                      <span className="text-slate-400">-</span>
                    ) : (
                      <>
                        <input
                          key={`${r.rep}-${r.target}`}
                          type="number"
                          min={0}
                          step={50000}
                          defaultValue={r.target}
                          aria-label={`เป้าของ ${r.rep}`}
                          onBlur={(e) => {
                            if (Number(e.target.value) !== r.target) commitTarget(r.rep, e.target.value);
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            // Enter also confirms the sample value as a real target.
                            if (unsetOwners.has(r.rep)) commitTarget(r.rep, e.currentTarget.value);
                            e.currentTarget.blur();
                          }}
                          className="h-8 w-32 rounded-lg border border-slate-200 bg-white px-2 text-xs tabular-nums focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                        {unsetOwners.has(r.rep) ? (
                          <span className="mt-1 block w-32 text-[10px] leading-snug text-amber-700">
                            เป้าตัวอย่าง ฿1.5M (ยังไม่ตั้งเป้าจริง)
                          </span>
                        ) : null}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2 text-slate-800">{formatThb(r.actual)}</td>
                  <td className="px-3 py-2 text-slate-800">{r.target > 0 ? `${r.attainmentPct}%` : '-'}</td>
                  <td className={`px-3 py-2 font-medium ${r.gap < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {gapLabel(r.gap, r.target)}
                  </td>
                  <td className="px-3 py-2 text-slate-800">{r.overdueCount}</td>
                  <td className="px-3 py-2">
                    {r.openDealsCount > 0 ? (
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${qualityPillClasses(r.qualityScore)}`}>
                        {r.qualityScore}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">ไม่มีดีลเปิด</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={AUDIT_CARD}>
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold text-[#09090B]">
            ร่างข้อความตามงานแยกรายคน (1:1 Manager Follow-Up)
          </h2>
          <HelpTip
            title="ร่างข้อความตามงาน"
            what="สร้างข้อความสำหรับคนที่ยังไม่ถึงเป้า ระบุยอดขาด ดีลเลยกำหนด และดีลที่ควรเร่ง"
            when="ใช้ส่งตามงานรายคนก่อนหรือหลังคุย 1:1"
            result="คัดลอกข้อความไปวางใน LINE หรืออีเมลเอง ระบบไม่ส่งให้อัตโนมัติ"
          />
        </div>
        {audit.repFollowUpDrafts.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">ไม่มีเซลส์ที่ต่ำกว่าเป้า จึงไม่มีร่างข้อความ</p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {audit.repFollowUpDrafts.map((d) => (
              <div key={d.rep} className="min-w-0 rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{d.rep}</p>
                    {unsetOwners.has(d.rep) ? (
                      <p className="text-[10px] text-amber-700">
                        เป้าตัวอย่าง ฿1.5M (ยังไม่ตั้งเป้าจริง) ตรวจก่อนส่ง
                      </p>
                    ) : null}
                  </div>
                  {copyButton(`draft-${d.rep}`, d.message)}
                </div>
                <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-slate-700 tabular-nums">
                  {d.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={AUDIT_CARD}>
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold text-[#09090B]">
            ร่างคำตอบลูกค้าขอส่วนลด (3 สไตล์: แถมของ / ปรับเงื่อนไข / ปรับขอบเขต)
          </h2>
          <HelpTip
            title="คำตอบเรื่องส่วนลด"
            what="ค้นดีลเปิดที่บันทึกหรือข้อโต้แย้งมีคำเกี่ยวกับราคาและส่วนลด แล้วเตรียมสคริปต์ 3 แบบ (Smart Template)"
            when="ใช้เมื่อเซลส์ถามว่าจะตอบลูกค้าที่ต่อราคาอย่างไร"
            result="เลือกดีลเพื่อใส่ชื่อบริษัทในสคริปต์ ตรวจคำที่จับได้และเติมช่องในวงเล็บก้ามปูก่อนส่ง"
          />
        </div>
        {audit.discountRequests.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            ยังไม่พบดีลเปิดที่มีประเด็นราคา/ส่วนลด ใช้สคริปต์ด้านล่างเป็นแม่แบบได้
          </p>
        ) : (
          <div className="mt-3 space-y-1.5">
            {audit.discountRequests.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={activeDiscount?.id === r.id}
                onClick={() => setDiscountDealId(r.id)}
                className={`block w-full rounded-xl border px-3 py-2 text-left text-xs tabular-nums ${
                  activeDiscount?.id === r.id
                    ? 'border-[#1D4ED8] bg-blue-50/60'
                    : 'border-slate-200 bg-white hover:border-blue-300'
                }`}
              >
                <span className="font-semibold text-slate-900">{r.company}</span>
                <span className="text-slate-500">
                  {' '}· {formatThb(r.value)} · นัดถัดไป {r.closeDate || '-'}
                </span>
                <span className="mt-0.5 block text-slate-600">{r.note}</span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
          {audit.discountReplyStyles.map((style) => {
            const text = style.template.replaceAll(
              '{company}',
              activeDiscount?.company ?? '[ชื่อบริษัท]'
            );
            return (
              <div key={style.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">{style.title}</p>
                  <p className="text-[11px] text-slate-500">{style.subtitle}</p>
                </div>
                <p className="flex-1 text-xs leading-relaxed text-slate-700">{text}</p>
                <div>{copyButton(`discount-${style.id}`, text)}</div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function PipelineCrmPage() {
  const router = useRouter();
  const {
    deals,
    crmDrafts,
    applyCrmDraft,
    dismissCrmDraft,
    persona,
    activePreset,
    upsertDeal,
    updateDeal,
    moveDealStage,
    logActivity,
    markDealContacted,
    importCsvDeals,
    setRematchContext,
  } = useSalesOS();

  const [pageMode, setPageMode] = useState<'audit' | 'crm'>('audit');
  // Held here so an imported file survives switching between the two views.
  const [auditCsv, setAuditCsv] = useState<AuditCsv | null>(null);
  const [viewMode, setViewMode] = useState<CrmViewMode>('table');
  const [viewModeReady, setViewModeReady] = useState(false);
  const [tempFilter, setTempFilter] = useState<LeadTemp | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [pendingLossDealId, setPendingLossDealId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pdpaExportNotice, setPdpaExportNotice] = useState<string | null>(null);

  // Deal Intelligence Drawer state
  const [intelDealId, setIntelDealId] = useState<string | null>(null);
  const [intelTab, setIntelTab] = useState<IntelligenceTab>('meddic');
  const [followUpMode, setFollowUpMode] =
    useState<FollowUpMode>('stalled_quote');
  const [copiedFollowUp, setCopiedFollowUp] = useState(false);
  const [newStakeholderName, setNewStakeholderName] = useState('');
  const [newStakeholderRole, setNewStakeholderRole] =
    useState<StakeholderRole>('owner');
  const [newStakeholderStance, setNewStakeholderStance] =
    useState<StakeholderStance>('neutral');

  // Inline Kanban drag state
  const [draggingDealId, setDraggingDealId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DealStage | null>(null);

  // Quick Add Deal Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newValue, setNewValue] = useState(String(activePreset.defaultDealValue));
  const [newTemp, setNewTemp] = useState<LeadTemp>('warm');

  // Stage 1-2 Cold Email Sequence Modal state
  const [showColdEmailModal, setShowColdEmailModal] = useState(false);
  const [emailDealId, setEmailDealId] = useState<string>(deals[0]?.id ?? '');
  const [copiedEmailIdx, setCopiedEmailIdx] = useState<number | 'all' | null>(
    null
  );

  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Hydrate persisted Table | Kanban view mode from sessionStorage client-side only
  useEffect(() => {
    const saved = safeGet('session', CRM_VIEW_MODE_SESSION_KEY);
    if (saved === 'kanban' || saved === 'table') {
      setViewMode(saved);
    }
    setViewModeReady(true);
  }, []);

  useEffect(() => {
    if (!viewModeReady) return;
    safeSet('session', CRM_VIEW_MODE_SESSION_KEY, viewMode);
  }, [viewMode, viewModeReady]);

  useEffect(() => {
    if (!showColdEmailModal && !showAddModal && !intelDealId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowColdEmailModal(false);
        setShowAddModal(false);
        setIntelDealId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showColdEmailModal, showAddModal, intelDealId]);

  // ?dealId= is applied once per URL value, so later edits or syncs keep the user's selection.
  const [dealParam, setDealParam] = useState<string | null>(null);
  const appliedDealParamRef = useRef<string | null>(null);
  const dealsRef = useRef(deals);
  dealsRef.current = deals;

  const openDeal = useCallback((dealId: string) => {
    if (!dealsRef.current.some((d) => d.id === dealId)) return false;
    setSelectedDealId(dealId);
    setPageMode('crm');
    return true;
  }, []);

  useEffect(() => {
    if (!dealParam) {
      appliedDealParamRef.current = null;
      return;
    }
    if (appliedDealParamRef.current === dealParam) return;
    if (openDeal(dealParam)) appliedDealParamRef.current = dealParam;
  }, [dealParam, deals, openDeal]);

  // Explicit requests always open, even when the URL already holds that dealId.
  useEffect(() => {
    const onOpenDeal = (e: Event) => {
      const detail: unknown = (e as CustomEvent<unknown>).detail;
      const id =
        typeof detail === 'string'
          ? detail
          : (detail as { dealId?: unknown } | null)?.dealId;
      if (typeof id === 'string') openDeal(id);
    };
    window.addEventListener('cso:open-deal', onOpenDeal);
    return () => {
      window.removeEventListener('cso:open-deal', onOpenDeal);
    };
  }, [openDeal]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const pendingDraftSummary = useMemo(
    () => summarizePendingCrmDrafts(crmDrafts, deals),
    [crmDrafts, deals]
  );

  const selectedDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === selectedDealId) ?? null,
    [deals, selectedDealId]
  );

  const intelDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === intelDealId) ?? null,
    [deals, intelDealId]
  );

  const intelHealth = useMemo(
    () => (intelDeal ? computeDealHealthScore(intelDeal) : null),
    [intelDeal]
  );

  const intelFollowUpScript = useMemo(
    () =>
      intelDeal ? generateThaiFollowUpScripts(intelDeal, followUpMode) : null,
    [intelDeal, followUpMode]
  );

  const intelFlowPacket = useMemo(
    () => (intelDeal ? buildFlowAccountHandoffPacket(intelDeal) : null),
    [intelDeal]
  );

  const dealHealthById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeDealHealthScore>>();
    for (const d of deals) {
      map.set(d.id, computeDealHealthScore(d));
    }
    return map;
  }, [deals]);

  const selectedDealDrafts = useMemo(() => {
    if (!selectedDeal) return [];
    const items = crmDrafts.filter((d) => d.dealId === selectedDeal.id);
    return [...items].sort((a, b) => {
      if (a.status === 'draft' && b.status !== 'draft') return -1;
      if (a.status !== 'draft' && b.status === 'draft') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [crmDrafts, selectedDeal]);

  const pendingLossDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === pendingLossDealId) ?? null,
    [deals, pendingLossDealId]
  );

  const emailTargetDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === emailDealId) ?? deals[0] ?? null,
    [deals, emailDealId]
  );

  const coldEmailSequence = useMemo(
    () =>
      buildColdEmailSequence(
        emailTargetDeal?.company ?? 'บริษัทลูกค้าเป้าหมาย',
        emailTargetDeal?.contactName ?? 'คุณผู้บริหาร',
        emailTargetDeal?.painPoints[0] ?? activePreset.coldEmail.hookPainFallback,
        persona,
        activePreset
      ),
    [emailTargetDeal, persona, activePreset]
  );

  const counts = useMemo(
    () => ({
      all: deals.length,
      hot: deals.filter((d) => d.temp === 'hot').length,
      warm: deals.filter((d) => d.temp === 'warm').length,
      cold: deals.filter((d) => d.temp === 'cold').length,
    }),
    [deals]
  );

  const filteredDeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deals.filter((deal) => {
      if (tempFilter !== 'all' && deal.temp !== tempFilter) return false;
      if (!q) return true;
      return (
        deal.company.toLowerCase().includes(q) ||
        deal.contactName.toLowerCase().includes(q) ||
        deal.owner.toLowerCase().includes(q) ||
        deal.source.toLowerCase().includes(q)
      );
    });
  }, [deals, tempFilter, query]);

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const copyTextSafe = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  }, []);

  const handleRequestStageChange = useCallback(
    (deal: Deal, targetStage: DealStage) => {
      if (targetStage === deal.stage) return;
      if (targetStage === 'lost') {
        setPendingLossDealId(deal.id);
        return;
      }
      const ok = moveDealStage(deal.id, targetStage);
      if (ok) {
        showToast(
          `ย้ายดีล ${deal.company} ไปขั้นตอน "${STAGE_LABELS[targetStage]}" แล้ว`
        );
      }
    },
    [moveDealStage, showToast]
  );

  const handleConfirmLoss = useCallback(
    (reason: LossReason, note: string) => {
      if (!pendingLossDeal) return;
      const ok = moveDealStage(pendingLossDeal.id, 'lost', {
        reason,
        note: note || undefined,
      });
      setPendingLossDealId(null);
      if (ok) {
        showToast(
          `บันทึกหลุดดีล ${pendingLossDeal.company} (${LOSS_REASON_LABELS[reason]}) แล้ว`
        );
      }
    },
    [moveDealStage, pendingLossDeal, showToast]
  );

  const handleCancelLoss = useCallback(() => {
    setPendingLossDealId(null);
  }, []);

  const handleDownloadCsvTemplate = () => {
    const csv = buildCsvTemplate(activePreset.defaultDealValue);
    downloadTextFile(
      'crystal-sales-os-crm-template.csv',
      csv,
      'text/csv;charset=utf-8'
    );
    showToast('ดาวน์โหลดไฟล์เทมเพลต CSV เรียบร้อยแล้ว');
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importCsvDeals(text);
    showToast(
      res.errors > 0
        ? `นำเข้า ${res.added} ดีลสำเร็จ (ข้าม ${res.errors} แถวที่ไม่มีชื่อบริษัท)`
        : `นำเข้า ${res.added} ดีลจากไฟล์ CSV เรียบร้อยแล้ว`
    );
    e.target.value = '';
  };

  const handleExportCsv = () => {
    const scopeDeals =
      tempFilter === 'all' ? deals : deals.filter((d) => d.temp === tempFilter);
    const excludedCount = scopeDeals.filter((d) => d.doNotContact === true).length;
    const permittedDeals = scopeDeals.filter((d) => d.doNotContact !== true);
    const csv = buildPdpaSafeMktCsv(permittedDeals);
    downloadTextFile(
      `pipeline-crm-${tempFilter}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    if (excludedCount > 0) {
      const msg = `ส่งออก ${permittedDeals.length} ดีลแล้ว (ตัดออก ${excludedCount} ดีลตามสิทธิ์ PDPA ห้ามส่งการตลาด)`;
      setPdpaExportNotice(msg);
      showToast(msg);
    } else {
      setPdpaExportNotice(null);
      showToast(`ส่งออกข้อมูล ${permittedDeals.length} ดีลเป็นไฟล์ CSV แล้ว`);
    }
  };

  const openIntelligenceDrawer = useCallback(
    (dealId: string, tab: IntelligenceTab = 'meddic') => {
      setSelectedDealId(null);
      setIntelDealId(dealId);
      setIntelTab(tab);
      setCopiedFollowUp(false);
    },
    []
  );

  const handleToggleMeddic = useCallback(
    (deal: Deal, key: keyof MeddicFlags) => {
      const current: MeddicFlags = { ...EMPTY_MEDDIC, ...(deal.meddic ?? {}) };
      updateDeal(deal.id, {
        meddic: { ...current, [key]: !current[key] },
      });
    },
    [updateDeal]
  );

  const handleAddStakeholder = useCallback(
    (e: React.FormEvent, deal: Deal) => {
      e.preventDefault();
      const trimmed = newStakeholderName.trim();
      if (!trimmed) return;
      const existing = Array.isArray(deal.stakeholders) ? deal.stakeholders : [];
      const created: BuyingStakeholder = {
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        role: newStakeholderRole,
        stance: newStakeholderStance,
      };
      updateDeal(deal.id, { stakeholders: [...existing, created] });
      setNewStakeholderName('');
      setNewStakeholderRole('owner');
      setNewStakeholderStance('neutral');
      showToast(`เพิ่มผู้เกี่ยวข้อง "${trimmed}" แล้ว`);
    },
    [
      newStakeholderName,
      newStakeholderRole,
      newStakeholderStance,
      updateDeal,
      showToast,
    ]
  );

  const handleRemoveStakeholder = useCallback(
    (deal: Deal, stakeholderId: string) => {
      const existing = Array.isArray(deal.stakeholders) ? deal.stakeholders : [];
      updateDeal(deal.id, {
        stakeholders: existing.filter((s) => s.id !== stakeholderId),
      });
    },
    [updateDeal]
  );

  const handleCopyFollowUpScript = useCallback(
    async (text: string) => {
      await copyTextSafe(text);
      setCopiedFollowUp(true);
      showToast('คัดลอกข้อความติดตามสำหรับ LINE เรียบร้อยแล้ว');
      window.setTimeout(() => setCopiedFollowUp(false), 1800);
    },
    [copyTextSafe, showToast]
  );

  const handleDownloadFlowAccountJson = useCallback(
    (deal: Deal) => {
      const packet = buildFlowAccountHandoffPacket(deal);
      const safeName = deal.id.replace(/[^a-zA-Z0-9_-]/g, '');
      downloadTextFile(
        `flowaccount-handoff-${safeName || 'deal'}.json`,
        JSON.stringify(packet, null, 2),
        'application/json;charset=utf-8'
      );
      showToast(`ดาวน์โหลด FlowAccount Hand-Off JSON ของ ${deal.company} แล้ว`);
    },
    [showToast]
  );

  const handleKanbanDropOnStage = useCallback(
    (e: React.DragEvent, targetStage: DealStage) => {
      e.preventDefault();
      const dealId = e.dataTransfer.getData('text/plain') || draggingDealId;
      setDraggingDealId(null);
      setDropTarget(null);
      if (!dealId) return;
      const found = filteredDeals.find((d) => d.id === dealId);
      if (!found || found.stage === targetStage) return;
      handleRequestStageChange(found, targetStage);
    },
    [draggingDealId, filteredDeals, handleRequestStageChange]
  );

  const handleCopyColdEmail = async (idx: number | 'all') => {
    const text =
      idx === 'all'
        ? coldEmailSequence
            .map((e) => `[${e.step}]\nSubject: ${e.subject}\n\n${e.body}`)
            .join('\n\n---\n\n')
        : `Subject: ${coldEmailSequence[idx].subject}\n\n${coldEmailSequence[idx].body}`;
    await copyTextSafe(text);
    setCopiedEmailIdx(idx);
    window.setTimeout(() => setCopiedEmailIdx(null), 1800);
  };

  const handleSendToRolePlay = useCallback(
    (deal: Deal) => {
      const roleLower = deal.contactRole.toLowerCase();
      const buyerLevel =
        roleLower.includes('director') ||
        roleLower.includes('owner') ||
        roleLower.includes('md')
          ? 'c_level'
          : roleLower.includes('purchasing')
          ? 'procurement'
          : roleLower.includes('manager') ||
            roleLower.includes('head') ||
            roleLower.includes('vp')
          ? 'manager'
          : 'staff';

      setRematchContext({
        dealId: deal.id,
        company: deal.company,
        contactName: deal.contactName,
        buyerLevel,
        scenario: deal.preMeetingBrief,
        objectionToPractice: deal.objection,
        source: 'crm',
      });
      router.push('/roleplay');
    },
    [router, setRematchContext]
  );

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim()) return;
    const created = upsertDeal({
      company: newCompany,
      contactName: newContact || 'ผู้ติดต่อหลัก',
      contactRole: newRole || 'Decision Maker',
      value: Number(newValue) || activePreset.defaultDealValue || 180000,
      temp: newTemp,
      stage: 'new',
      source: 'Manual Entry',
    });
    setShowAddModal(false);
    setNewCompany('');
    setNewContact('');
    setNewRole('');
    setNewValue(String(activePreset.defaultDealValue));
    setSelectedDealId(created.id);
    showToast(`เพิ่มดีล ${created.company} เข้า Pipeline แล้ว`);
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-24">
      {/* Top mode switcher: Manager Audit (default) | CRM */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="เลือกมุมมองหน้า Pipeline"
          className="inline-flex max-w-full flex-wrap rounded-xl border border-slate-200/80 bg-slate-50/70 p-1"
        >
          {(
            [
              { id: 'audit', label: 'ประเมินคุณภาพเซลส์จาก Pipeline (Manager Audit)' },
              { id: 'crm', label: 'ตารางดีล & Google Sheet Sync (CRM)' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={pageMode === m.id}
              onClick={() => setPageMode(m.id)}
              className={`rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                pageMode === m.id
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-[#09090B]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <HelpTip
          title="สลับมุมมองผู้จัดการและ CRM"
          what="Manager Audit ประเมินยอดและคุณภาพ Pipeline รายคน ส่วน CRM คือตารางดีล Kanban MEDDIC และ Google Sheet Sync"
          when="ใช้ Manager Audit ตอนติดตามทีม ใช้ CRM ตอนแก้ข้อมูลดีล"
          result="สลับหน้าจอโดยไม่เปลี่ยนข้อมูลดีล และการซิงก์สดที่เปิดไว้ยังทำงานต่อ"
        />
      </div>

      <Suspense fallback={null}>
        <DealParamWatcher onParam={setDealParam} />
      </Suspense>

      {pageMode === 'audit' ? (
        <ManagerAuditView csv={auditCsv} setCsv={setAuditCsv} />
      ) : null}

      {/* A5: Companion vs Native Google Sheet CRM (stays mounted so live sync keeps running) */}
      <div className={pageMode === 'crm' ? '' : 'hidden'}>
        <CrmModePanel />
      </div>

      {pageMode === 'crm' ? (
        <>

      {/* Studio Filter & Action Toolbar */}
      <div className="w-full max-w-full min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {/* Row 1: Status Filter + View Toggle | Search + Primary Add Deal */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Temp Filter Tabs + View Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex max-w-full flex-wrap items-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-1">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด', count: counts.all },
                  { id: 'hot', label: 'Hot', count: counts.hot },
                  { id: 'warm', label: 'Warm', count: counts.warm },
                  { id: 'cold', label: 'Cold', count: counts.cold },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTempFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    tempFilter === tab.id
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
                      tempFilter === tab.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Table | Kanban View Toggle */}
            <div className="inline-flex items-center gap-1.5">
              <div
                role="group"
                aria-label="สลับมุมมองตารางและ Kanban"
                className="inline-flex items-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-1"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'table'}
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'table'
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ตาราง
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'kanban'}
                  onClick={() => setViewMode('kanban')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'kanban'
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Kanban className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Kanban
                </button>
              </div>
              <HelpTip
                title="มุมมองตารางและ Kanban"
                what="สลับดูรายการดีลแบบตารางสรุปหรือแบบบอร์ด Kanban 5 คอลัมน์ตามขั้นตอนการขาย"
                when="ใช้ Kanban เพื่อเห็นภาพรวมดีลค้างในแต่ละขั้นและย้ายขั้นได้ทันทีจากในการ์ด"
                result="ระบบจำมุมมองที่เลือกไว้ตลอดเซสชันนี้โดยไม่กระทบข้อมูลดีล"
              />
            </div>
          </div>

          {/* Search + Primary CTA */}
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <div className="relative min-w-0 flex-1 sm:w-64 xl:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาบริษัท, ผู้ติดต่อ..."
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-slate-50/50 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setNewValue(String(activePreset.defaultDealValue));
                setShowAddModal(true);
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              เพิ่มดีล
            </button>
          </div>
        </div>

        {/* Row 2: Secondary CSV Tools & Cold Email Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Download
                  className="h-3.5 w-3.5 text-[#1D4ED8]"
                  strokeWidth={1.75}
                />
                เทมเพลต CSV
              </button>
              <HelpTip
                title="ดาวน์โหลดไฟล์เทมเพลต CSV"
                what="ดาวน์โหลดไฟล์ตัวอย่างที่มีหัวคอลัมน์ตรงกับระบบนำเข้า (Company, ContactName, Role, Phone, Email, LeadTemp, Stage, ValueTHB, Owner, Source)"
                when="ใช้ก่อนกรอกรายชื่อลูกค้าชุดใหม่ใน Excel หรือ Google Sheets เพื่อนำเข้าสู่ CRM"
                result="ได้ไฟล์ .csv พร้อมแถวตัวอย่างภาษาไทย 2 รายการเพื่อกรอกและกด นำเข้า CSV ได้ทันที"
              />
            </div>

            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
              นำเข้า CSV
            </button>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Download
                  className="h-3.5 w-3.5 text-slate-500"
                  strokeWidth={1.75}
                />
                Export MKT CSV
              </button>
              <HelpTip
                title="ส่งออก MKT CSV (คัดกรอง PDPA อัตโนมัติ)"
                what="ส่งออกรายชื่อลูกค้าตามตัวกรอง Temp โดยระบบตัดดีลที่เปิดสถานะ ห้ามส่งการตลาด (PDPA doNotContact) ออกอัตโนมัติ"
                when="ใช้ก่อนนำรายชื่อไปอัปโหลดสร้าง Audience หรือส่งแคมเปญการตลาด"
                result="ได้ไฟล์ CSV ที่ปลอดภัยตามข้อกำหนด PDPA พร้อมแจ้งจำนวนดีลที่ถูกคัดออก"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!emailDealId && deals[0]) setEmailDealId(deals[0].id);
                setShowColdEmailModal(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200/80 bg-[#EFF4FF] px-3 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100/80"
            >
              <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
              Cold Email
            </button>

            <HelpTip
              title="แถบจัดการ Pipeline CRM"
              what="ค้นหา กรองระดับลูกค้า สลับตาราง/Kanban นำเข้า-ส่งออก CSV สร้าง Cold Email และเพิ่มดีลใหม่"
              when="ใช้บริหาร Pipeline ประจำวันและตรวจสอบดีลที่ค้างเกิน 7 หรือ 14 วัน"
              result="คลิกที่ดีลเพื่อเปิด Slide-Over แก้ไขข้อมูล คัดกรอง BANT และส่งข้อความติดตามดีลที่เงียบ"
            />
          </div>
        </div>
      </div>

      {/* A5 Auto-CRM Pending Drafts Banner (Crystal Blue) */}
      {pendingDraftSummary.pendingCount > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-blue-200/80 bg-[#EFF4FF] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <AgentBadge agent="A5" />
            <StateBadge
              state="draft"
              label={`รอตรวจสอบ ${pendingDraftSummary.pendingCount} ร่าง`}
            />
            <span className="font-medium text-slate-900">
              มีร่างอัปเดต CRM จากบันทึกประชุม A4 รออนุมัติ
              {pendingDraftSummary.items[0]
                ? ` (เช่น ${pendingDraftSummary.items[0].companyName})`
                : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const firstItem = pendingDraftSummary.items[0];
              if (firstItem) {
                setSelectedDealId(firstItem.draft.dealId);
              }
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 sm:self-auto"
          >
            เปิดร่าง A5 รออนุมัติ ({pendingDraftSummary.pendingCount})
          </button>
        </div>
      ) : null}

      {/* Transient Confirmation Banner */}
      {statusMessage ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-2.5 text-xs font-medium text-blue-800"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-blue-600"
            strokeWidth={1.75}
          />
          {statusMessage}
        </div>
      ) : null}

      {/* PDPA Export Suppression Notice */}
      {pdpaExportNotice ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/90 bg-amber-50/80 px-4 py-2.5 text-xs font-medium text-amber-900"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-amber-600"
              strokeWidth={1.75}
            />
            <span>{pdpaExportNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setPdpaExportNotice(null)}
            aria-label="ปิดการแจ้งเตือน PDPA"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      ) : null}

      {/* Main Content: Table (md+) / Card List (<md) OR Kanban */}
      {viewMode === 'kanban' ? (
        <div
          className="w-full max-w-full min-w-0 overflow-hidden"
          style={{ contain: 'layout paint' }}
        >
          <div className="w-full max-w-full overflow-x-auto overscroll-x-contain snap-x snap-mandatory pb-2">
            <div className="flex gap-3.5 pr-1">
              {KANBAN_COLUMNS.map((col) => {
                const colDeals = filteredDeals.filter((d) =>
                  col.stages.includes(d.stage)
                );
                const colValue =
                  col.id === 'closed'
                    ? colDeals
                        .filter((d) => d.stage === 'won')
                        .reduce(
                          (sum, d) =>
                            sum + (Number.isFinite(d.value) ? d.value : 0),
                          0
                        )
                    : colDeals.reduce(
                        (sum, d) =>
                          sum + (Number.isFinite(d.value) ? d.value : 0),
                        0
                      );
                const wonCount =
                  col.id === 'closed'
                    ? colDeals.filter((d) => d.stage === 'won').length
                    : 0;
                const lostCount =
                  col.id === 'closed'
                    ? colDeals.filter((d) => d.stage === 'lost').length
                    : 0;
                const isSingleTargetHighlighted =
                  col.id !== 'closed' && dropTarget === col.defaultDropStage;

                return (
                  <section
                    key={col.id}
                    aria-label={`คอลัมน์ ${col.title}`}
                    onDragOver={(e) => {
                      if (col.id === 'closed') return;
                      e.preventDefault();
                      setDropTarget(col.defaultDropStage);
                    }}
                    onDragLeave={() => {
                      if (
                        col.id !== 'closed' &&
                        dropTarget === col.defaultDropStage
                      ) {
                        setDropTarget(null);
                      }
                    }}
                    onDrop={(e) => {
                      if (col.id === 'closed') return;
                      handleKanbanDropOnStage(e, col.defaultDropStage);
                    }}
                    className={`flex w-[288px] shrink-0 snap-start flex-col rounded-2xl border bg-slate-50/70 transition-colors ${
                      isSingleTargetHighlighted
                        ? 'border-blue-400 bg-blue-50/40'
                        : 'border-slate-200/80'
                    }`}
                  >
                    <div className="border-b border-slate-200/70 bg-white/90 px-3.5 py-3 first:rounded-t-2xl">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-xs font-semibold text-slate-900">
                          {col.title}
                        </h3>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                          {colDeals.length}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {col.id === 'closed'
                            ? `ชนะ ${wonCount} · หลุด ${lostCount}`
                            : 'มูลค่ารวม'}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {formatCompactThb(colValue)}
                        </span>
                      </div>
                    </div>

                    {col.id === 'closed' && draggingDealId ? (
                      <div className="grid grid-cols-2 gap-2 px-2.5 pt-2.5">
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDropTarget('won');
                          }}
                          onDragLeave={() => {
                            if (dropTarget === 'won') setDropTarget(null);
                          }}
                          onDrop={(e) => handleKanbanDropOnStage(e, 'won')}
                          className={`rounded-xl border border-dashed px-2 py-2.5 text-center text-[11px] font-semibold transition-colors ${
                            dropTarget === 'won'
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                              : 'border-emerald-300 bg-white text-emerald-700'
                          }`}
                        >
                          วางเพื่อปิดการขาย (Won)
                        </div>
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDropTarget('lost');
                          }}
                          onDragLeave={() => {
                            if (dropTarget === 'lost') setDropTarget(null);
                          }}
                          onDrop={(e) => handleKanbanDropOnStage(e, 'lost')}
                          className={`rounded-xl border border-dashed px-2 py-2.5 text-center text-[11px] font-semibold transition-colors ${
                            dropTarget === 'lost'
                              ? 'border-rose-500 bg-rose-50 text-rose-800'
                              : 'border-rose-300 bg-white text-rose-700'
                          }`}
                        >
                          วางเพื่อหลุดดีล (Lost)
                        </div>
                      </div>
                    ) : null}

                    <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                      {colDeals.length === 0 ? (
                        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200/90 px-3 py-8 text-center text-[11px] text-slate-400">
                          ยังไม่มีดีลในขั้นนี้
                        </div>
                      ) : (
                        colDeals.map((deal) => {
                          const tempInfo = TEMP_META[deal.temp];
                          const isSelected = deal.id === selectedDealId;
                          const isIntelOpen = deal.id === intelDealId;
                          const health =
                            dealHealthById.get(deal.id) ??
                            computeDealHealthScore(deal);
                          return (
                            <article
                              key={deal.id}
                              draggable
                              onDragStart={(e) => {
                                setDraggingDealId(deal.id);
                                e.dataTransfer.setData('text/plain', deal.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggingDealId(null);
                                setDropTarget(null);
                              }}
                              onClick={() => setSelectedDealId(deal.id)}
                              className={`cursor-pointer rounded-xl border bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-blue-300 ${
                                isSelected || isIntelOpen
                                  ? 'border-blue-500 ring-2 ring-blue-500/15'
                                  : 'border-slate-200/90'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <p className="truncate text-xs font-semibold text-slate-900">
                                      {deal.company}
                                    </p>
                                    {deal.doNotContact ? (
                                      <span
                                        title="PDPA: ห้ามส่งการตลาด"
                                        className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1 py-0.5 text-[9.5px] font-semibold text-amber-800"
                                      >
                                        PDPA
                                      </span>
                                    ) : null}
                                  </div>
                                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                    {deal.contactName}
                                  </p>
                                </div>
                                <GripVertical
                                  className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-slate-300 md:block"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              </div>

                              <div className="mt-2.5 flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900 tabular-nums">
                                  {formatThb(deal.value)}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    title={health.riskLabel}
                                    className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${getScoreBadgeClasses(
                                      deal,
                                      health.score
                                    )}`}
                                  >
                                    {health.score}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${tempInfo.badge}`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                                    />
                                    {tempInfo.label}
                                  </span>
                                </div>
                              </div>

                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {deal.stage === 'won' ? (
                                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    {STAGE_LABELS.won}
                                  </span>
                                ) : null}
                                {deal.stage === 'lost' ? (
                                  <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                    {deal.lossReason
                                      ? `หลุดดีล · ${LOSS_REASON_LABELS[deal.lossReason]}`
                                      : STAGE_LABELS.lost}
                                  </span>
                                ) : null}
                                <DealAgingBadge deal={deal} />
                              </div>

                              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                                <span className="text-[11px] text-slate-500 tabular-nums">
                                  นัด: {formatThaiDate(deal.nextFollowUpDate)}
                                </span>
                                <BantPills bant={deal.bant} />
                              </div>

                              <div
                                className="mt-2.5 flex items-center gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <label
                                  className="sr-only"
                                  htmlFor={`stage-${deal.id}`}
                                >
                                  ย้ายขั้นตอนดีล {deal.company}
                                </label>
                                <select
                                  id={`stage-${deal.id}`}
                                  value={deal.stage}
                                  onChange={(e) => {
                                    const nextStage = e.target.value as DealStage;
                                    if (nextStage === deal.stage) return;
                                    handleRequestStageChange(deal, nextStage);
                                  }}
                                  className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-2 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                                >
                                  {ALL_STAGES.map((st) => (
                                    <option key={st} value={st}>
                                      ขั้น: {STAGE_LABELS[st]}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openIntelligenceDrawer(deal.id)
                                  }
                                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-blue-200/80 bg-[#EFF4FF] px-2 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100/80"
                                >
                                  <Sparkles
                                    className="h-3 w-3"
                                    strokeWidth={1.75}
                                  />
                                  MEDDIC / ติดตาม
                                </button>
                              </div>
                            </article>
                          );
                        })
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Data Table (md+) */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                    <th className="px-5 py-3.5">บริษัท / ผู้ติดต่อ</th>
                    <th className="px-3 py-3.5">ขั้นตอน</th>
                    <th className="px-3 py-3.5 text-right">มูลค่า</th>
                    <th className="px-3 py-3.5 text-center">CRM Score</th>
                    <th className="px-3 py-3.5">Temp</th>
                    <th className="px-3 py-3.5">ติดตามถัดไป</th>
                    <th className="px-3 py-3.5">อายุดีล / BANT</th>
                    <th className="px-5 py-3.5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredDeals.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-slate-700">
                          ไม่พบดีลที่ตรงกับเงื่อนไข
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะด้านบน
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredDeals.map((deal) => {
                      const tempInfo = TEMP_META[deal.temp];
                      const isSelected = deal.id === selectedDealId;
                      const isIntelOpen = deal.id === intelDealId;
                      const dealPendingDrafts =
                        pendingDraftSummary.byDealId.get(deal.id) ?? [];
                      const health =
                        dealHealthById.get(deal.id) ??
                        computeDealHealthScore(deal);
                      return (
                        <tr
                          key={deal.id}
                          onClick={() => setSelectedDealId(deal.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected || isIntelOpen
                              ? 'bg-blue-50/50'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="max-w-[220px] truncate font-medium text-slate-900">
                                {deal.company}
                              </p>
                              {dealPendingDrafts.length > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-[#EFF4FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#1D4ED8]">
                                  A5 Draft ({dealPendingDrafts.length})
                                </span>
                              ) : null}
                              {deal.doNotContact ? (
                                <span
                                  title="PDPA: ห้ามส่งการตลาด"
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                                >
                                  <ShieldAlert
                                    className="h-2.5 w-2.5"
                                    strokeWidth={2}
                                  />
                                  ห้าม MKT
                                </span>
                              ) : null}
                            </div>
                            <p className="max-w-[240px] truncate text-xs text-slate-500">
                              {deal.contactName} · {deal.owner}
                            </p>
                          </td>
                          <td className="px-3 py-3.5 text-xs">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 font-medium ${
                                deal.stage === 'won'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : deal.stage === 'lost'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {STAGE_LABELS[deal.stage]}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                            {formatThb(deal.value)}
                          </td>
                          <td className="px-3 py-3.5 text-center">
                            <span
                              title={health.riskLabel}
                              className={`inline-flex min-w-[44px] items-center justify-center rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${getScoreBadgeClasses(
                                deal,
                                health.score
                              )}`}
                            >
                              {health.score}
                            </span>
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tempInfo.badge}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                              />
                              {tempInfo.label}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-xs tabular-nums">
                            <span
                              className={
                                deal.isOverdue &&
                                deal.stage !== 'won' &&
                                deal.stage !== 'lost'
                                  ? 'font-semibold text-rose-600'
                                  : 'text-slate-600'
                              }
                            >
                              {formatThaiDate(deal.nextFollowUpDate)}
                            </span>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <DealAgingBadge deal={deal} />
                              <BantPills bant={deal.bant} />
                            </div>
                          </td>
                          <td
                            className="px-5 py-3.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openIntelligenceDrawer(deal.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200/80 bg-[#EFF4FF] px-2.5 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100/80"
                              >
                                <Sparkles
                                  className="h-3 w-3"
                                  strokeWidth={1.75}
                                />
                                MEDDIC / ติดตาม
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedDealId(deal.id)}
                                className="inline-flex h-7 items-center rounded-lg border border-slate-200/90 bg-white px-2 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                              >
                                แก้ไข
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Card List (<md, zero horizontal overflow at 390px) */}
          <div className="space-y-3 md:hidden">
            {filteredDeals.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  ไม่พบดีลที่ตรงกับเงื่อนไข
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะด้านบน
                </p>
              </div>
            ) : (
              filteredDeals.map((deal) => {
                const tempInfo = TEMP_META[deal.temp];
                const isSelected = deal.id === selectedDealId;
                const isIntelOpen = deal.id === intelDealId;
                const dealPendingDrafts =
                  pendingDraftSummary.byDealId.get(deal.id) ?? [];
                const health =
                  dealHealthById.get(deal.id) ?? computeDealHealthScore(deal);
                return (
                  <div
                    key={deal.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedDealId(deal.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDealId(deal.id);
                      }
                    }}
                    className={`block w-full cursor-pointer rounded-2xl border bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors ${
                      isSelected || isIntelOpen
                        ? 'border-blue-500 ring-2 ring-blue-500/15'
                        : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {deal.company}
                          </p>
                          {dealPendingDrafts.length > 0 ? (
                            <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200/80 bg-[#EFF4FF] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                              A5 Draft
                            </span>
                          ) : null}
                          {deal.doNotContact ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              <ShieldAlert
                                className="h-2.5 w-2.5"
                                strokeWidth={2}
                              />
                              ห้าม MKT
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {deal.contactName} · {deal.owner}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          title={health.riskLabel}
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${getScoreBadgeClasses(
                            deal,
                            health.score
                          )}`}
                        >
                          {health.score}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tempInfo.badge}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                          />
                          {tempInfo.label}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">
                        {formatThb(deal.value)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          deal.stage === 'won'
                            ? 'bg-emerald-50 text-emerald-700'
                            : deal.stage === 'lost'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {STAGE_LABELS[deal.stage]}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-500 tabular-nums">
                          นัด: {formatThaiDate(deal.nextFollowUpDate)}
                        </span>
                        <DealAgingBadge deal={deal} />
                      </div>
                      <BantPills bant={deal.bant} />
                    </div>

                    <div
                      className="mt-2.5 flex justify-end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openIntelligenceDrawer(deal.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200/80 bg-[#EFF4FF] px-3 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100/80"
                      >
                        <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                        MEDDIC / ติดตาม
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Deal Intelligence Drawer (MEDDIC, Buying Committee, Thai Follow-Up, FlowAccount) */}
      {intelDeal && intelHealth && intelFollowUpScript && intelFlowPacket ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[1px]"
            onClick={() => setIntelDealId(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Deal Intelligence: ${intelDeal.company}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[540px] flex-col border-l border-slate-200 bg-white shadow-2xl"
          >
            {/* Drawer Header (Obsidian Accent Bar + Crystal Blue Controls) */}
            <div className="border-b border-slate-200/80 bg-[#0F172A] px-5 py-4 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-blue-400/30 bg-blue-500/15 px-2 py-0.5 text-[10.5px] font-semibold tracking-wide text-blue-200 uppercase">
                      <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                      Deal Intelligence
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${getScoreBadgeClasses(
                        intelDeal,
                        intelHealth.score
                      )}`}
                    >
                      CRM Score {intelHealth.score}/100
                    </span>
                  </div>
                  <h2 className="mt-2 truncate text-base font-semibold text-white">
                    {intelDeal.company}
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-slate-300">
                    {intelDeal.contactName} · {STAGE_LABELS[intelDeal.stage]} ·{' '}
                    <span className="tabular-nums font-medium text-white">
                      {formatThb(intelDeal.value)}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <HelpTip
                    title="Deal Intelligence Drawer"
                    what="ศูนย์วิเคราะห์คุณภาพดีลแบบครบวงจร: เช็กลิสต์ MEDDIC, รายชื่อผู้มีอำนาจซื้อ, สคริปต์ติดตามแบบเกรงใจ และชุดข้อมูลส่งต่อบัญชี FlowAccount"
                    when="ใช้ก่อนเข้าพบลูกค้า เมื่อดีลค้างในขั้นเสนอราคา/เจรจา หรือก่อนส่งต่อฝ่ายบัญชีออกเอกสาร"
                    result="คะแนน CRM Score ปรับทันทีตามข้อมูลจริง และช่วยลดความเสี่ยงดีลหลุดจากการคุยคนเดียว"
                    className="!border-white/20 !bg-white/10 !text-slate-200 hover:!border-blue-300/60 hover:!bg-blue-500/20 hover:!text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setIntelDealId(null)}
                    aria-label="ปิดหน้าต่าง Deal Intelligence"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {/* Risk Summary */}
              {intelHealth.reasons.length > 0 ? (
                <div className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11.5px] leading-relaxed text-slate-200">
                  <span className="font-semibold text-white">
                    สถานะ: {intelHealth.riskLabel}
                  </span>{' '}
                  — {intelHealth.reasons.slice(0, 2).join(' · ')}
                </div>
              ) : null}
            </div>

            {/* 3 Tabs */}
            <div
              role="tablist"
              aria-label="แท็บ Deal Intelligence"
              className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/80 p-1.5"
            >
              {(
                [
                  {
                    id: 'meddic',
                    label: 'MEDDIC & ผู้มีอำนาจ',
                    icon: Users,
                  },
                  {
                    id: 'followup',
                    label: 'ติดตาม LINE/WA',
                    icon: MessageSquare,
                  },
                  {
                    id: 'accounting',
                    label: 'บัญชี FlowAccount',
                    icon: Receipt,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = intelTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setIntelTab(tab.id)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {intelTab === 'meddic' ? (
                <div className="space-y-6">
                  {/* MEDDIC 7 Checkboxes */}
                  {(() => {
                    const flags: MeddicFlags = {
                      ...EMPTY_MEDDIC,
                      ...(intelDeal.meddic ?? {}),
                    };
                    const doneCount = MEDDIC_KEYS.filter((k) => flags[k]).length;
                    const stakeholders = Array.isArray(intelDeal.stakeholders)
                      ? intelDeal.stakeholders
                      : [];
                    const isLateStage =
                      intelDeal.stage === 'proposal' ||
                      intelDeal.stage === 'negotiation';
                    const isSingleThreadedRisk =
                      isLateStage && stakeholders.length < 2;
                    const quoteVersion = Math.max(
                      1,
                      Math.round(intelDeal.quoteVersion ?? 1)
                    );

                    return (
                      <>
                        <section className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-xs font-semibold text-slate-900">
                                เช็กลิสต์ MEDDIC + True Champion
                              </h3>
                              <HelpTip
                                title="MEDDIC 7 ข้อ"
                                what="กรอบคัดกรองดีล B2B ระดับองค์กรเพื่อยืนยันความคุ้มค่า ผู้มีอำนาจงบ และขั้นตอนเอกสาร"
                                when="ติ๊กยืนยันเมื่อมีหลักฐานชัดเจนจากการคุยหรือเอกสารของลูกค้าเท่านั้น"
                                result="ช่วยเพิ่มความแม่นยำของคะแนน CRM Score และ Forecast"
                              />
                            </div>
                            <span className="rounded-full border border-blue-200/80 bg-[#EFF4FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                              ครบ {doneCount}/7 ข้อ
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {MEDDIC_KEYS.map((key) => {
                              const meta = MEDDIC_LABELS[key];
                              const checked = Boolean(flags[key]);
                              return (
                                <label
                                  key={key}
                                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                                    checked
                                      ? 'border-blue-200 bg-[#EFF4FF]/70'
                                      : 'border-slate-200/80 bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      handleToggleMeddic(intelDeal, key)
                                    }
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold ${
                                          checked
                                            ? 'bg-[#1D4ED8] text-white'
                                            : 'bg-slate-100 text-slate-600'
                                        }`}
                                      >
                                        {meta.short}
                                      </span>
                                      <span className="text-xs font-semibold text-slate-900">
                                        {meta.label}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                                      {meta.hint}
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </section>

                        {/* Project Buying Committee */}
                        <section className="space-y-3 border-t border-slate-100 pt-5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-xs font-semibold text-slate-900">
                                Project Buying Committee (ผู้มีส่วนร่วมตัดสินใจ)
                              </h3>
                              <HelpTip
                                title="Buying Committee"
                                what="รายชื่อผู้เกี่ยวข้องฝั่งลูกค้าทั้งหมด เช่น เจ้าของงบ ผู้กำหนดสเปก จัดซื้อ และผู้อนุมัติ"
                                when="ควรระบุอย่างน้อย 2 คนก่อนเข้าขั้นเสนอราคาและเจรจาต่อรอง"
                                result="ป้องกันปัญหาติดต่อคนเดียว (Single-Threaded) หากผู้ติดต่อหลักเปลี่ยนใจหรือลาออก"
                              />
                            </div>
                            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                              {stakeholders.length} คน
                            </span>
                          </div>

                          {isSingleThreadedRisk ? (
                            <div
                              role="alert"
                              className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-3 text-xs text-amber-900"
                            >
                              <AlertTriangle
                                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                                strokeWidth={1.75}
                              />
                              <div>
                                <p className="font-semibold">
                                  Single-Threaded Risk — เสี่ยงดีลหลุดในขั้น{' '}
                                  {STAGE_LABELS[intelDeal.stage]}
                                </p>
                                <p className="mt-0.5 text-[11px] leading-relaxed text-amber-800">
                                  ดีลนี้มีผู้เกี่ยวข้องเพียง {stakeholders.length}{' '}
                                  คน แนะนำให้เพิ่มผู้มีอำนาจอนุมัติงบหรือฝ่ายจัดซื้ออย่างน้อย
                                  2 คนเพื่อลดความเสี่ยง
                                </p>
                              </div>
                            </div>
                          ) : null}

                          {stakeholders.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 px-3.5 py-4 text-center text-xs text-slate-400">
                              ยังไม่มีรายชื่อผู้เกี่ยวข้องใน Buying Committee
                            </div>
                          ) : (
                            <ul className="space-y-2">
                              {stakeholders.map((stk) => {
                                const stanceInfo =
                                  STAKEHOLDER_STANCE_META[stk.stance] ??
                                  STAKEHOLDER_STANCE_META.neutral;
                                return (
                                  <li
                                    key={stk.id}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-slate-900">
                                        {stk.name}
                                      </p>
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600">
                                          {STAKEHOLDER_ROLE_LABELS[stk.role]}
                                        </span>
                                        <span
                                          className={`rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium ${stanceInfo.badge}`}
                                        >
                                          {stanceInfo.shortLabel}
                                        </span>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveStakeholder(
                                          intelDeal,
                                          stk.id
                                        )
                                      }
                                      aria-label={`ลบ ${stk.name}`}
                                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                                    >
                                      <Trash2
                                        className="h-3.5 w-3.5"
                                        strokeWidth={1.75}
                                      />
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          {/* Inline Add Stakeholder Mini-Form */}
                          <form
                            onSubmit={(e) => handleAddStakeholder(e, intelDeal)}
                            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2.5"
                          >
                            <p className="text-[11px] font-semibold text-slate-700">
                              เพิ่มผู้เกี่ยวข้องใหม่
                            </p>
                            <input
                              type="text"
                              value={newStakeholderName}
                              onChange={(e) =>
                                setNewStakeholderName(e.target.value)
                              }
                              placeholder="ชื่อผู้ติดต่อ เช่น คุณสมชาย (CFO)"
                              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                            />
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <select
                                aria-label="บทบาทในดีล"
                                value={newStakeholderRole}
                                onChange={(e) =>
                                  setNewStakeholderRole(
                                    e.target.value as StakeholderRole
                                  )
                                }
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
                              >
                                {STAKEHOLDER_ROLE_KEYS.map((roleKey) => (
                                  <option key={roleKey} value={roleKey}>
                                    {STAKEHOLDER_ROLE_LABELS[roleKey]}
                                  </option>
                                ))}
                              </select>
                              <select
                                aria-label="ท่าทีต่อดีล"
                                value={newStakeholderStance}
                                onChange={(e) =>
                                  setNewStakeholderStance(
                                    e.target.value as StakeholderStance
                                  )
                                }
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
                              >
                                <option value="champion">
                                  {STAKEHOLDER_STANCE_META.champion.label}
                                </option>
                                <option value="neutral">
                                  {STAKEHOLDER_STANCE_META.neutral.label}
                                </option>
                                <option value="blocker">
                                  {STAKEHOLDER_STANCE_META.blocker.label}
                                </option>
                              </select>
                            </div>
                            <button
                              type="submit"
                              disabled={!newStakeholderName.trim()}
                              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                            >
                              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                              เพิ่มเข้า Buying Committee
                            </button>
                          </form>
                        </section>

                        {/* Stage Evidence, Quote Version & PDPA Toggle */}
                        <section className="space-y-4 border-t border-slate-100 pt-5">
                          <div>
                            <label
                              htmlFor="intel-stage-evidence"
                              className="mb-1.5 block text-xs font-semibold text-slate-900"
                            >
                              หลักฐานความคืบหน้า (Stage Evidence)
                            </label>
                            <input
                              id="intel-stage-evidence"
                              type="text"
                              value={intelDeal.stageEvidence ?? ''}
                              onChange={(e) =>
                                updateDeal(intelDeal.id, {
                                  stageEvidence: e.target.value,
                                })
                              }
                              placeholder="เช่น ได้รับ TOR ทางอีเมล / นัดนำเสนอ MD วันที่ 28 ธ.ค."
                              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3">
                            <div>
                              <p className="text-xs font-semibold text-slate-900">
                                เวอร์ชันใบเสนอราคา (Quote Version)
                              </p>
                              <p className="text-[11px] text-slate-500">
                                ระบุรอบการปรับแก้ราคา เช่น v1, v2, v3
                              </p>
                            </div>
                            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                              <button
                                type="button"
                                aria-label="ลดเวอร์ชันใบเสนอราคา"
                                onClick={() =>
                                  updateDeal(intelDeal.id, {
                                    quoteVersion: Math.max(1, quoteVersion - 1),
                                  })
                                }
                                disabled={quoteVersion <= 1}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-white disabled:text-slate-300"
                              >
                                <Minus
                                  className="h-3.5 w-3.5"
                                  strokeWidth={2}
                                />
                              </button>
                              <span className="min-w-[46px] text-center text-xs font-bold text-[#1D4ED8] tabular-nums">
                                v{quoteVersion}
                              </span>
                              <button
                                type="button"
                                aria-label="เพิ่มเวอร์ชันใบเสนอราคา"
                                onClick={() =>
                                  updateDeal(intelDeal.id, {
                                    quoteVersion: Math.min(99, quoteVersion + 1),
                                  })
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                              >
                                <Plus
                                  className="h-3.5 w-3.5"
                                  strokeWidth={2}
                                />
                              </button>
                            </div>
                          </div>

                          <div
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                              intelDeal.doNotContact
                                ? 'border-amber-300 bg-amber-50/70'
                                : 'border-slate-200/80 bg-white'
                            }`}
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              {intelDeal.doNotContact ? (
                                <ShieldAlert
                                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                                  strokeWidth={1.75}
                                />
                              ) : (
                                <ShieldCheck
                                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                                  strokeWidth={1.75}
                                />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900">
                                  PDPA: ห้ามส่งการตลาด (doNotContact)
                                </p>
                                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                                  เมื่อเปิดใช้ ดีลนี้จะถูกตัดออกจากไฟล์ Export MKT CSV
                                  อัตโนมัติ
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(intelDeal.doNotContact)}
                              aria-label="สลับสถานะ PDPA ห้ามส่งการตลาด"
                              onClick={() =>
                                updateDeal(intelDeal.id, {
                                  doNotContact: !intelDeal.doNotContact,
                                })
                              }
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                intelDeal.doNotContact
                                  ? 'bg-amber-600'
                                  : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                  intelDeal.doNotContact
                                    ? 'translate-x-6'
                                    : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </div>
                        </section>
                      </>
                    );
                  })()}
                </div>
              ) : null}

              {intelTab === 'followup' ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-semibold text-slate-900">
                        เลือกจังหวะติดตามลูกค้าแบบเกรงใจ
                      </h3>
                      <HelpTip
                        title="Thai เกรงใจ-Safe Follow-Up"
                        what="สคริปต์ติดตามลูกค้าไทยที่ยึด 5 กฎเหล็ก ไม่ทวงคำตอบ ไม่เร่งเร้า และเปิดทางออกอย่างสุภาพ"
                        when="ใช้ส่งต่อทาง LINE หรือ WhatsApp เมื่อลูกค้าขอใบเสนอราคาแล้วเงียบ หรือต้องการรักษาความสัมพันธ์"
                        result="เพิ่มอัตราการตอบกลับโดยไม่เสียความรู้สึกหรือทำลายความสัมพันธ์ระยะยาว"
                      />
                    </div>
                  </div>

                  {/* 3 Mode Pills */}
                  <div className="flex flex-wrap gap-2">
                    {FOLLOWUP_MODE_OPTIONS.map((opt) => {
                      const active = followUpMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setFollowUpMode(opt.id);
                            setCopiedFollowUp(false);
                          }}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-[#EFF4FF]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Script Preview */}
                  <div className="rounded-2xl border border-blue-200/80 bg-[#EFF4FF]/60 p-4">
                    <p className="text-xs font-semibold text-[#1D4ED8]">
                      {intelFollowUpScript.title}
                    </p>
                    <p className="mt-2.5 whitespace-pre-wrap rounded-xl border border-white bg-white p-3.5 text-xs leading-relaxed text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                      {intelFollowUpScript.message}
                    </p>

                    <div className="mt-3.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyFollowUpScript(
                            intelFollowUpScript.message
                          )
                        }
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
                      >
                        {copiedFollowUp ? (
                          <>
                            <Check className="h-4 w-4" strokeWidth={2} />
                            คัดลอกแล้ว
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" strokeWidth={1.75} />
                            คัดลอกส่ง LINE
                          </>
                        )}
                      </button>
                      <a
                        href={intelFollowUpScript.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                      >
                        <ExternalLink
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                        />
                        เปิด WhatsApp (wa.me)
                      </a>
                    </div>
                  </div>

                  {/* 5 Rules Applied */}
                  <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-semibold text-slate-900">
                      หลักการ 5 ข้อที่นำมาใช้ในข้อความนี้
                    </p>
                    <ul className="mt-2.5 space-y-2">
                      {intelFollowUpScript.rulesApplied.map((rule) => (
                        <li
                          key={rule}
                          className="flex items-start gap-2 text-xs text-slate-600"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                            strokeWidth={1.75}
                          />
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              {intelTab === 'accounting' ? (
                <div className="space-y-5">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs font-semibold text-slate-900">
                      เตรียมข้อมูลภาษี & ส่งต่อบัญชี FlowAccount
                    </h3>
                    <HelpTip
                      title="FlowAccount Hand-Off JSON"
                      what="สรุปยอดมูลค่าดีล ภาษีมูลค่าเพิ่ม 7% หัก ณ ที่จ่าย 3% (50 ทวิ) วันเครดิต และสถานะ ภ.พ.20 เพื่อส่งให้ฝ่ายบัญชี"
                      when="ใช้เมื่อดีลใกล้ปิดการขายหรือต้องการออกใบแจ้งหนี้/ใบกำกับภาษี e-Tax"
                      result="ได้ไฟล์ .json มาตรฐานพร้อมนำเข้าหรือส่งต่อฝ่ายบัญชีโดยไม่ต้องคีย์ซ้ำ"
                    />
                  </div>

                  {/* Tax / Credit Inputs */}
                  <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="intel-tax-id"
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          เลขผู้เสียภาษี 13 หลัก (Tax ID)
                        </label>
                        <input
                          id="intel-tax-id"
                          type="text"
                          inputMode="numeric"
                          maxLength={13}
                          value={intelDeal.taxId ?? ''}
                          onChange={(e) =>
                            updateDeal(intelDeal.id, {
                              taxId: e.target.value
                                .replace(/\D/g, '')
                                .slice(0, 13),
                            })
                          }
                          placeholder="0105560000000"
                          className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                        {intelDeal.taxId && intelDeal.taxId.length !== 13 ? (
                          <p className="mt-1 text-[10.5px] text-amber-700">
                            กรอกแล้ว {intelDeal.taxId.length}/13 หลัก
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="intel-credit-days"
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          วันเครดิต (Credit Days)
                        </label>
                        <input
                          id="intel-credit-days"
                          type="number"
                          min={0}
                          max={365}
                          value={intelDeal.creditDays ?? 30}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const safeDays = Number.isFinite(raw)
                              ? Math.max(0, Math.min(365, Math.round(raw)))
                              : 30;
                            updateDeal(intelDeal.id, { creditDays: safeDays });
                          }}
                          className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900 tabular-nums focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={Boolean(intelDeal.pp20Registered)}
                          onChange={(e) =>
                            updateDeal(intelDeal.id, {
                              pp20Registered: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                        />
                        <span>จดทะเบียน ภ.พ.20</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={Boolean(intelDeal.whtApplicable)}
                          onChange={(e) =>
                            updateDeal(intelDeal.id, {
                              whtApplicable: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                        />
                        <span>หัก ณ ที่จ่าย 3% / 50 ทวิ</span>
                      </label>
                    </div>
                  </div>

                  {/* Live Tax Breakdown Preview (Obsidian Card) */}
                  <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-4 text-white">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-3">
                      <p className="text-xs font-semibold text-white">
                        สรุปยอดคำนวณภาษี (Live Preview)
                      </p>
                      <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                        e-Tax Ready
                      </span>
                    </div>

                    <dl className="mt-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <dt className="text-slate-300">มูลค่าก่อนภาษี (Subtotal)</dt>
                        <dd className="font-medium text-white tabular-nums">
                          ฿{formatThbDecimals(Number(intelFlowPacket.subtotal ?? 0))}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-slate-300">
                          ภาษีมูลค่าเพิ่ม 7% (VAT)
                        </dt>
                        <dd className="font-medium text-blue-300 tabular-nums">
                          +฿{formatThbDecimals(Number(intelFlowPacket.vatAmount ?? 0))}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-slate-300">
                          หัก ณ ที่จ่าย 3% (WHT / 50 ทวิ)
                        </dt>
                        <dd className="font-medium text-amber-300 tabular-nums">
                          -฿{formatThbDecimals(Number(intelFlowPacket.whtAmount ?? 0))}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-700/80 pt-2.5">
                        <dt className="text-sm font-semibold text-white">
                          ยอดสุทธิที่ต้องชำระ (Net Payable)
                        </dt>
                        <dd className="text-base font-bold text-white tabular-nums">
                          ฿{formatThbDecimals(Number(intelFlowPacket.netPayable ?? 0))}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-700/80 pt-3 text-[11px] text-slate-300">
                      <span className="rounded-md bg-white/10 px-2 py-0.5 tabular-nums">
                        เครดิต {String(intelFlowPacket.creditDays ?? 30)} วัน
                      </span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5">
                        {intelFlowPacket.pp20Registered
                          ? 'มี ภ.พ.20'
                          : 'ยังไม่ระบุ ภ.พ.20'}
                      </span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 tabular-nums">
                        Tax ID:{' '}
                        {String(intelFlowPacket.taxId || '').trim() || '-'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadFlowAccountJson(intelDeal)}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
                  >
                    <FileJson className="h-4 w-4" strokeWidth={1.75} />
                    ดาวน์โหลด FlowAccount Hand-Off (.json)
                  </button>
                </div>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}

      {/* Editable Slide-Over Deal Inspector */}
      {selectedDeal ? (
        <DealInspector
          deal={selectedDeal}
          persona={persona}
          activePreset={activePreset}
          isLossModalOpen={Boolean(pendingLossDeal)}
          crmDrafts={selectedDealDrafts}
          onApplyCrmDraft={applyCrmDraft}
          onDismissCrmDraft={dismissCrmDraft}
          onClose={() => setSelectedDealId(null)}
          onUpdateDeal={updateDeal}
          onRequestStageChange={handleRequestStageChange}
          onLogActivity={logActivity}
          onMarkContacted={markDealContacted}
          onSendToRolePlay={handleSendToRolePlay}
          onCopyText={copyTextSafe}
          onNotify={showToast}
        />
      ) : null}

      {/* Mandatory Loss Reason Modal */}
      <LossReasonModal
        deal={pendingLossDeal}
        onCancel={handleCancelLoss}
        onConfirm={handleConfirmLoss}
      />

      {/* Stage 1-2: 3-Step Personalized Cold Email Modal */}
      {showColdEmailModal ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={() => setShowColdEmailModal(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="สร้าง Cold Email 3 ขั้นตอน"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-blue-600">
                    Stage 1–2 · Cold Email Generator
                  </p>
                  <h2 className="truncate text-base font-semibold text-slate-900">
                    ชุด Cold Email 3 ขั้นตอนตาม Business Persona
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowColdEmailModal(false)}
                  aria-label="ปิดหน้าต่าง Cold Email"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="border-b border-slate-100 px-5 py-3.5">
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  เลือกบริษัทลูกค้าเป้าหมาย
                </label>
                <select
                  value={emailTargetDeal?.id ?? ''}
                  onChange={(e) => setEmailDealId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.company} — {d.contactName} ({d.temp.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
                {coldEmailSequence.map((item, idx) => (
                  <div key={item.step} className="py-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-blue-700">
                        {item.step}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyColdEmail(idx)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copiedEmailIdx === idx ? (
                          <>
                            <Check
                              className="h-3 w-3 text-emerald-600"
                              strokeWidth={2}
                            />
                            คัดลอกแล้ว
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" strokeWidth={1.75} />
                            คัดลอก
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-900">
                      Subject: {item.subject}
                    </p>
                    <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">
                      {item.body}
                    </pre>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-5 py-4">
                <span className="text-xs text-slate-500">
                  ผู้ส่ง:{' '}
                  {persona.companyName.trim() || activePreset.persona.companyName}{' '}
                  ({activePreset.label})
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyColdEmail('all')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  {copiedEmailIdx === 'all' ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={2} />
                      คัดลอกครบทั้ง 3 ฉบับแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                      คัดลอกทั้ง 3 ขั้นตอน
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {/* Add Deal Modal */}
      {showAddModal ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={() => setShowAddModal(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="เพิ่มดีลใหม่"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleCreateDeal}
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
                <h2 className="text-base font-semibold text-slate-900">
                  เพิ่มดีลเข้า Pipeline
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  aria-label="ปิดหน้าต่างเพิ่มดีล"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="space-y-4 px-5 py-5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    ชื่อบริษัท *
                  </label>
                  <input
                    required
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="เช่น บริษัท เอเป็กซ์ โซลูชัน จำกัด"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      ผู้ติดต่อ
                    </label>
                    <input
                      value={newContact}
                      onChange={(e) => setNewContact(e.target.value)}
                      placeholder="เช่น คุณธนพล"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      ตำแหน่ง
                    </label>
                    <input
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value)}
                      placeholder="เช่น VP Sales"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      มูลค่าประเมิน (บาท)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newValue}
                      onChange={(e) => setNewValue(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm tabular-nums focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      ระดับความพร้อม
                    </label>
                    <select
                      value={newTemp}
                      onChange={(e) => setNewTemp(e.target.value as LeadTemp)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      <option value="hot">Hot</option>
                      <option value="warm">Warm</option>
                      <option value="cold">Cold</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200/80 px-5 py-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  บันทึกดีล
                </button>
              </div>
            </form>
          </div>
        </>
      ) : null}
        </>
      ) : null}
    </div>
  );
}
