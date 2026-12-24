'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Briefcase,
  CalendarPlus,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Cpu,
  FileText,
  Headphones,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Lock,
  Mic,
  ScrollText,
  Send,
  Settings,
  Sparkles,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AgentBadge } from './AgentBadge';
import { WorkspaceAuthControls } from './auth/WorkspaceAuthControls';
import { HelpTip } from './HelpTip';
import { MainConciergeBot } from './MainConciergeBot';
import { InAppBrowserBanner } from './shell/InAppBrowserBanner';
import { OnboardingWizard } from './shell/OnboardingWizard';
import { SettingsBackupModal } from './shell/SettingsBackupModal';
import { useDialogFocus } from './shell/useDialogFocus';
import {
  downloadDealIcs,
  formatCompactThb,
  formatNoticeMessage,
  localTodayIsoDate,
} from '@/lib/formatters';
import { INDUSTRY_PRESETS } from '@/lib/industryPresets';
import { getAiModeDisplayLabel } from '@/lib/kieClient';
import {
  computeA6FollowUpNotifications,
  type A6Notification,
} from '@/lib/managerPipelineAudit';
import { useSalesOS } from '@/lib/store';
import { navKeyFromHref } from '@/lib/v3/i18n';
import type { AgentId, AgentStageGroup, Deal } from '@/lib/types';

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  title: string;
  stageGroup: AgentStageGroup;
  isOnTop?: boolean;
  /** Route keeps its title/guide but is not listed in sidebar or mobile quick-links. */
  hidden?: boolean;
  agent?: AgentId;
  secondaryAgent?: AgentId;
  monoTag?: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  help: {
    what: string;
    when: string;
    result: string;
  };
  guideSteps: string[];
}

