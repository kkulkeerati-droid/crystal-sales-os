'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Download,
  FileCode2,
  FileText,
  Send,
  TrendingUp,
  UserCheck,
  Wallet,
  Workflow,
} from 'lucide-react';
import { AgentBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import { AGENT_MAP } from '@/lib/agents';
import { INDUSTRY_PRESETS } from '@/lib/industryPresets';
import { selectAgentHubCounts } from '@/lib/selectors';
import { useSalesOS } from '@/lib/store';
import type { AgentId } from '@/lib/types';
import { downloadTextFile, formatNumber, formatThb } from '@/lib/formatters';

type RolePresetId =
  | 'persona_sync'
  | 'b2b_sales'
  | 'sme_owner'
  | 'hr_admin'
  | 'marketing_agency'
  | 'factory_wholesale';

interface RoleConfig {
  id: RolePresetId;
  label: string;
  hourlyCostThb: number;
  defaultBottlenecks: string[];
  humanNodes: Array<{ title: string; detail: string }>;
}

interface BottleneckOption {
  id: string;
  label: string;
  hoursPerPersonWeek: number;
  aiNode: { title: string; detail: string; trigger: string };
  autoNode: { title: string; detail: string; pipe: string };
}

const ROLE_CONFIGS: RoleConfig[] = [
  {
    id: 'b2b_sales',
    label: 'B2B Sales Team',
    hourlyCostThb: 320,
    defaultBottlenecks: ['bn-mom', 'bn-followup', 'bn-proposal'],
    humanNodes: [
      { title: 'Sales Rep ตรวจ & กดส่ง Proposal', detail: 'อนุมัติราคาพิเศษและปิดนัดเซ็น PO' },
      { title: 'Sales Manager โค้ช 1-on-1', detail: 'ดู 3-Pillar Loss Analysis และสั่งซ้อม Role-Play' },
    ],
  },
  {
    id: 'sme_owner',
    label: 'เจ้าของธุรกิจ SME',
    hourlyCostThb: 450,
    defaultBottlenecks: ['bn-mom', 'bn-report', 'bn-followup'],
    humanNodes: [
      { title: 'MD / เจ้าของ ตรวจ Executive Brief', detail: 'ตัดสินใจขยายงบหรือปิดดีลรายใหญ่ภายใน 5 นาที' },
      { title: 'อนุมัติเงื่อนไขเครดิต / ส่วนลด', detail: 'คุม Margin ไม่ให้เซลส์ลดราคาเกินกรอบ' },
    ],
  },
  {
    id: 'hr_admin',
    label: 'HR / Admin',
    hourlyCostThb: 240,
    defaultBottlenecks: ['bn-training', 'bn-mom', 'bn-faq'],
    humanNodes: [
      { title: 'HR ประเมินผล Certification Quiz', detail: 'รับรองพนักงานใหม่ก่อนลงสนามจริง' },
      { title: 'Admin ตรวจความถูกต้องเอกสารสัญญา', detail: 'ยืนยันใบกำกับภาษีและ SLA ลูกค้า' },
    ],
  },
  {
    id: 'marketing_agency',
    label: 'Marketing / Agency',
    hourlyCostThb: 300,
    defaultBottlenecks: ['bn-proposal', 'bn-followup', 'bn-report'],
    humanNodes: [
      { title: 'Account Director อนุมัติแผนแคมเปญ', detail: 'ตรวจความคมของ Pitch และงบมีเดียก่อนส่งลูกค้า' },
      { title: 'Media Buyer ปรับ Audience Retargeting', detail: 'รับ CSV Hot/Warm/Cold จากทีมขายไปยิงแอด' },
    ],
  },
  {
    id: 'factory_wholesale',
    label: 'โรงงาน / Wholesale',
    hourlyCostThb: 290,
    defaultBottlenecks: ['bn-proposal', 'bn-report', 'bn-mom'],
    humanNodes: [
      { title: 'Commercial Director อนุมัติเครดิตเทอม', detail: 'พิจารณาเงื่อนไขจัดซื้อ 45–60 วันและ Lead Time' },
      { title: 'ฝ่ายผลิตยืนยันคิวส่งมอบ B2B', detail: 'อัปเดตสถานะ PO รายใหญ่เข้า Master Brief' },
    ],
  },
];

const BOTTLENECKS: BottleneckOption[] = [
  {
    id: 'bn-mom',
    label: 'สรุปประชุม & คีย์ CRM ช้า',
    hoursPerPersonWeek: 3.5,
    aiNode: {
      title: 'Voice-to-MoM & Develop Agent',
      detail: 'ถอดเสียงประชุม 15 วิ สรุป Pain Points + จุดที่ Sale ต้องปรับ',
      trigger: 'หลังจบสาย / อัปโหลดเสียง',
    },
    autoNode: {
      title: 'Auto-CRM Stage Upsert',
      detail: 'อัปเดตชื่อดีล, มูลค่า, Stage (Proposal/Negotiation) อัตโนมัติ',
      pipe: 'Webhook → CRM / Sheet',
    },
  },
  {
    id: 'bn-followup',
    label: 'ตามลีดตกหล่นใน LINE / Excel',
    hoursPerPersonWeek: 3.0,
    aiNode: {
      title: 'Next Best Action & Cold Email Agent',
      detail: 'ร่างข้อความติดตาม 3 โทนและ Cold Email 3 ขั้นตอนตาม Persona',
      trigger: 'เมื่อดีลใกล้ครบกำหนดติดตาม',
    },
    autoNode: {
      title: 'Follow-Up Alert & .ics Calendar Sync',
      detail: 'แจ้งเตือน Overdue/Today เข้า LINE / Slack / Telegram + ปฏิทิน',
      pipe: 'Cron → LINE / Slack / .ics',
    },
  },
  {
    id: 'bn-proposal',
    label: 'ทำใบเสนอราคา & Proposal นาน',
    hoursPerPersonWeek: 2.5,
    aiNode: {
      title: 'AI Proposal & Objection Pre-Emption Agent',
      detail: 'ร่าง Executive Summary, 3-Tier Quotation และบทดักข้อโต้แย้ง',
      trigger: 'คลิกสร้าง Proposal จากดีล CRM',
    },
    autoNode: {
      title: 'VAT 7% & ROI Payback Calculator',
      detail: 'คำนวณยอดสุทธิ, สิทธิ์หักภาษี 200% และส่งออก PDF / LINE ทันที',
      pipe: 'CRM Data → PDF / Deal Room',
    },
  },
  {
    id: 'bn-training',
    label: 'ฝึกเซลส์ใหม่ / ปั้นสกิลปิดดีลช้า',
    hoursPerPersonWeek: 2.0,
    aiNode: {
      title: 'Leader Benchmark & AI Role-Play Coach',
      detail: 'เทียบสคริปต์กับคลิปหัวหน้า + ยิง Q&A ลูกค้า 4 ระดับ + ข้อสอบสินค้า',
      trigger: 'เมื่อคะแนนสายต่ำกว่า 80 (Needs Drill)',
    },
    autoNode: {
      title: '30-60-90 Day Coaching Tracker',
      detail: 'อัปเดต Leaderboard และสร้าง Talking-Point Checklist 1-on-1',
      pipe: 'Scorecard → Manager Dashboard',
    },
  },
  {
    id: 'bn-report',
    label: 'ผู้บริหารไม่เห็นยอด Real-time',
    hoursPerPersonWeek: 2.0,
    aiNode: {
      title: '3-Pillar Loss Root-Cause Analyst',
      detail: 'จำแนกสาเหตุปิดดีลไม่ได้: ที่คน vs ที่ราคา vs ที่สินค้า พร้อมทางแก้',
      trigger: 'สรุปรายสัปดาห์ / รายเดือน',
    },
    autoNode: {
      title: 'Master Account Brief & MKT CSV Sync',
      detail: 'รวมประวัติประชุม + ข้อมูลเว็บลูกค้าลง Sheet + Export Audience',
      pipe: 'Pipeline → Google Sheets / CSV',
    },
  },
  {
    id: 'bn-faq',
    label: 'ตอบคำถามซ้ำๆ นอกเวลาทำการ',
    hoursPerPersonWeek: 2.5,
    aiNode: {
      title: 'Product Knowledge & Rebuttal Agent',
      detail: 'ดึงคำตอบมาตรฐาน, Case Study และสเปกสินค้าตอบลูกค้าทันที',
      trigger: 'เมื่อมีคำถามราคา/สเปกจากลูกค้า',
    },
    autoNode: {
      title: 'Hot Lead Escalation Router',
      detail: 'คัดกรองลูกค้าพร้อมซื้อและส่งแจ้งเตือนเข้ามือ AE ทันที',
      pipe: 'Chat → Hot Deal Alert',
    },
  },
];

export default function WorkflowXrayPage() {
  const {
    persona,
    activePreset,
    applyPreset,
    upsertDeal,
    setRematchContext,
    deals,
    meetingRecords,
    crmDrafts,
    outcomes,
    coachingPlans,
    knowledge,
    roleplayHistory,
    actionedInsightIds,
  } = useSalesOS();

  const hubCounts = useMemo(
    () =>
      selectAgentHubCounts({
        deals,
        meetingRecords,
        crmDrafts,
        outcomes,
        coachingPlans,
        knowledge,
        roleplayHistory,
        actionedInsightIds,
      }),
    [
      deals,
      meetingRecords,
      crmDrafts,
      outcomes,
      coachingPlans,
      knowledge,
      roleplayHistory,
      actionedInsightIds,
    ]
  );

  const agentMetricMeta: Record<AgentId, { count: number; unit: string }> =
    useMemo(
      () => ({
        A1: { count: hubCounts.A1, unit: 'ดีล' },
        A2: { count: hubCounts.A2, unit: 'Brief' },
        A3: { count: hubCounts.A3, unit: 'KB/ข้อเสนอ' },
        A4: { count: hubCounts.A4, unit: 'บันทึก Hub' },
        A5: { count: hubCounts.A5, unit: 'ร่างรออนุมัติ' },
        A6: { count: hubCounts.A6, unit: 'ผลชนะ-แพ้' },
        A7: { count: hubCounts.A7, unit: 'แผน 30-60-90' },
        A8: { count: hubCounts.A8, unit: 'สัญญาณโต้แย้ง' },
        A9: { count: hubCounts.A9, unit: 'คำถามค้างตอบ' },
        A10: { count: hubCounts.A10, unit: 'รอบซ้อม' },
        A11: { count: hubCounts.A11, unit: 'ดีลต้องตาม' },
      }),
      [hubCounts]
    );

  const [roleId, setRoleId] = useState<RolePresetId>('persona_sync');
  const [teamSize, setTeamSize] = useState<number>(10);
  const [selectedBottlenecks, setSelectedBottlenecks] = useState<string[]>(
    activePreset.xray.defaultBottlenecks
  );
  const [exportedType, setExportedType] = useState<'md' | 'json' | null>(null);
  const [syncedToCrm, setSyncedToCrm] = useState<string | null>(null);

  const activeRole = useMemo(() => {
    if (roleId === 'persona_sync') {
      return {
        id: 'persona_sync' as const,
        label: `${activePreset.label} (${activePreset.xray.roleLabel})`,
        hourlyCostThb: activePreset.xray.hourlyCostThb,
        defaultBottlenecks: activePreset.xray.defaultBottlenecks,
        humanNodes: activePreset.xray.humanNodes,
      };
    }
    return ROLE_CONFIGS.find((r) => r.id === roleId) ?? ROLE_CONFIGS[0];
  }, [roleId, activePreset]);

  const handleSelectRole = (nextRole: RoleConfig | { id: 'persona_sync'; defaultBottlenecks: string[] }) => {
    setRoleId(nextRole.id);
    setSelectedBottlenecks(nextRole.defaultBottlenecks);
    setSyncedToCrm(null);
  };

  const toggleBottleneck = (id: string) => {
    setSelectedBottlenecks((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
    setSyncedToCrm(null);
  };

  const activeBottleneckItems = useMemo(
    () => BOTTLENECKS.filter((b) => selectedBottlenecks.includes(b.id)),
    [selectedBottlenecks]
  );

  const roi = useMemo(() => {
    const hoursPerPersonWeek = activeBottleneckItems.reduce(
      (sum, item) => sum + item.hoursPerPersonWeek,
      0
    );
    const totalHoursWeek = Math.round(hoursPerPersonWeek * teamSize);
    const monthlySavingsThb = Math.round(
      totalHoursWeek * 4 * activeRole.hourlyCostThb
    );
    const dailySavings = Math.max(1, monthlySavingsThb / 22);
    const packageInvestment = 19900;
    const paybackDays = Math.max(1, Math.ceil(packageInvestment / dailySavings));

    return {
      totalHoursWeek,
      monthlySavingsThb,
      paybackDays,
      annualSavingsThb: monthlySavingsThb * 12,
    };
  }, [activeBottleneckItems, teamSize, activeRole]);

  const buildBlueprintPayload = () => ({
    generatedAt: new Date().toISOString(),
    workspaceBrand: persona.companyName.trim() || 'Crystal Sales OS',
    profile: {
      role: activeRole.label,
      teamSize,
      selectedBottlenecks: activeBottleneckItems.map((b) => b.label),
    },
    roiEstimate: {
      hoursSavedPerWeek: roi.totalHoursWeek,
      thbSavedPerMonth: roi.monthlySavingsThb,
      thbSavedPerYear: roi.annualSavingsThb,
      paybackDaysOn19900: roi.paybackDays,
    },
    architecture: {
      aiAgents: activeBottleneckItems.map((b) => b.aiNode),
      automations: activeBottleneckItems.map((b) => b.autoNode),
      humanDecisions: activeRole.humanNodes,
    },
  });

  const handleExportMarkdown = () => {
    const bp = buildBlueprintPayload();
    const lines = [
      `# AI Workflow X-Ray Blueprint — ${bp.profile.role}`,
      ``,
      `- **แบรนด์/องค์กร:** ${bp.workspaceBrand}`,
      `- **ขนาดทีม:** ${bp.profile.teamSize} คน`,
      `- **เวลาที่ประหยัดได้:** ${bp.roiEstimate.hoursSavedPerWeek} ชั่วโมง/สัปดาห์`,
      `- **มูลค่าที่ประหยัดได้:** ${formatThb(bp.roiEstimate.thbSavedPerMonth)} / เดือน (${formatThb(bp.roiEstimate.thbSavedPerYear)} / ปี)`,
      `- **ระยะเวลาคืนทุน (แพ็กเกจ Pro Team 19,900 บาท):** ${bp.roiEstimate.paybackDaysOn19900} วันทำการ`,
      ``,
      `## Lane 1: AI Agent / Bot (อัตโนมัติคิดเองได้)`,
      ...bp.architecture.aiAgents.map(
        (n, i) => `${i + 1}. **${n.title}** — ${n.detail} *(Trigger: ${n.trigger})*`
      ),
      ``,
      `## Lane 2: Automation (เชื่อม API / Sheet)`,
      ...bp.architecture.automations.map(
        (n, i) => `${i + 1}. **${n.title}** — ${n.detail} *(Pipe: ${n.pipe})*`
      ),
      ``,
      `## Lane 3: Human Decision (คนตัดสินใจ)`,
      ...bp.architecture.humanDecisions.map(
        (n, i) => `${i + 1}. **${n.title}** — ${n.detail}`
      ),
    ];
    downloadTextFile(
      `workflow-xray-${roleId}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
    setExportedType('md');
    window.setTimeout(() => setExportedType(null), 2000);
  };

  const handleExportJson = () => {
    const bp = buildBlueprintPayload();
    downloadTextFile(
      `workflow-xray-${roleId}.json`,
      JSON.stringify(bp, null, 2),
      'application/json;charset=utf-8'
    );
    setExportedType('json');
    window.setTimeout(() => setExportedType(null), 2000);
  };

  const handleSendToCrmAndTeam = () => {
    const targetName = persona.companyName.trim()
      ? `${persona.companyName.trim()} (${activeRole.label})`
      : `AI Workflow Blueprint — ${activeRole.label} (${teamSize} คน)`;
    const created = upsertDeal({
      company: targetName,
      contactName: 'ผู้บริหารโครงการ',
      contactRole: activeRole.label,
      temp: 'hot',
      stage: 'proposal',
      value: Math.max(49000, Math.min(650000, teamSize * 18000)),
      source: 'Workflow X-Ray',
      painPoints: activeBottleneckItems.map((b) => b.label),
      objection: 'ต้องการเห็น ROI ระยะคืนทุนและแผนเชื่อมระบบทีมงานจริง',
      preMeetingBrief: `ผล X-Ray ทีม ${teamSize} คน (${activeRole.label}): ประหยัดเวลา ${roi.totalHoursWeek} ชม./สัปดาห์ คิดเป็น ${formatThb(roi.monthlySavingsThb)}/เดือน คืนทุนใน ${roi.paybackDays} วัน`,
    });

    setRematchContext({
      dealId: created.id,
      company: created.company,
      contactName: created.contactName,
      buyerLevel: 'c_level',
      scenario: created.preMeetingBrief,
      objectionToPractice: created.objection,
      source: 'crm',
    });

    setSyncedToCrm(created.company);
  };

  return (
    <div className="space-y-6">
      {/* Live 11-Agent Data Hub Flow (A1-A3 -> A4 Hub -> A5-A11) */}
      <section
        aria-label="ผังไหลข้อมูล 11 Agents จาก A4 Hub"
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
              <h2 className="text-sm font-semibold text-slate-900">
                Live 11-Agent Data Flow (A1-A3 -&gt; A4 Central Hub -&gt; A5-A11)
              </h2>
              <HelpTip
                title="ผังไหลข้อมูลจริงของ 11 Digital Employee Agents"
                what="แสดงจำนวนข้อมูลจริงในแต่ละ Agent ที่เชื่อมโยงกันโดยมี A4 Recorder & MoM เป็นศูนย์กลางการบันทึกข้อมูลเพียงจุดเดียว"
                when="ใช้ตรวจว่าข้อมูลจากห้องประชุมถูกส่งต่อเข้า A5/A11 CRM & Follow-Up, A6/A8 Insights และ A7/A9/A10 Coaching ครบถ้วนหรือไม่"
                result="คลิกที่การ์ด Agent ใดก็ได้เพื่อเปิดหน้าทำงานของ Agent นั้นทันที"
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              บันทึกประชุมครั้งเดียวที่ A4 (เขียนข้อมูลลง Data Hub) แล้ว A5-A11 อ่านผ่าน Selectors อัตโนมัติโดยไม่ต้องคีย์ซ้ำ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
              A4 Hub: {formatNumber(hubCounts.totalRecords)} บันทึก
            </span>
            <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-[11px] font-medium text-amber-800 tabular-nums">
              A5 รออนุมัติ: {formatNumber(hubCounts.pendingDrafts)}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Column 1: Command & Pre-Meeting (A1, A2, A3) */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 lg:col-span-4">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              1. วางแผนและเตรียมพบลูกค้า (A1-A3)
            </p>
            {(['A1', 'A2', 'A3'] as const).map((id) => {
              const def = AGENT_MAP[id];
              const metric = agentMetricMeta[id];
              return (
                <Link
                  key={id}
                  href={def.route}
                  className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 transition-colors hover:border-blue-300 hover:bg-blue-50/30"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <AgentBadge agent={id} variant="inline" />
                      <span className="truncate text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                        {def.nameTh}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {def.nameEn}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                      {formatNumber(metric.count)} {metric.unit}
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600"
                      strokeWidth={1.75}
                    />
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Column 2: A4 Central Data Hub */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-blue-200 bg-blue-50/40 p-4 lg:col-span-3">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-blue-700 uppercase">
                2. ศูนย์กลางข้อมูล (HUB)
              </p>
              <Link
                href={AGENT_MAP.A4.route}
                className="group mt-2.5 block rounded-xl border border-blue-200 bg-white p-3.5 transition-colors hover:border-blue-400"
              >
                <div className="flex items-center justify-between gap-2">
                  <AgentBadge agent="A4" variant="header" size="md" />
                  <ArrowUpRight
                    className="h-4 w-4 text-blue-600"
                    strokeWidth={1.75}
                  />
                </div>
                <p className="mt-2 text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                  {AGENT_MAP.A4.nameEn}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {AGENT_MAP.A4.nameTh}
                </p>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-blue-700 tabular-nums">
                  {formatNumber(hubCounts.totalRecords)}{' '}
                  <span className="text-xs font-medium text-slate-500">
                    บันทึกใน Hub
                  </span>
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  เก็บ MoM, ข้อโต้แย้ง ({formatNumber(hubCounts.A8)}), คำถามค้างตอบ ({formatNumber(hubCounts.unansweredQuestions)}) และคะแนน 4 ทักษะ
                </p>
              </Link>
            </div>

            <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-200 bg-white/80 px-3 py-2 text-[11px] font-medium text-blue-700">
              <span>จ่ายข้อมูลอัตโนมัติ</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>A5-A11</span>
            </div>
          </div>

          {/* Column 3: Downstream Consumers (A5-A11) */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 lg:col-span-5">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              3. แปลงข้อมูลเป็นงานขายและโค้ช (A5-A11)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(['A5', 'A11', 'A6', 'A7', 'A8', 'A9', 'A10'] as const).map((id) => {
                const def = AGENT_MAP[id];
                const metric = agentMetricMeta[id];
                return (
                  <Link
                    key={id}
                    href={def.route}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3 transition-colors hover:border-blue-300 hover:bg-blue-50/30"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <AgentBadge agent={id} variant="inline" />
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-slate-700 tabular-nums">
                        {formatNumber(metric.count)} {metric.unit}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                        {def.nameTh}
                      </span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-600"
                        strokeWidth={1.75}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Top Configurator Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-slate-900">
              AI Workflow X-Ray & ROI Blueprint Builder
            </h2>
            <HelpTip
              title="AI Workflow X-Ray"
              what={`สแกนคอขวดงานประจำของทีมแล้วแปลงเป็นแผนผัง Multi-Agent 3 เลนพร้อมคำนวณ ROI สดตาม ${INDUSTRY_PRESETS.length} อุตสาหกรรม`}
              when="ใช้ตอนทำ Discovery Workshop หรือพรีเซนต์ให้ผู้บริหารเห็นความคุ้มค่าก่อนปิดดีล"
              result="ได้ตัวเลขประหยัดเวลา/เงินแบบเรียลไทม์ พร้อม Export Blueprint (.md/.json) หรือส่งเข้า CRM ทันที"
            />
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <label htmlFor="xray-industry-select" className="text-xs text-slate-500">
              อุตสาหกรรม:
            </label>
            <select
              id="xray-industry-select"
              value={activePreset.id}
              onChange={(e) => {
                applyPreset(e.target.value, true);
                const next = INDUSTRY_PRESETS.find((p) => p.id === e.target.value);
                if (next) {
                  setRoleId('persona_sync');
                  setSelectedBottlenecks(next.xray.defaultBottlenecks);
                }
                setSyncedToCrm(null);
              }}
              className="h-8 w-full min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none sm:w-auto sm:max-w-[260px]"
            >
              {INDUSTRY_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.order}. {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Role Selector + Team Size */}
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <p className="mb-2 text-xs font-medium text-slate-600">
              1. เลือกกลุ่มธุรกิจ / บทบาทหลัก
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  handleSelectRole({
                    id: 'persona_sync',
                    defaultBottlenecks: activePreset.xray.defaultBottlenecks,
                  })
                }
                className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                  roleId === 'persona_sync'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                }`}
              >
                ซิงก์ Persona: {activePreset.label}
              </button>
              {ROLE_CONFIGS.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => handleSelectRole(role)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                    roleId === role.id
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                  }`}
                >
                  {role.label}
                </button>
              ))}
            </div>
            {roleId === 'persona_sync' ? (
              <p className="mt-2 text-[11px] text-blue-700">
                โฟกัสกลุ่ม {activePreset.label}: {activePreset.xray.industryFocusNote}
              </p>
            ) : null}
          </div>

          <div className="lg:col-span-4">
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="xray-team-size"
                className="text-xs font-medium text-slate-600"
              >
                2. ขนาดทีมที่ใช้งาน
              </label>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 tabular-nums">
                {teamSize} คน
              </span>
            </div>
            <input
              id="xray-team-size"
              type="range"
              min={1}
              max={50}
              value={teamSize}
              onChange={(e) => setTeamSize(Number(e.target.value))}
              className="mt-1.5 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-blue-600"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400 tabular-nums">
              <span>1 คน</span>
              <span>25 คน</span>
              <span>50 คน</span>
            </div>
          </div>
        </div>

        {/* Bottlenecks Multi-Select */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-xs font-medium text-slate-600">
              3. เลือกคอขวดที่ทีมกำลังเสียเวลามากที่สุด (เลือกได้หลายข้อ)
            </p>
            <span className="text-xs text-slate-400 tabular-nums">
              เลือกแล้ว {selectedBottlenecks.length} คอขวด
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {BOTTLENECKS.map((bn) => {
              const selected = selectedBottlenecks.includes(bn.id);
              return (
                <button
                  key={bn.id}
                  type="button"
                  onClick={() => toggleBottleneck(bn.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-blue-300 bg-blue-50/80 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      selected ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  />
                  {bn.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live ROI & Time-Saved Calculator KPI Strip */}
      <section
        aria-label="ผลการคำนวณ ROI สด"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              เวลาที่ประหยัดได้ / สัปดาห์
            </span>
            <Clock className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatNumber(roi.totalHoursWeek)} ชม.
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            เฉลี่ย {(roi.totalHoursWeek / Math.max(teamSize, 1)).toFixed(1)} ชม./คน/สัปดาห์
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              มูลค่าที่ประหยัดได้ / เดือน
            </span>
            <Wallet className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatThb(roi.monthlySavingsThb)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            รวม {formatThb(roi.annualSavingsThb)} / ปี
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              ระยะเวลาคืนทุน (Payback)
            </span>
            <TrendingUp className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
          </div>
          <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {roi.paybackDays} วันทำการ
          </p>
          <p className="mt-1 text-xs text-slate-500">
            เทียบแพ็กเกจ Pro Team + Training (19,900 บาท)
          </p>
        </div>
      </section>

      {/* Visual 3-Lane Multi-Agent Architecture Diagram */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Multi-Agent Architecture Diagram ({activeRole.label})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              แบ่งหน้าที่ชัดเจนระหว่าง AI Agent ที่คิดเองได้ · Automation เชื่อม API/Sheet · Human Decision ที่คนตัดสินใจ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              {exportedType === 'md' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                  ส่งออก .MD แล้ว
                </>
              ) : (
                <>
                  <FileText className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
                  Export Markdown
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              {exportedType === 'json' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                  ส่งออก .JSON แล้ว
                </>
              ) : (
                <>
                  <FileCode2 className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
                  Export JSON
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSendToCrmAndTeam}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-3.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
              ส่ง Workflow เข้า CRM & Team
            </button>
          </div>
        </div>

        {syncedToCrm ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
              บันทึกดีล &ldquo;{syncedToCrm}&rdquo; เข้า CRM พร้อมเตรียมโจทย์ซ้อมใน Role-Play แล้ว
            </span>
            <div className="flex items-center gap-3">
              <Link href="/crm" className="font-semibold underline">
                เปิด CRM
              </Link>
              <Link href="/team" className="font-semibold underline">
                เปิด Team Command
              </Link>
            </div>
          </div>
        ) : null}

        {/* 3 Visual Swimlanes */}
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Lane 1: AI Agent / Bot */}
          <div className="flex flex-col rounded-2xl border border-blue-200/80 bg-blue-50/35 p-4">
            <div className="flex items-center justify-between border-b border-blue-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Bot className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    AI Agent / Bot
                  </h3>
                  <p className="text-[11px] text-blue-700">อัตโนมัติคิดเองได้</p>
                </div>
              </div>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums">
                {activeBottleneckItems.length}
              </span>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {activeBottleneckItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-blue-200/70 bg-white p-3.5"
                >
                  <p className="text-xs font-semibold text-slate-900">
                    {item.aiNode.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.aiNode.detail}
                  </p>
                  <p className="mt-2 text-[11px] font-medium text-blue-600">
                    Trigger: {item.aiNode.trigger}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Lane 2: Automation */}
          <div className="flex flex-col rounded-2xl border border-sky-200/80 bg-sky-50/35 p-4">
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500 text-white">
                  <Workflow className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Automation
                  </h3>
                  <p className="text-[11px] text-sky-700">เชื่อม API / Sheet</p>
                </div>
              </div>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums">
                {activeBottleneckItems.length}
              </span>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {activeBottleneckItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-sky-200/70 bg-white p-3.5"
                >
                  <p className="text-xs font-semibold text-slate-900">
                    {item.autoNode.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.autoNode.detail}
                  </p>
                  <p className="mt-2 text-[11px] font-medium text-sky-700">
                    {item.autoNode.pipe}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Lane 3: Human Decision */}
          <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white">
                  <UserCheck className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Human Decision
                  </h3>
                  <p className="text-[11px] text-slate-500">คนตัดสินใจจุดสำคัญ</p>
                </div>
              </div>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                {activeRole.humanNodes.length}
              </span>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {activeRole.humanNodes.map((node, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200/80 bg-white p-3.5"
                >
                  <p className="text-xs font-semibold text-slate-900">
                    {node.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {node.detail}
                  </p>
                </div>
              ))}

              <div className="mt-2 rounded-xl border border-dashed border-slate-300 bg-white/80 p-3.5">
                <p className="text-[11px] font-semibold text-slate-700">
                  Flow Handshake
                </p>
                <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span>AI Agent คิดและร่าง</span>
                  <ArrowRight className="h-3 w-3 text-blue-600" strokeWidth={2} />
                  <span>Automation ซิงก์ระบบ</span>
                  <ArrowRight className="h-3 w-3 text-blue-600" strokeWidth={2} />
                  <span>คนอนุมัติปิดดีล</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>
            พร้อมสร้างใบเสนอราคาและข้อเสนอโครงการจาก Workflow นี้ได้ทันทีในหน้า AI Proposal
          </span>
          <Link
            href="/proposals"
            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            ไปสร้าง AI Proposal & ใบเสนอราคา
          </Link>
        </div>
      </section>
    </div>
  );
}