const NAV_GROUPS: Array<{
  id: AgentStageGroup;
  label: string;
  badge?: string;
}> = [
  { id: 'command', label: 'COMMAND' },
  { id: 'first', label: 'FIRST MEETING' },
  { id: 'proposal', label: 'PROPOSAL' },
  { id: 'conclusion', label: 'CRM ADD-ON', badge: 'ADD-ON' },
  { id: 'development', label: 'DEVELOPMENT', badge: 'PRO' },
];

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Dashboard พัฒนาเซลล์',
    mobileLabel: 'ภาพรวม',
    title: 'Dashboard พัฒนาเซลล์ (A1)',
    stageGroup: 'command',
    agent: 'A1',
    icon: LayoutDashboard,
    help: {
      what: 'หน้าสรุปผลงานพัฒนาทักษะเซลล์ รายบุคคลและทั้งทีม จากบันทึกประชุม A4 (แยกส่วน CRM Pipeline เป็น Add-on เพื่อไม่ซ้ำซ้อนกับ CRM เดิม)',
      when: 'เปิดดูช่วงเช้าและก่อนประชุมโค้ชทีมประจำสัปดาห์',
      result: 'เห็นคะแนนการคุยจริง จุดแข็ง-จุดอ่อน และประเด็นควรปรับที่มีหลักฐานอ้างอิง พร้อมปุ่มเปิดดู CRM Pipeline Add-on ได้ใน 1 คลิก',
    },
    guideSteps: [
      'ตรวจผลงานทีมขายและอันดับคะแนนคอลจริงจากบันทึกประชุม A4 Hub',
      'ดู 3 แนวทางโค้ชทีมที่ลงมือได้ทันทีและสาเหตุปิดไม่ได้ 3 แกน (คน / สินค้า / ราคา)',
      'หากต้องการดูตัวเลข CRM Pipeline Value ให้กดสวิตช์ "แสดง CRM Pipeline (A5 Add-on)" ด้านบน',
      'กดปุ่ม สรุป Master Brief ลงชีท เพื่อส่งออกไฟล์ CSV รวมประวัติลูกค้าทุกดีล',
    ],
  },
  {
    href: '/xray',
    label: 'Workflow X-Ray',
    mobileLabel: 'X-Ray',
    title: 'AI Workflow X-Ray',
    stageGroup: 'command',
    monoTag: 'X-Ray',
    icon: Cpu,
    help: {
      what: 'ผังไหลข้อมูลจริงจาก A4 -> A5-A10 พร้อมเครื่องมือสแกนคอขวดและคำนวณ ROI รายสัปดาห์',
      when: 'ใช้ตรวจภาพรวมการเชื่อมต่อระบบ AI Agents และคำนวณจุดคุ้มทุนของทีมขาย',
      result: 'เห็นจำนวนรายการจริงในแต่ละ Agent, ตัวเลข ROI คืนทุน และส่งออก Blueprint (.md/.json) ได้ทันที',
    },
    guideSteps: [
      'ตรวจผังการไหลข้อมูล A4 Recorder Hub -> A5-A10 พร้อมตัวเลขรายการจริงในระบบ',
      'เลือกกลุ่มธุรกิจ ปรับขนาดทีม (1-500 คน) และเลือกคอขวดที่กำลังเจออยู่ตอนนี้',
      'ดูตัวเลข ROI สดด้านบน (ชั่วโมงที่ประหยัด/สัปดาห์, มูลค่าประหยัด/เดือน และวันคืนทุน)',
      'กด Export Markdown / JSON เพื่อส่งให้ลูกค้า หรือส่ง Workflow เข้า CRM & Team',
    ],
  },
  {
    href: '/prep?tab=research',
    label: 'เตรียมก่อนพบลูกค้า',
    mobileLabel: 'A2 ก่อนพบ',
    title: 'เตรียมก่อนพบลูกค้า (A2)',
    stageGroup: 'first',
    agent: 'A2',
    icon: Compass,
    help: {
      what: 'สร้าง Pre-Meeting Brief 1 หน้าและดึง Client Intel จริงก่อนพบลูกค้า (A2)',
      when: 'ใช้ก่อนเข้าประชุม First Meeting 15 นาทีเพื่อเตรียมคำถามและข้อมูลลูกค้าให้ตรงประเด็น',
      result: 'ได้ Brief แยกป้าย Source/Confidence ชัดเจน สามารถคัดลอก พิมพ์ หรือผูกเก็บไว้กับ Deal ใน CRM ได้ทันที',
    },
    guideSteps: [
      'กรอกชื่อบริษัทลูกค้า เว็บไซต์/เพจ และโน้ตหรือข้อความจากลูกค้า',
      'กด Generate Client Intel เพื่อดึงข้อมูลจริงและวิเคราะห์ด้วย AI',
      'ตรวจผล Brief 5 ส่วนพร้อมป้ายแหล่งข้อมูลและกดผูกกับ Deal ใน CRM',
    ],
  },
  {
    href: '/prep?tab=match',
    label: 'จับคู่สินค้า & Case',
    mobileLabel: 'A3 จับคู่',
    title: 'จับคู่สินค้า & Case (A3)',
    stageGroup: 'first',
    agent: 'A3',
    icon: Sparkles,
    help: {
      what: 'จับคู่สินค้า แพ็กเกจ และ Case Study จากคลัง KB ให้ตรงกับ Pain Point ของลูกค้า (A3)',
      when: 'ใช้หลังได้ Pain Point จากหน้า A2 หรือ A4 เพื่อเลือกสินค้าและเคสอ้างอิงที่ปิดการขายได้จริง',
      result: 'ได้รายการสินค้า/เคสที่แนะนำพร้อมเหตุผล 1 บรรทัดและระดับความพร้อมของความรู้ทีม (Knowledge Level)',
    },
    guideSteps: [
      'เลือกดีลลูกค้าหรือกรอก Pain Points ที่ลูกค้ากำลังเจอ',
      'ตรวจรายการสินค้าและ Case Study ที่ระบบจับคู่ให้อัตโนมัติจากคลัง KB',
      'ส่งต่อไปสร้างใบเสนอราคา 3 แพ็กเกจในหน้า Proposal ได้ทันที',
    ],
  },
  {
    href: '/record',
    label: 'บันทึกประชุม (Hub)',
    mobileLabel: 'อัดเสียง',
    title: 'บันทึกประชุม (Hub)',
    stageGroup: 'first',
    agent: 'A4',
    icon: Mic,
    help: {
      what: 'ศูนย์กลางเก็บข้อมูลการประชุม (A4 Hub) แยก First Meeting และ Proposal Meeting เพื่อส่งต่อให้ A5, A6, A8 และ A10 อัตโนมัติ',
      when: 'ใช้ทันทีหลังจบสายหรือประชุมกับลูกค้า เพื่อสรุป MoM, ข้อโต้แย้ง, คำถามที่ติด และคะแนนทักษะ',
      result: 'บันทึก 1 ครั้งสร้างร่าง CRM Draft (A5), อัปเดตแผนโค้ช (A8) และป้อนข้อมูลให้ A6 และ A10 ทันที',
    },
    guideSteps: [
      'เลือกประเภทการประชุม: First Meeting (สำรวจปัญหา) หรือ Proposal Meeting (เสนอราคา & ปิดดีล)',
      'เลือกดีลและเซลส์ที่เกี่ยวข้อง กดอัดเสียง อัปโหลดไฟล์ หรือวางโน้ตการประชุม',
      'ตรวจสอบสรุป MoM ข้อโต้แย้ง คำถามที่เซลส์ตอบไม่ได้ และคะแนนทักษะ 4 แกน',
      'กด Save to Data Hub เพื่อส่งร่างอัปเดตไปที่ A5 Auto-CRM และป้อนข้อมูลให้ A6, A8 และ A10 อัตโนมัติ',
    ],
  },
  {
    href: '/proposals',
    label: 'Proposal & ใบเสนอราคา',
    mobileLabel: 'Proposal',
    title: 'Proposal & ใบเสนอราคา (A3)',
    stageGroup: 'proposal',
    agent: 'A3',
    icon: FileText,
    help: {
      what: 'ห้องสร้างข้อเสนอโครงการ (B2B Proposal) และใบเสนอราคา 3 แพ็กเกจ พร้อมแถบแนะนำจาก A3 Matcher และคำนวณภาษี',
      when: 'ใช้หลังจบรอบ First Meeting หรือก่อนเข้าประชุมเสนอราคา (Proposal Meeting)',
      result: 'ดึงข้อมูลจาก CRM + KB มาสร้างเอกสารพร้อม Margin Guard, Print/PDF และข้อความส่ง LINE/Email',
    },
    guideSteps: [
      'เลือกดีลลูกค้าจาก Pipeline CRM ด้านบนเพื่อให้ระบบดึง Pain Points และมูลค่าดีลมาเติมให้อัตโนมัติ',
      'ตรวจแถบ Recommended จาก A3 Matcher เพื่อเลือกแพ็กเกจ Standard / Recommended / Enterprise ให้ตรงโจทย์',
      'ปรับส่วนลดพร้อมตรวจ Margin Guard (เตือนเมื่อลดเกิน 10% หรือต่ำกว่า Floor) และโหมดภาษีตามอุตสาหกรรม',
      'กด Print / Export PDF หรือคัดลอกข้อความส่งพร้อมใบเสนอราคาทาง LINE / Email ได้ใน 1 คลิก',
    ],
  },
  {
    href: '/insights?tab=winloss',
    hidden: true,
    label: 'แจ้งเตือนติดตามลูกค้า',
    mobileLabel: 'A6 ติดตาม',
    title: 'Follow-Up & Win/Loss (A6)',
    stageGroup: 'proposal',
    agent: 'A6',
    icon: BarChart3,
    help: {
      what: 'ติดตามดีลที่ใกล้ครบกำหนด แจ้งเตือนเข้า LINE และวิเคราะห์สาเหตุดีลชนะ-แพ้จากหลักฐานจริงในบันทึกประชุม A4 (A6)',
      when: 'ใช้ติดตามดีลหลังส่ง Proposal และทบทวนรายสัปดาห์เพื่อปิดจุดรั่วของทีมขาย',
      result: 'เห็นเหตุผลแพ้-ชนะพร้อมลิงก์หลักฐาน A4 และแยกชัดเจนเมื่อกลุ่มตัวอย่างน้อยกว่า 3',
    },
    guideSteps: [
      'ตรวจตารางดีลที่ปิดได้และหลุดดีล พร้อมเหตุผลและหลักฐานจากบันทึกประชุม A4',
      'กรองข้อมูลตามช่วงเวลา (7/30/90 วัน) หรือ Stage การประชุม',
      'คลิกลิงก์บันทึกประชุมเพื่อตรวจคำพูดต้นทางของลูกค้าใน A4',
    ],
  },
  {
    href: '/insights?tab=brief',
    hidden: true,
    label: 'สรุปข้อมูลลูกค้า 1 หน้า',
    mobileLabel: 'A7 Brief',
    title: 'One-Page Account Brief (A7)',
    stageGroup: 'proposal',
    agent: 'A7',
    icon: ScrollText,
    help: {
      what: 'สรุปข้อมูลลูกค้า 1 หน้า (One-Page Account Brief) รวมโปรไฟล์บริษัท Pain Point ข้อโต้แย้ง และประวัติประชุมจาก A4 (A7)',
      when: 'ใช้ก่อนเข้าพบผู้บริหาร ส่งต่อบัญชีข้ามทีม หรือปรับโครงสร้างหัวข้อ Brief ให้เหมาะกับธุรกิจ',
      result: 'ได้ Account Brief 1 หน้าที่อ่านจบใน 1 นาที พร้อมส่งออกหรือปรับ Template ได้ทันที',
    },
    guideSteps: [
      'เลือกดีลลูกค้าที่ต้องการดูสรุปข้อมูลแบบ 1 หน้า',
      'ตรวจหัวข้อสำคัญจากข้อมูลจริงใน A2 Intel และบันทึกประชุม A4',
      'ปรับเพิ่ม-ลดหัวข้อ Template หรือคัดลอกส่งต่อให้ทีมที่เกี่ยวข้องได้ทันที',
    ],
  },
  {
    href: '/crm',
    label: 'Auto-CRM & Pipeline',
    mobileLabel: 'CRM',
    title: 'Auto-CRM & Pipeline (A5)',
    stageGroup: 'conclusion',
    agent: 'A5',
    icon: Briefcase,
    help: {
      what: 'ตารางและบอร์ด Kanban จัดการดีล (CRM Add-on) พร้อม Drawer ตรวจร่างอัปเดต CRM (A5 Draft Diff) จากบันทึกประชุม A4',
      when: 'ใช้เมื่อต้องการจัดการ Pipeline ในตัว หรือตรวจ Diff ก่อนกด Apply อัปเดตดีลจาก A4',
      result: 'อัปเดต Stage, BANT, Pain Points และวันนัดติดตามจาก A4 ได้แม่นยำพร้อมบันทึกประวัติทุกครั้ง',
    },
    guideSteps: [
      'ตรวจรายการร่าง CRM Draft (A5) ที่รอการอนุมัติเพื่อดู Diff ค่าเดิมเทียบค่าใหม่ก่อนกด Apply',
      'สลับมุมมองตารางและ Kanban เพื่อย้าย Stage ดีล (กรณีย้ายเป็นหลุดดีลระบบจะบันทึกเหตุผลลง A6 อัตโนมัติ)',
      'คลิกแถวลูกค้าเพื่อเปิด Deal Inspector ดู Pre-Meeting Brief, ข้อความ 3 โทน และบทตอบข้อโต้แย้ง',
      'นำเข้า Lead จาก CSV หรือ Export รายชื่อกลุ่ม Hot/Warm/Cold ส่งต่อทีม Marketing ได้ทันที',
    ],
  },
  {
    href: '/team?tab=coaching',
    label: 'โค้ชทีมขาย (Manager)',
    mobileLabel: 'A8 โค้ชทีม',
    title: 'โค้ชทีมขาย 30-60-90 (A8)',
    stageGroup: 'development',
    isOnTop: true,
    agent: 'A8',
    icon: Users,
    help: {
      what: 'แผนพัฒนาทีมขาย 30-60-90 วันรายบุคคลสำหรับ Manager ที่สร้างจากคะแนนทักษะจริงในบันทึกประชุม A4 (A8)',
      when: 'ใช้ประชุม 1-on-1 รายสัปดาห์กับพนักงานขายแต่ละคน',
      result: 'เห็นจุดแข็ง-จุดอ่อนรายคนและส่งข้อโต้แย้งที่พลาดไปซ้อมต่อใน A10 AI Role-Play Coach ได้ทันที',
    },
    guideSteps: [
      'ตรวจอันดับทีมขายและเปิดดูการ์ดแผน 30-60-90 วันรายบุคคลจากบันทึกประชุม A4',
      'คลิก โค้ช 1-on-1 เพื่อตรวจจุดแข็ง-จุดอ่อนและติ๊กความคืบหน้า',
      'ส่งข้อโต้แย้งของคนนั้นไปซ้อมต่อใน A10 AI Role-Play Coach',
    ],
  },
  {
    href: '/insights?tab=business',
    hidden: true,
    label: 'ที่ปรึกษาธุรกิจ 4 มิติ',
    mobileLabel: 'A9 ธุรกิจ',
    title: 'ที่ปรึกษาธุรกิจ 4 มิติ (A9)',
    stageGroup: 'development',
    isOnTop: true,
    agent: 'A9',
    icon: Lightbulb,
    help: {
      what: 'ข้อเสนอแนะเชิงกลยุทธ์ 4 มิติ (Product / Service / Pricing / Promotion) จากข้อมูลเสียงลูกค้าจริง (A9)',
      when: 'ใช้ประชุมผู้บริหารเพื่อปรับแพ็กเกจ ราคา สินค้า และโปรโมชันให้ขายง่ายขึ้น',
      result: 'ได้ข้อเสนอแนะที่มีหลักฐานอ้างอิงและสามารถกด Mark as Actioned เพื่อติดตามผลได้',
    },
    guideSteps: [
      'ตรวจข้อเสนอแนะ 4 คอลัมน์: Product / Service / Pricing / Promotion',
      'กดดูหลักฐานคำพูดลูกค้าต้นทางจากบันทึกประชุม A4',
      'กด Mark as Actioned เมื่อทีมนำข้อเสนอแนะไปดำเนินการแล้ว',
    ],
  },
  {
    href: '/roleplay',
    label: 'AI Role-Play Coach',
    mobileLabel: 'ซ้อมขาย',
    title: 'AI Role-Play Coach (A10)',
    stageGroup: 'development',
    isOnTop: true,
    agent: 'A10',
    icon: Headphones,
    help: {
      what: 'ห้องซ้อมการขายและ Cold Call กับลูกค้า AI โดยดึงโจทย์จากข้อโต้แย้งจริงใน A4 (ปกปิดชื่อลูกค้าตาม PDPA)',
      when: 'ใช้ซ้อมก่อนเข้าพบลูกค้ารายใหญ่ หรือซ้อมแก้มือจากข้อโต้แย้งที่พลาดในสายจริง',
      result: 'ได้คะแนนประเมิน 4 แกนแบบเรียลไทม์ (เกณฑ์ผ่าน 80+) พร้อมบันทึกประวัติพัฒนาการรายคน',
    },
    guideSteps: [
      'เลือกโจทย์ซ้อมจากข้อโต้แย้งจริงในบันทึกประชุม A4 หรือเลือกโหมด Discovery / Cold Call 15 วินาที',
      'เลือกระดับตำแหน่งผู้ซื้อ (C-Level / Manager / จัดซื้อ / Staff) ให้ตรงสถานการณ์จริง',
      'พิมพ์คำตอบหรือกดปุ่มไมโครโฟนเพื่อโต้ตอบภาษาไทย พร้อมติดตามคะแนน 4 แกนด้านขวา',
      'บันทึกผลซ้อมเข้าประวัติทีมขาย (เกณฑ์ผ่าน 80+) เพื่อใช้วัดผลในหน้า A8 โค้ชทีมขาย',
    ],
  },
];

const FOLLOWUP_DAYS_KEY = 'cso.a6.followup_days';
const FOLLOWUP_DAY_OPTIONS = [3, 5, 7];

const A6_REASON_LABELS: Record<A6Notification['reason'], string> = {
  post_meeting_no_update: 'ประชุมแล้วยังไม่อัปเดต',
  overdue_followup: 'เลยกำหนดติดตาม',
  stale_deal: 'ดีลนิ่งนาน',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    hydrated,
    storageBlocked,
    storageQuotaWarning,
    aiMode,
    kieSettings,
    persona,
    activePreset,
    completenessPct,
    onboarding,
    knowledge,
    deals,
    meetingRecords,
    crmDrafts,
    markDealContacted,
    openDrawer,
    setOpenDrawer,
    packageTier,
    setPackageTier,
    locale,
    setLocale,
    t,
    tenantIndustry,
    adminUnlocked,
    setTenantIndustry,
    supabaseConfigured,
    cloudSession,
    cloudSyncStatus,
    signOutCloud,
  } = useSalesOS();

  const [storageNoticeDismissed, setStorageNoticeDismissed] = useState(false);
  const [quotaNoticeDismissed, setQuotaNoticeDismissed] = useState(false);
  const [onboardingDismissedInSession, setOnboardingDismissedInSession] =
    useState(false);
  const [noticeChannel, setNoticeChannel] = useState<
    'slack' | 'telegram' | 'line'
  >('line');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [linePushLoading, setLinePushLoading] = useState(false);
  const [linePushFeedback, setLinePushFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const handleSendLineFollowUpAlert = async () => {
    setLinePushLoading(true);
    setLinePushFeedback(null);
    try {
      const res = await fetch('/api/a6/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deals,
          today: localTodayIsoDate(0),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        sent?: boolean;
        dryRun?: boolean;
        summary?: string;
        message?: string;
        error?: string;
      };
      if (res.ok && json.ok) {
        setLinePushFeedback({
          ok: true,
          text:
            json.summary ||
            (json.sent
              ? 'ส่งแจ้งเตือนเข้า LINE เรียบร้อยแล้ว'
              : 'ตรวจสอบแจ้งเตือนเรียบร้อย (Dry Run)'),
        });
      } else {
        setLinePushFeedback({
          ok: false,
          text:
            json.message ||
            json.error ||
            'ส่งแจ้งเตือน LINE ไม่สำเร็จ กรุณาเข้าสู่ระบบก่อนใช้งาน',
        });
      }
    } catch {
      setLinePushFeedback({
        ok: false,
        text: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์แจ้งเตือน A6 ได้ในขณะนี้',
      });
    } finally {
      setLinePushLoading(false);
    }
  };

  const normalizedPath = useMemo(() => {
    if (!pathname || pathname === '/') return '/';
    return pathname.replace(/\/+$/, '') || '/';
  }, [pathname]);

  const [currentTabQuery, setCurrentTabQuery] = useState<string>('');

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncTab = () => {
      const sp = new URLSearchParams(window.location.search);
      setCurrentTabQuery(sp.get('tab') || '');
    };
    syncTab();
    window.addEventListener('popstate', syncTab);
    window.addEventListener('cso:navtab', syncTab);
    return () => {
      window.removeEventListener('popstate', syncTab);
      window.removeEventListener('cso:navtab', syncTab);
    };
  }, [pathname]);

  const isNavItemActive = (href: string): boolean => {
    const [basePath, qs] = href.split('?');
    if (normalizedPath !== basePath) return false;
    if (!qs) return true;
    const targetTab = new URLSearchParams(qs).get('tab') || '';
    if (!currentTabQuery) {
      return (
        targetTab === 'research' ||
        targetTab === 'winloss' ||
        targetTab === 'coaching'
      );
    }
    return currentTabQuery === targetTab;
  };

  const activeNav = useMemo(
    () => NAV_ITEMS.find((item) => isNavItemActive(item.href)) ?? NAV_ITEMS[0],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [normalizedPath, currentTabQuery]
  );

  const isOnTopPage = Boolean(activeNav.isOnTop);
  const activeTitle = activeNav.title;

  // Auto-open OnboardingWizard ONLY when hydrated && onboarding === null && on '/' && not dismissed in this session
  const shouldAutoOpenOnboarding =
    hydrated &&
    onboarding === null &&
    normalizedPath === '/' &&
    !onboardingDismissedInSession &&
    openDrawer === 'none';

  const isOnboardingOpen =
    openDrawer === 'persona' ||
    openDrawer === 'onboarding' ||
    shouldAutoOpenOnboarding;

  const closeDrawer = () => setOpenDrawer('none');
  const handleCloseOnboarding = () => {
    setOnboardingDismissedInSession(true);
    if (openDrawer === 'persona' || openDrawer === 'onboarding') {
      setOpenDrawer('none');
    }
  };

  const noticesDialogRef = useDialogFocus(
    openDrawer === 'notices',
    closeDrawer
  );
  const guideDialogRef = useDialogFocus(openDrawer === 'guide', closeDrawer);

  const [followUpDays, setFollowUpDays] = useState(5);

  React.useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(FOLLOWUP_DAYS_KEY));
      if (FOLLOWUP_DAY_OPTIONS.includes(saved)) setFollowUpDays(saved);
    } catch {
      // Storage blocked: keep the default for this session.
    }
  }, []);

  const handleFollowUpDaysChange = (days: number) => {
    setFollowUpDays(days);
    try {
      window.localStorage.setItem(FOLLOWUP_DAYS_KEY, String(days));
    } catch {
      // Storage blocked: the choice still applies to this session.
    }
  };

  // The clock is read after mount only, so SSR and the first client render agree (0 / empty).
  const [now, setNow] = useState<Date | null>(null);
  React.useEffect(() => {
    setNow(new Date());
  }, [deals, meetingRecords, openDrawer]);

  const a6Notices = useMemo(
    () =>
      now
        ? computeA6FollowUpNotifications(deals, meetingRecords, followUpDays, now)
        : [],
    [deals, meetingRecords, followUpDays, now]
  );

  // Compute notification buckets cleanly using dynamic today date
  const { overdueDeals, todayDeals, coldDeals, badgeCount } = useMemo(() => {
    const overdue: Deal[] = [];
    const today: Deal[] = [];
    const cold: Deal[] = [];

    if (!now) {
      return { overdueDeals: overdue, todayDeals: today, coldDeals: cold, badgeCount: 0 };
    }
    const todayIso = localTodayIsoDate(0, now);

    // A deal already listed under A6 is not repeated in the date buckets.
    const a6DealIds = new Set(a6Notices.map((n) => n.dealId));

    deals.forEach((deal) => {
      if (deal.stage === 'won' || deal.stage === 'lost') return;
      if (a6DealIds.has(deal.id)) return;
      if (deal.isOverdue || deal.nextFollowUpDate < todayIso) {
        overdue.push(deal);
      } else if (deal.nextFollowUpDate === todayIso) {
        today.push(deal);
      } else if (deal.temp === 'cold') {
        cold.push(deal);
      }
    });

    return {
      overdueDeals: overdue,
      todayDeals: today,
      coldDeals: cold,
      badgeCount: a6Notices.length + overdue.length + today.length,
    };
  }, [deals, a6Notices, now]);

  const pendingDraftCount = useMemo(
    () => crmDrafts.filter((d) => d.status === 'draft').length,
    [crmDrafts]
  );

  const handleCopyNotice = async (deal: Deal) => {
    const text = formatNoticeMessage(deal, noticeChannel);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedId(deal.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const isAiActive = aiMode === 'kie-ai';
  const aiModeLabel = getAiModeDisplayLabel(aiMode, kieSettings);
  const sidebarAiShortLabel =
    aiModeLabel === 'AI (Gemini)'
      ? 'Gemini'
      : aiModeLabel === 'AI (OpenAI)'
      ? 'OpenAI'
      : aiModeLabel === 'AI (Kie.ai)'
      ? 'Kie.ai'
      : 'Template';
  const aiBadgeClass = isAiActive
    ? 'border-blue-200 bg-blue-50 text-blue-700'
    : 'border-slate-200 bg-slate-100 text-slate-700';
  const aiDotClass = isAiActive
    ? aiModeLabel === 'AI (Gemini)'
      ? 'bg-emerald-500'
      : 'bg-blue-600'
    : 'bg-slate-400';

  const kbItemCount =
    knowledge.productFiles.length + knowledge.caseStudies.length;

  if (
    normalizedPath === '/login' ||
    normalizedPath === '/welcome' ||
    normalizedPath === '/how-to' ||
    normalizedPath.startsWith('/q/') ||
    normalizedPath.startsWith('/invite/')
  ) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#F8FAFC] text-[#09090B]">
      {/* Studio 258px Desktop Sidebar — Fits A1-A10 cleanly at 1440x800 */}
      <aside className="sticky top-0 hidden h-screen w-[258px] shrink-0 flex-col border-r border-[#E2E8F0] bg-white md:flex print:hidden">
        {/* Brand Header */}
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-[#E2E8F0]/80 px-4">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white shadow-xs">
            <Layers className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] leading-tight font-semibold tracking-tight text-[#09090B]">
              {t('brand.name')}
            </p>
            <p className="truncate text-[10.5px] leading-tight text-[#475569]">
              {t('brand.tagline')}
            </p>
          </div>
        </div>

        {/* Navigation Links (5 Agent Stage Groups — A1 to A10 visible without cutoff) */}
        <nav
          className="flex-1 space-y-2 overflow-y-auto px-2.5 py-2"
          aria-label={t('nav.main')}
        >
          {NAV_GROUPS.map((group, groupIdx) => {
            const items = NAV_ITEMS.filter(
              (i) => i.stageGroup === group.id && !i.hidden
            );
            return (
              <div
                key={group.id}
                className={
                  groupIdx > 0 ? 'border-t border-[#E2E8F0]/70 pt-2' : ''
                }
              >
                <div className="mb-1 flex items-center justify-between px-2">
                  <p className="text-[10px] leading-none font-semibold tracking-wider text-slate-400 uppercase">
                    {group.label}
                  </p>
                  {group.badge ? (
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] leading-none font-semibold tracking-wide ${
                        group.badge === 'PRO'
                          ? 'border-blue-200 bg-[#EFF4FF] text-[#1D4ED8]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                      }`}
                    >
                      {group.badge}
                    </span>
                  ) : null}
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = isNavItemActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => {
                          const [, qs] = item.href.split('?');
                          const tabVal = qs ? new URLSearchParams(qs).get('tab') || '' : '';
                          setCurrentTabQuery(tabVal);
                          if (typeof window !== 'undefined') {
                            window.setTimeout(() => {
                              window.dispatchEvent(new CustomEvent('cso:navtab', { detail: { tab: tabVal } }));
                            }, 0);
                          }
                        }}
                        className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] leading-snug transition-colors ${
                          isActive
                            ? 'bg-[#EFF4FF] font-semibold text-[#1D4ED8]'
                            : 'font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#09090B]'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                            isActive
                              ? 'text-[#1D4ED8]'
                              : 'text-slate-400 group-hover:text-[#09090B]'
                          }`}
                          strokeWidth={1.75}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {item.label}
                        </span>
                        <div className="ml-auto flex shrink-0 items-center gap-1">
                          {item.href === '/crm' && pendingDraftCount > 0 ? (
                            <span
                              title="ร่าง CRM Draft รอตรวจ"
                              className="rounded-full bg-[#EFF4FF] px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold text-[#1D4ED8] tabular-nums"
                            >
                              {pendingDraftCount}
                            </span>
                          ) : null}
                          {item.isOnTop && packageTier === 'core' ? (
                            <Lock
                              className="h-3 w-3 shrink-0 text-slate-400"
                              strokeWidth={1.75}
                            />
                          ) : null}
                          {item.agent ? (
                            <AgentBadge
                              agent={item.agent}
                              secondaryAgent={item.secondaryAgent}
                              variant="nav"
                              active={isActive}
                            />
                          ) : item.monoTag ? (
                            <span
                              className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] leading-none font-medium tabular-nums ${
                                isActive
                                  ? 'border-blue-200 bg-transparent text-[#1D4ED8]'
                                  : 'border-[#E2E8F0] bg-transparent text-slate-400 group-hover:border-slate-300 group-hover:text-[#475569]'
                              }`}
                            >
                              {item.monoTag}
                            </span>
                          ) : null}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Compact Bottom Strip: 40px Package Preview + 1-Row KB & AI Status */}
        <div className="shrink-0 space-y-1.5 border-t border-[#E2E8F0] bg-[#F8FAFC]/60 p-2.5">
          {/* Sleek 1-Row 40px Package Preview Summary Strip */}
          <button
            type="button"
            onClick={() =>
              setPackageTier((prev) => (prev === 'full' ? 'core' : 'full'))
            }
            title={
              packageTier === 'full'
                ? 'กำลังพรีวิว Pro 9,900/ด. (คลิกเพื่อสลับเป็น Beginner 6,000/ด.)'
                : 'กำลังพรีวิว Beginner 6,000/ด. (คลิกเพื่อสลับเป็น Pro 9,900/ด.)'
            }
            className="flex h-10 w-full items-center justify-between gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-left transition-colors hover:border-[#1D4ED8]/40 hover:bg-[#EFF4FF]/60"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
              />
              <span className="truncate text-[11px] font-semibold text-[#09090B] tabular-nums">
                {packageTier === 'full'
                  ? 'แพ็กเกจ Pro · 9,900/ด.'
                  : 'แพ็กเกจ Beginner · 6,000/ด.'}
              </span>
            </span>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] leading-none font-semibold ${
                packageTier === 'full'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'bg-slate-100 text-[#475569]'
              }`}
            >
              {packageTier === 'full' ? 'Pro' : 'Core'}
            </span>
          </button>

          {/* Compact 1-Row KB Readiness + AI Mode / Settings */}
          <div className="flex h-8 items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setOpenDrawer('onboarding')}
              title={
                persona.companyName.trim()
                  ? `${persona.companyName} · ${activePreset.label} · KB ${kbItemCount}`
                  : t('shell.pickIndustry', { n: INDUSTRY_PRESETS.length })
              }
              className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-medium text-[#475569] transition-colors hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]"
            >
              <span className="truncate">{activePreset.label}</span>
              <span className="ml-auto shrink-0 font-semibold text-[#1D4ED8] tabular-nums">
                {completenessPct}%
              </span>
            </button>
            <button
              type="button"
              onClick={() => setOpenDrawer('settings')}
              title={`${aiModeLabel} · ${t('shell.aiSettings')}`}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors hover:opacity-90 ${aiBadgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${aiDotClass}`} />
              <span>{sidebarAiShortLabel}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 max-w-full flex-1 flex-col">
        {/* Studio 56px Topbar — Generous Title Space & Consolidated Utility Controls */}
        <header
          data-print-hide="true"
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 px-3.5 backdrop-blur-md md:px-6 print:hidden"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white md:hidden">
              <Layers className="h-3.5 w-3.5" strokeWidth={2} />
            </div>
            {activeNav.agent ? (
              <AgentBadge
                agent={activeNav.agent}
                secondaryAgent={activeNav.secondaryAgent}
                variant="header"
                className="hidden shrink-0 sm:inline-flex"
              />
            ) : null}
            <h1 className="truncate text-[14px] leading-snug font-semibold tracking-tight text-[#09090B] sm:text-[15px]">
              {activeTitle}
            </h1>
            <HelpTip
              title={activeTitle}
              what={activeNav.help.what}
              when={activeNav.help.when}
              result={activeNav.help.result}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
            {/* Tenant Industry: locked compact badge (switcher only with ?admin=1) */}
            {adminUnlocked ? (
              <div
                role="group"
                aria-label="Admin industry switcher"
                className="hidden items-center rounded-lg border border-blue-200 bg-[#EFF4FF] p-0.5 md:inline-flex"
              >
                {(['B2B', 'B2C'] as const).map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => setTenantIndustry(ind)}
                    aria-pressed={tenantIndustry === ind}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                      tenantIndustry === ind
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : 'text-[#1D4ED8] hover:bg-white'
                    }`}
                  >
                    {ind}
                  </button>
                ))}
              </div>
            ) : (
              <span
                title={t('top.industryLockedHint')}
                className="hidden h-8 items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#475569] lg:inline-flex"
              >
                <Lock className="h-3 w-3 text-slate-400" strokeWidth={2} />
                <span className="hidden 2xl:inline">{t('top.industry')}:</span>
                <span>{tenantIndustry}</span>
              </span>
            )}

            {/* Cloud Auth / Guest Sandbox Controls */}
            <WorkspaceAuthControls
              supabaseConfigured={supabaseConfigured}
              session={cloudSession}
              syncStatus={cloudSyncStatus}
              onSignOut={() => {
                void signOutCloud();
              }}
            />

            {/* TH | EN pill (compact, visible xl+) */}
            <div
              role="group"
              aria-label={t('top.localeLabel')}
              className="hidden items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 xl:inline-flex"
            >
              {(['th', 'en'] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setLocale(lng)}
                  aria-pressed={locale === lng}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase transition-colors ${
                    locale === lng
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#09090B]'
                  }`}
                >
                  {lng}
                </button>
              ))}
            </div>

            {/* Honest AI Mode Pill + HelpTip (2xl+ only; sidebar footer always displays live AI status) */}
            <div className="hidden items-center gap-1 2xl:inline-flex">
              <button
                type="button"
                onClick={() => setOpenDrawer('settings')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors hover:opacity-90 ${aiBadgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${aiDotClass}`} />
                <span>{aiModeLabel}</span>
              </button>
              <HelpTip
                title="สถานะการทำงาน AI ปัจจุบัน"
                what="Smart Template คือสูตรข้อความสำเร็จรูปโดยไม่ได้เรียก AI ส่วน AI (Gemini), AI (Kie.ai) และ AI (OpenAI) คือการเชื่อมต่อโมเดลจริงด้วย Gemini API (ฟรี/เสียเงิน) หรือ Kie.ai / OpenAI Key"
                when="สังเกตป้ายนี้เพื่อทราบว่าผลลัพธ์มาจากเทมเพลตหรือโมเดล AI จริง"
                result="คลิกที่ป้ายเพื่อเปิดหน้าตั้งค่าผู้ให้บริการ API Key และสำรองข้อมูล"
              />
            </div>

            {/* Compact Utility Cluster: KB, Notifications, Settings, ? คู่มือหน้านี้ */}
            <div className="flex items-center gap-1.5">
              {/* Persona & KB Wizard Trigger */}
              <button
                type="button"
                onClick={() => setOpenDrawer('onboarding')}
                aria-label={t('shell.bizKb.aria')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#09090B] transition-colors hover:border-[#1D4ED8]/40 hover:bg-[#EFF4FF] hover:text-[#1D4ED8]"
              >
                <UserCog className="h-3.5 w-3.5 text-[#475569]" strokeWidth={1.75} />
                <span className="hidden 2xl:inline">{t('shell.bizKb.short')}</span>
                <span className="hidden sm:inline 2xl:hidden">KB</span>
                <span className="hidden rounded bg-[#EFF4FF] px-1.5 py-0.5 text-[10.5px] leading-none font-semibold text-[#1D4ED8] tabular-nums sm:inline">
                  {completenessPct}%
                </span>
              </button>

              {/* Notifications Bell */}
              <button
                type="button"
                onClick={() => setOpenDrawer('notices')}
                aria-label="การแจ้งเตือนติดตามลูกค้า"
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#09090B]"
              >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {badgeCount > 0 ? (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white tabular-nums">
                    {badgeCount}
                  </span>
                ) : null}
              </button>

              {/* AI Provider Settings */}
              <button
                type="button"
                onClick={() => setOpenDrawer('settings')}
                aria-label={t('shell.aiSettings.aria')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#09090B]"
              >
                <Settings className="h-4 w-4" strokeWidth={1.75} />
              </button>

              {/* ? คู่มือหน้านี้ Guide Button */}
              <button
                type="button"
                onClick={() => setOpenDrawer('guide')}
                aria-label="คู่มือหน้านี้"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#09090B] transition-colors hover:border-[#1D4ED8]/40 hover:bg-[#EFF4FF] hover:text-[#1D4ED8]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#1D4ED8]" strokeWidth={1.75} />
                <span className="hidden lg:inline">คู่มือหน้านี้</span>
                <span className="hidden sm:inline lg:hidden">คู่มือ</span>
              </button>
            </div>
          </div>
        </header>

        {/* In-App Browser Guard Banner (LINE / Facebook / Instagram) */}
        <InAppBrowserBanner />

        {/* Non-Blocking Storage Unavailable Notice */}
        {storageBlocked && !storageNoticeDismissed ? (
          <div
            role="status"
            aria-label={t('shell.storageBlocked.aria')}
            className="w-full min-w-0 border-b border-amber-200/90 bg-amber-50 px-3.5 py-2 text-amber-900 md:px-7 print:hidden"
          >
            <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2 sm:items-center">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0"
                  strokeWidth={1.75}
                />
                <p className="min-w-0 text-xs leading-snug">
                  {t('shell.storageBlocked.text')}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenDrawer('settings')}
                  className="inline-flex h-7 items-center rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100/70"
                >
                  {t('shell.storageBlocked.backup')}
                </button>
                <button
                  type="button"
                  onClick={() => setStorageNoticeDismissed(true)}
                  aria-label={t('shell.storageBlocked.dismiss')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100/80"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Non-Blocking Storage Quota Warning */}
        {storageQuotaWarning && !quotaNoticeDismissed ? (
          <div
            role="status"
            aria-label={t('shell.quota.aria')}
            className="w-full min-w-0 border-b border-amber-200/90 bg-amber-50 px-3.5 py-2 text-amber-900 md:px-7 print:hidden"
          >
            <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2 sm:items-center">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0"
                  strokeWidth={1.75}
                />
                <p className="min-w-0 text-xs leading-snug">
                  {storageQuotaWarning}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenDrawer('settings')}
                  className="inline-flex h-7 items-center rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100/70"
                >
                  {t('shell.quota.manage')}
                </button>
                <button
                  type="button"
                  onClick={() => setQuotaNoticeDismissed(true)}
                  aria-label={t('shell.quota.dismiss')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100/80"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Mobile Secondary Quick-Links Strip (/prep, /proposals, /insights, /xray + AI & Tier) */}
        <div className="flex max-w-full items-center gap-1.5 overflow-x-auto border-b border-slate-200/70 bg-white px-3.5 py-2 md:hidden print:hidden">
          {(
            [
              '/prep?tab=research',
              '/proposals',
              '/xray',
            ] as const
          ).map((href) => {
            const item = NAV_ITEMS.find((n) => n.href === href);
            if (!item) return null;
            const Icon = item.icon;
            const active = isNavItemActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  active
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpenDrawer('settings')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:hidden ${aiBadgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${aiDotClass}`} />
            {aiModeLabel}
          </button>
          <button
            type="button"
            onClick={() =>
              setPackageTier((prev) => (prev === 'core' ? 'full' : 'core'))
            }
            className="ml-auto shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 tabular-nums"
          >
            {packageTier === 'core' ? 'Beginner 6,000/ด.' : 'Pro 9,900/ด.'}
          </button>
        </div>

        {/* Page Body */}
        <main className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 overflow-x-clip px-4 py-6 pb-24 md:px-6 md:py-6 md:pb-20 print:max-w-none print:p-0">
          {/* Non-Blocking Upgrade Banner when previewing Beginner 6,000/ด. on Pro routes */}
          {packageTier === 'core' && isOnTopPage ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/90 bg-[#EFF4FF] px-5 py-3.5 print:hidden">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
                  <Lock className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#09090B]">
                    อัปเกรด Pro 9,900/ด. (+3,900 บาท/ด.) — พรีวิวแพ็กเกจ Beginner 6,000/ด.
                  </p>
                  <p className="mt-0.5 text-xs text-[#475569]">
                    ฟีเจอร์ A8 โค้ชทีมขาย (Manager) และ A10 AI Role-Play Coach อยู่ในแพ็กเกจ Pro 9,900/ด.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPackageTier('full')}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E40AF]"
              >
                ปลดล็อกพรีวิว Pro 9,900/ด.
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>
          ) : null}

          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (5 Primary Tabs) */}
      <nav
        aria-label="เมนูมือถือ"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-slate-200/80 bg-white/95 px-2 backdrop-blur-md md:hidden print:hidden"
      >
        {NAV_ITEMS.filter((item) =>
          ['/', '/crm', '/record', '/roleplay', '/team?tab=coaching'].includes(
            item.href
          )
        ).map((item) => {
          const Icon = item.icon;
          const baseHref = item.href.split('?')[0];
          const isActive = normalizedPath === baseHref;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-[11px] transition-colors ${
                isActive
                  ? 'font-semibold text-blue-600'
                  : 'font-medium text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={isActive ? 2 : 1.75} />
              <span className="truncate">
                {t(`nav.${navKeyFromHref(baseHref)}.short`)}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Main Concierge Bot (floating, all pages) */}
      <MainConciergeBot />

      {/* Backdrop for Drawers & Modals */}
      {openDrawer !== 'none' || isOnboardingOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] transition-opacity"
          onClick={() => {
            if (isOnboardingOpen) handleCloseOnboarding();
            else setOpenDrawer('none');
          }}
          aria-hidden="true"
        />
      ) : null}

      {/* 1. 3-Step Onboarding & Knowledge Base Wizard */}
      <OnboardingWizard
        isOpen={isOnboardingOpen}
        onClose={handleCloseOnboarding}
      />

      {/* 2. Notifications Slide-Over Drawer */}
      {openDrawer === 'notices' ? (
        <div
          ref={noticesDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="ศูนย์แจ้งเตือนการติดตามลูกค้า"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl focus:outline-none"
        >
          <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                ติดตามลูกค้า
              </h2>
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 tabular-nums">
                {badgeCount} เร่งด่วน
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenDrawer('none')}
              aria-label="ปิดหน้าต่างแจ้งเตือน"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          {/* Copy Channel Selector + Live A6 LINE Push */}
          <div className="space-y-2.5 border-b border-slate-100 px-6 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">รูปแบบข้อความคัดลอก</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                {(['line', 'slack', 'telegram'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setNoticeChannel(ch)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium uppercase transition-colors ${
                      noticeChannel === ch
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>
            {process.env.NEXT_PUBLIC_STATIC_EXPORT !== '1' ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={linePushLoading}
                    onClick={handleSendLineFollowUpAlert}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {linePushLoading
                      ? 'กำลังส่งแจ้งเตือน A6...'
                      : 'ส่งสรุปดีลเลยกำหนดเข้า LINE (A6)'}
                  </button>
                  <HelpTip
                    title="ส่งแจ้งเตือนเข้า LINE (A6)"
                    what="เรียกใช้ LINE Messaging API บนเซิร์ฟเวอร์เพื่อส่งสรุปดีลที่เลยกำหนดติดตามเข้าห้อง LINE ของทีมขาย"
                    when="กดเมื่อต้องการแจ้งเตือนทีมขายทันทีหลังอัปเดต CRM"
                    result="ส่งข้อความจริงเข้า LINE (หากยังไม่ได้ใส่ LINE Token จะแสดงผล Dry Run อย่างปลอดภัย)"
                  />
                </div>
                {linePushFeedback ? (
                  <p
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      linePushFeedback.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {linePushFeedback.text}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6 py-2">
            <section className="py-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-semibold text-[#09090B]">
                    ต้องติดตาม (A6)
                  </h3>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {a6Notices.length}
                  </span>
                  <HelpTip
                    title="แจ้งเตือนติดตามลูกค้า (A6)"
                    what="รวมดีลที่ประชุมแล้วยังไม่อัปเดต ดีลเลยกำหนดติดตาม และดีลที่ไม่มีความเคลื่อนไหว"
                    when="เลือกจำนวนวันหลังประชุม A4 ที่ต้องมีการติดตามต่อ (3, 5 หรือ 7 วัน)"
                    result="ระบบจำค่าที่เลือกไว้ในเครื่องนี้ และนับรวมในตัวเลขบนกระดิ่ง"
                  />
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  หลังประชุม A4
                  <select
                    value={followUpDays}
                    onChange={(e) => handleFollowUpDaysChange(Number(e.target.value))}
                    className="h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[11px] font-semibold text-[#09090B] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {FOLLOWUP_DAY_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        +{d} วัน
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {a6Notices.length === 0 ? (
                <p className="text-xs text-slate-400">ไม่มีดีลที่ต้องติดตามตอนนี้</p>
              ) : (
                <div className="space-y-3">
                  {a6Notices.map((notice) => {
                    const deal = deals.find((d) => d.id === notice.dealId);
                    return (
                      <div
                        key={notice.id}
                        className="rounded-xl border border-slate-200/80 bg-white p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#09090B]">
                              {notice.company}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {notice.owner}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-[#09090B] tabular-nums">
                            {formatCompactThb(notice.value)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold ${
                              notice.severity === 'high'
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-blue-200 bg-[#EFF4FF] text-[#1D4ED8]'
                            }`}
                          >
                            {A6_REASON_LABELS[notice.reason]}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            ผ่านมา {notice.daysSince} วัน
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 tabular-nums">
                          {notice.summary} · {notice.dueDateLabel}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          {deal ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopyNotice(deal)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {copiedId === deal.id ? (
                                  <Check className="h-3 w-3 text-emerald-600" strokeWidth={2} />
                                ) : (
                                  <Copy className="h-3 w-3" strokeWidth={1.75} />
                                )}
                                {copiedId === deal.id ? 'คัดลอกแล้ว' : `Copy ${noticeChannel.toUpperCase()}`}
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadDealIcs(deal)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <CalendarPlus className="h-3 w-3" strokeWidth={1.75} />
                                .ics
                              </button>
                              <button
                                type="button"
                                onClick={() => markDealContacted(deal.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />
                                ติดต่อแล้ว
                              </button>
                            </>
                          ) : null}
                          <Link
                            href={`/crm?dealId=${encodeURIComponent(notice.dealId)}`}
                            onClick={() => {
                              window.dispatchEvent(
                                new CustomEvent('cso:open-deal', {
                                  detail: { dealId: notice.dealId },
                                })
                              );
                              closeDrawer();
                            }}
                            className="ml-auto inline-flex h-7 items-center gap-1 rounded-lg bg-[#1D4ED8] px-2.5 text-[11px] font-medium text-white hover:bg-[#1E40AF]"
                          >
                            เปิดใน CRM
                            <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            {[
              {
                key: 'overdue',
                title: 'เลยกำหนดติดตาม',
                items: overdueDeals,
                dotClass: 'bg-rose-500',
              },
              {
                key: 'today',
                title: 'ครบกำหนดวันนี้',
                items: todayDeals,
                dotClass: 'bg-blue-600',
              },
              {
                key: 'cold',
                title: 'Cold Follow-Up',
                items: coldDeals,
                dotClass: 'bg-slate-400',
              },
            ].map((group) => (
              <section key={group.key} className="py-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${group.dotClass}`} />
                    <h3 className="text-xs font-semibold text-slate-800">
                      {group.title}
                    </h3>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {group.items.length}
                  </span>
                </div>

                {group.items.length === 0 ? (
                  <p className="text-xs text-slate-400">ไม่มีรายการในกลุ่มนี้</p>
                ) : (
                  <div className="space-y-3">
                    {group.items.map((deal) => (
                      <div
                        key={deal.id}
                        className="rounded-xl border border-slate-200/80 bg-white p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {deal.company}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {deal.contactName} · {deal.nextFollowUpDate}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-slate-900 tabular-nums">
                            {formatCompactThb(deal.value)}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyNotice(deal)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                          >
                            {copiedId === deal.id ? (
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
                                Copy {noticeChannel.toUpperCase()}
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadDealIcs(deal)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                          >
                            <CalendarPlus
                              className="h-3 w-3"
                              strokeWidth={1.75}
                            />
                            .ics
                          </button>

                          <button
                            type="button"
                            onClick={() => markDealContacted(deal.id)}
                            className="ml-auto inline-flex h-7 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-blue-700"
                          >
                            <CheckCircle2
                              className="h-3 w-3"
                              strokeWidth={1.75}
                            />
                            ติดต่อแล้ว
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      ) : null}

      {/* 3. AI Settings & Backup Modal */}
      <SettingsBackupModal
        isOpen={openDrawer === 'settings'}
        onClose={closeDrawer}
      />

      {/* 4. View-Aware ? คู่มือหน้านี้ Modal */}
      {openDrawer === 'guide' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('shell.guide.dialog')}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            ref={guideDialogRef}
            tabIndex={-1}
            className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
              <div>
                <p className="text-[11px] font-medium text-blue-600">
                  {t('shell.guide.title')}
                </p>
                <div className="mt-0.5 flex items-center gap-2">
                  {activeNav.agent ? (
                    <AgentBadge
                      agent={activeNav.agent}
                      secondaryAgent={activeNav.secondaryAgent}
                      variant="header"
                    />
                  ) : null}
                  <h2 className="text-base font-semibold text-slate-900">
                    {activeTitle}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                aria-label={t('shell.guide.close')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              <ol className="space-y-3.5">
                {activeNav.guideSteps.map((stepText, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-sm leading-relaxed text-slate-700"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700 tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{stepText}</span>
                  </li>
                ))}
              </ol>

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-600">
                <p className="font-semibold text-slate-800">
                  ข้อมูลเพิ่มเติมของระบบ
                </p>
                <ul className="space-y-1.5">
                  <li>
                    <span className="font-medium text-slate-800">
                      สถาปัตยกรรม A4 Data Hub:
                    </span>{' '}
                    บันทึกการประชุมในหน้า A4 จะส่งต่อข้อมูลให้ A5-A10 ทำงานร่วมกันอัตโนมัติโดยไม่ต้องกรอกซ้ำ
                  </li>
                  <li>
                    <span className="font-medium text-slate-800">
                      Smart Template vs AI จริง (Gemini API / Kie.ai):
                    </span>{' '}
                    Smart Template ทำงานออฟไลน์ได้ทันที ส่วน AI (Gemini), AI (Kie.ai) หรือ AI (OpenAI) จะเรียกโมเดลจริงเมื่อตั้งค่าและยืนยัน API Key (รองรับ Gemini Key ฟรีจาก AI Studio)
                  </li>
                  <li>
                    <span className="font-medium text-slate-800">
                      การสำรองข้อมูล &amp; PDPA:
                    </span>{' '}
                    ส่งออก/นำเข้าแบบ Replace หรือ Merge และลบข้อมูลทั้งหมดได้ใน ตั้งค่า &gt; ข้อมูลและสำรอง
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200/80 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                className="inline-flex h-9 items-center rounded-xl bg-blue-600 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
