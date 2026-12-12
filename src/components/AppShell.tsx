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
  Lock,
  Mic,
  Settings,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AgentBadge } from './AgentBadge';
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
  { id: 'conclusion', label: 'CONCLUSION' },
  { id: 'development', label: 'DEVELOPMENT', badge: 'ADD-ON' },
];

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Dashboard & Report',
    mobileLabel: 'ภาพรวม',
    title: 'Dashboard & Report',
    stageGroup: 'command',
    agent: 'A1',
    icon: LayoutDashboard,
    help: {
      what: 'หน้าสรุปตัวเลข Pipeline, ประสิทธิภาพทีมรายบุคคล และประเด็นควรปรับที่มีหลักฐานจากบันทึกประชุม A4',
      when: 'เปิดดูช่วงเช้าและก่อนประชุมอัปเดตยอดประจำสัปดาห์',
      result: 'เห็นมูลค่าดีลพร้อมปิด จุดรั่วของทีม และส่งออก CSV ให้ทีม MKT หรือ Master Sheet ได้ใน 1 คลิก',
    },
    guideSteps: [
      'ตรวจ 4 การ์ด KPI ด้านบนและกราฟ Pipeline Velocity (รายสัปดาห์ / รายเดือน)',
      'ดูแผง "ควรปรับ" และสาเหตุปิดไม่ได้ที่อ้างอิงหลักฐานจากบันทึกประชุมจริง (A4 Hub)',
      'กดปุ่ม สรุป Master Brief ลงชีท เพื่อส่งออกไฟล์ CSV รวมประวัติลูกค้าทุกดีล',
      'ใช้ Funnel Breakdown กด Export CSV ส่งรายชื่อ Hot / Warm / Cold ให้ทีม MKT ได้ทันที',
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
      what: 'ผังไหลข้อมูลจริงจาก A4 -> A5-A11 พร้อมเครื่องมือสแกนคอขวดและคำนวณ ROI รายสัปดาห์',
      when: 'ใช้ตรวจภาพรวมการเชื่อมต่อ 11 Agents และคำนวณจุดคุ้มทุนของทีมขาย',
      result: 'เห็นจำนวนรายการจริงในแต่ละ Agent, ตัวเลข ROI คืนทุน และส่งออก Blueprint (.md/.json) ได้ทันที',
    },
    guideSteps: [
      'ตรวจผังการไหลข้อมูล A4 Recorder Hub -> A5-A11 พร้อมตัวเลขรายการจริงในระบบ',
      'เลือกกลุ่มธุรกิจ ปรับขนาดทีม (1-500 คน) และเลือกคอขวดที่กำลังเจออยู่ตอนนี้',
      'ดูตัวเลข ROI สดด้านบน (ชั่วโมงที่ประหยัด/สัปดาห์, มูลค่าประหยัด/เดือน และวันคืนทุน)',
      'กด Export Markdown / JSON เพื่อส่งให้ลูกค้า หรือส่ง Workflow เข้า CRM & Team',
    ],
  },
  {
    href: '/prep',
    label: 'เตรียมก่อนพบ & จับคู่',
    mobileLabel: 'ก่อนพบ',
    title: 'Pre-Meeting Research & Match',
    stageGroup: 'first',
    agent: 'A2',
    secondaryAgent: 'A3',
    icon: Compass,
    help: {
      what: 'สร้าง Pre-Meeting Brief 1 หน้าก่อนพบลูกค้า (A2) และจับคู่สินค้ากับ Case Study จากคลัง KB (A3)',
      when: 'ใช้ก่อนเข้าประชุม First Meeting 15 นาทีเพื่อเตรียมคำถามและเคสอ้างอิงให้ตรงประเด็น',
      result: 'ได้ Brief แยกป้าย Source/Confidence ชัดเจน สามารถคัดลอก พิมพ์ หรือผูกเก็บไว้กับ Deal ใน CRM ได้ทันที',
    },
    guideSteps: [
      'กรอกชื่อบริษัทลูกค้า URL และโน้ตหรือข้อความจากเว็บลูกค้าในแท็บ Research (A2)',
      'ตรวจผล Brief 5 ส่วนพร้อมป้ายแหล่งข้อมูล (URL / ข้อความที่วาง / สมมติฐานต้องยืนยัน)',
      'กดปุ่ม ผูกกับ Deal เพื่อบันทึก Brief ลงใน Pipeline CRM หรือสั่ง Copy / Print',
      'สลับไปแท็บ Match (A3) เพื่อดูสินค้าและ Case Study ที่จับคู่กับ Pain Point ของลูกค้าพร้อมเหตุผล 1 บรรทัด',
    ],
  },
  {
    href: '/record',
    label: 'บันทึกประชุม (Hub)',
    mobileLabel: 'อัดเสียง',
    title: 'Record & MoM Hub',
    stageGroup: 'first',
    agent: 'A4',
    icon: Mic,
    help: {
      what: 'ศูนย์กลางเก็บข้อมูลการประชุม (A4 Hub) แยก First Meeting และ Proposal Meeting เพื่อส่งต่อให้ A5-A10 อัตโนมัติ',
      when: 'ใช้ทันทีหลังจบสายหรือประชุมกับลูกค้า เพื่อสรุป MoM, ข้อโต้แย้ง, คำถามที่ติด และคะแนนทักษะ',
      result: 'บันทึก 1 ครั้งสร้างร่าง CRM Draft (A5), อัปเดตแผนโค้ช (A7) และป้อนข้อมูลให้ A6/A8/A9/A10 ทันที',
    },
    guideSteps: [
      'เลือกประเภทการประชุม: First Meeting (สำรวจปัญหา) หรือ Proposal Meeting (เสนอราคา & ปิดดีล)',
      'เลือกดีลและเซลส์ที่เกี่ยวข้อง กดอัดเสียง อัปโหลดไฟล์ หรือวางโน้ตการประชุม',
      'ตรวจสอบสรุป MoM ข้อโต้แย้ง คำถามที่เซลส์ตอบไม่ได้ และคะแนนทักษะ 4 แกน',
      'กด Save to Data Hub เพื่อส่งร่างอัปเดตไปที่ A5 Auto-CRM และป้อนข้อมูลให้ A6-A10 อัตโนมัติ',
    ],
  },
  {
    href: '/crm',
    label: 'Auto-CRM & ดีล',
    mobileLabel: 'CRM',
    title: 'Auto-CRM & Pipeline',
    stageGroup: 'first',
    agent: 'A5',
    icon: Briefcase,
    help: {
      what: 'ตารางและบอร์ด Kanban จัดการดีล พร้อม Drawer ตรวจร่างอัปเดต CRM (A5 Draft Diff) จากบันทึกประชุม A4',
      when: 'ใช้คัดกรองลูกค้า ตรวจ Diff ก่อนกด Apply อัปเดตดีล และติดตามดีลที่ใกล้ครบกำหนด',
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
    href: '/proposals',
    label: 'Proposal & ใบเสนอราคา',
    mobileLabel: 'Proposal',
    title: 'Proposal & Package Matcher',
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
    href: '/insights',
    label: 'Win/Loss & ธุรกิจ',
    mobileLabel: 'Insights',
    title: 'Win/Loss & Business Advisor',
    stageGroup: 'conclusion',
    agent: 'A6',
    secondaryAgent: 'A8',
    icon: BarChart3,
    help: {
      what: 'รวมผลวิเคราะห์ดีลชนะ-แพ้ (A6) และข้อเสนอแนะธุรกิจ 4 มิติ Product/Service/Pricing/Promotion (A8)',
      when: 'ใช้ทบทวนรายสัปดาห์/รายเดือนเพื่อปรับสินค้า ราคา โปรโมชัน และปิดจุดอ่อนจากหลักฐานจริง',
      result: 'เห็นเหตุผลแพ้-ชนะพร้อมลิงก์หลักฐาน A4 และแยกชัดเจนเมื่อกลุ่มตัวอย่างน้อยกว่า 3 (Insufficient data)',
    },
    guideSteps: [
      'ในแท็บ Win/Loss (A6) ตรวจตารางดีลที่ปิดได้และหลุดดีล พร้อมเหตุผลและหลักฐานจากบันทึกประชุม A4',
      'สลับไปแท็บ Business Advisor (A8) เพื่อดูข้อเสนอแนะ 4 คอลัมน์: Product / Service / Pricing / Promotion',
      'กรองข้อมูลตามช่วงเวลา (7/30/90 วัน) หรือ Stage การประชุม และคลิกลิงก์เพื่อตรวจ Quote ต้นทาง',
      'กด Mark as Actioned เมื่อทีมนำข้อเสนอแนะไปดำเนินการแล้วเพื่อติดตามความคืบหน้า',
    ],
  },
  {
    href: '/team',
    label: 'โค้ช 1-on-1 & สินค้า',
    mobileLabel: 'ทีมขาย',
    title: 'Coaching 30-60-90 & Product Quiz',
    stageGroup: 'development',
    isOnTop: true,
    agent: 'A7',
    secondaryAgent: 'A9',
    icon: Users,
    help: {
      what: 'ศูนย์พัฒนาทีมขาย รวมแผนโค้ช 30-60-90 วันรายบุคคล (A7) และแบบทดสอบจากคำถามที่ติดจริง (A9)',
      when: 'ใช้ประชุม 1-on-1 รายสัปดาห์และทดสอบความแม่นยำความรู้สินค้าของทีมขาย',
      result: 'ได้แผนพัฒนา 30/60/90 วันจากคะแนน A4 จริง และแบบทดสอบที่เจาะจงคำถามที่เซลส์ยังตอบไม่ได้',
    },
    guideSteps: [
      'ในแท็บ Coaching (A7) ตรวจอันดับทีมขายและเปิดดูการ์ดแผน 30-60-90 วันรายบุคคลจากบันทึกประชุม A4',
      'คลิก โค้ช 1-on-1 เพื่อตรวจจุดแข็ง-จุดอ่อนและส่งข้อโต้แย้งของคนนั้นไปซ้อมต่อใน A10 Role-Play',
      'สลับไปแท็บ Product Training Quiz (A9) เพื่อทำแบบทดสอบที่สร้างจากคำถามที่ติดจริงในห้องประชุมและคลัง KB',
      'ตรวจผลคะแนนและเฉลยมาตรฐานเพื่อใช้ตอบลูกค้าในครั้งถัดไปได้ทันที',
    ],
  },
  {
    href: '/roleplay',
    label: 'Role-Play Coach',
    mobileLabel: 'ซ้อมขาย',
    title: 'Role-Play Coach Studio',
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
      'บันทึกผลซ้อมเข้าประวัติทีมขาย (เกณฑ์ผ่าน 80+) เพื่อใช้วัดผลในหน้า A7 Team Coaching',
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    hydrated,
    storageBlocked,
    storageQuotaWarning,
    aiMode,
    persona,
    activePreset,
    completenessPct,
    onboarding,
    knowledge,
    deals,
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
  } = useSalesOS();

  const [storageNoticeDismissed, setStorageNoticeDismissed] = useState(false);
  const [quotaNoticeDismissed, setQuotaNoticeDismissed] = useState(false);
  const [onboardingDismissedInSession, setOnboardingDismissedInSession] =
    useState(false);
  const [noticeChannel, setNoticeChannel] = useState<
    'slack' | 'telegram' | 'line'
  >('line');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const normalizedPath = useMemo(() => {
    if (!pathname || pathname === '/') return '/';
    return pathname.replace(/\/+$/, '') || '/';
  }, [pathname]);

  const activeNav = useMemo(
    () => NAV_ITEMS.find((item) => item.href === normalizedPath) ?? NAV_ITEMS[0],
    [normalizedPath]
  );

  const isOnTopPage = Boolean(activeNav.isOnTop);
  const activeTitle = t(`nav.${navKeyFromHref(activeNav.href)}.title`);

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

  // Compute notification buckets cleanly using dynamic today date
  const { overdueDeals, todayDeals, coldDeals, badgeCount } = useMemo(() => {
    const todayIso = localTodayIsoDate(0);
    const overdue: Deal[] = [];
    const today: Deal[] = [];
    const cold: Deal[] = [];

    deals.forEach((deal) => {
      if (deal.stage === 'won' || deal.stage === 'lost') return;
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
      badgeCount: overdue.length + today.length,
    };
  }, [deals]);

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

  const isKieAiActive = aiMode === 'kie-ai';
  const aiModeLabel = isKieAiActive ? 'AI (Kie.ai)' : 'Smart Template';
  const aiBadgeClass = isKieAiActive
    ? 'border-blue-200 bg-blue-50 text-blue-700'
    : 'border-slate-200 bg-slate-100 text-slate-700';
  const aiDotClass = isKieAiActive ? 'bg-blue-600' : 'bg-slate-400';

  const kbItemCount =
    knowledge.productFiles.length + knowledge.caseStudies.length;

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#F8FAFC] text-slate-900">
      {/* Slim 244px Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[244px] shrink-0 flex-col border-r border-slate-200/80 bg-white md:flex print:hidden">
        {/* Brand Header */}
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200/70 px-5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <Layers className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
              {t('brand.name')}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {t('brand.tagline')}
            </p>
          </div>
        </div>

        {/* Navigation Links (5 Agent Stage Groups) */}
        <nav
          className="flex-1 space-y-4 overflow-y-auto px-3 py-3.5"
          aria-label={t('nav.main')}
        >
          {NAV_GROUPS.map((group, groupIdx) => {
            const items = NAV_ITEMS.filter((i) => i.stageGroup === group.id);
            return (
              <div
                key={group.id}
                className={
                  groupIdx > 0 ? 'border-t border-slate-100 pt-3.5' : ''
                }
              >
                <div className="mb-1.5 flex items-center justify-between px-2.5">
                  <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                    {t(`group.${group.id}`)}
                  </p>
                  {group.badge ? (
                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wide text-slate-500">
                      {group.badge}
                    </span>
                  ) : null}
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = normalizedPath === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 text-[12.5px] transition-colors ${
                          isActive
                            ? 'bg-blue-50/90 font-semibold text-blue-700'
                            : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive
                              ? 'text-blue-600'
                              : 'text-slate-400 group-hover:text-slate-600'
                          }`}
                          strokeWidth={1.75}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {t(`nav.${navKeyFromHref(item.href)}.label`)}
                        </span>
                        <div className="ml-auto flex shrink-0 items-center gap-1">
                          {item.href === '/crm' && pendingDraftCount > 0 ? (
                            <span
                              title="ร่าง CRM Draft รอตรวจ"
                              className="rounded-full bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 tabular-nums"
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
                              className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium tabular-nums ${
                                isActive
                                  ? 'border-blue-200 bg-transparent text-blue-700'
                                  : 'border-slate-200/90 bg-transparent text-slate-400 group-hover:border-slate-300 group-hover:text-slate-600'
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

        {/* Bottom Workspace Readiness + Package Preview Switcher */}
        <div className="space-y-2.5 border-t border-slate-200/70 p-3.5">
          {/* Live Package Tier Preview Switcher */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2">
            <p className="mb-1.5 px-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              Package Preview
            </p>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setPackageTier('core')}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors tabular-nums ${
                  packageTier === 'core'
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Solo 6,900
              </button>
              <button
                type="button"
                onClick={() => setPackageTier('full')}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors tabular-nums ${
                  packageTier === 'full'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Pro 19,900
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpenDrawer('onboarding')}
            className="w-full rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 text-left transition-colors hover:border-blue-200 hover:bg-blue-50/40"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                ตั้งค่าธุรกิจ / KB
              </span>
              <span className="font-semibold text-blue-600 tabular-nums">
                {completenessPct}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${completenessPct}%` }}
              />
            </div>
            <p className="mt-1.5 truncate text-[11px] font-medium text-blue-700">
              {activePreset.label}
            </p>
            <p className="truncate text-[11px] text-slate-500 tabular-nums">
              {persona.companyName.trim()
                ? `${persona.companyName} · KB ${kbItemCount}`
                : `คลิกเลือก 1 ใน ${INDUSTRY_PRESETS.length} อุตสาหกรรม`}
            </p>
          </button>

          <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${aiBadgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${aiDotClass}`} />
              {aiModeLabel}
            </span>
            <button
              type="button"
              onClick={() => setOpenDrawer('settings')}
              className="font-medium text-slate-500 transition-colors hover:text-blue-600"
            >
              ตั้งค่า AI
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 max-w-full flex-1 flex-col">
        {/* Calm 56px Topbar */}
        <header
          data-print-hide="true"
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-3.5 backdrop-blur-md md:gap-3 md:px-7 print:hidden"
        >
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white md:hidden">
              <Layers className="h-3.5 w-3.5" strokeWidth={2} />
            </div>
            {activeNav.agent ? (
              <AgentBadge
                agent={activeNav.agent}
                secondaryAgent={activeNav.secondaryAgent}
                variant="header"
                className="hidden sm:inline-flex"
              />
            ) : null}
            <h1 className="truncate text-[14px] font-semibold tracking-tight text-slate-900 sm:text-[15px]">
              {activeTitle}
            </h1>
            <HelpTip
              title={activeTitle}
              what={activeNav.help.what}
              when={activeNav.help.when}
              result={activeNav.help.result}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Tenant Industry: locked badge (switcher only with ?admin=1) */}
            {adminUnlocked ? (
              <div
                role="group"
                aria-label="Admin industry switcher"
                className="hidden items-center rounded-xl border border-blue-200 bg-blue-50/60 p-0.5 md:inline-flex"
              >
                {(['B2B', 'B2C'] as const).map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => setTenantIndustry(ind)}
                    aria-pressed={tenantIndustry === ind}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      tenantIndustry === ind
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-blue-700 hover:bg-white'
                    }`}
                  >
                    {ind}
                  </button>
                ))}
              </div>
            ) : (
              <span
                title={t('top.industryLockedHint')}
                className="hidden h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 md:inline-flex"
              >
                <Lock className="h-3 w-3 text-slate-400" strokeWidth={2} />
                <span>
                  {t('top.industry')}: {tenantIndustry}
                </span>
              </span>
            )}

            {/* TH | EN pill */}
            <div
              role="group"
              aria-label={t('top.localeLabel')}
              className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-50 p-0.5"
            >
              {(['th', 'en'] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setLocale(lng)}
                  aria-pressed={locale === lng}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase transition-colors ${
                    locale === lng
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {lng}
                </button>
              ))}
            </div>

            {/* Honest AI Mode Pill + HelpTip */}
            <div className="hidden items-center gap-1 sm:inline-flex">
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
                what="Smart Template คือสูตรข้อความและข้อมูลอุตสาหกรรมสำเร็จรูปโดยไม่ได้เรียก AI ส่วน AI (Kie.ai) คือการเชื่อมต่อโมเดลจริงด้วยคีย์ของคุณ"
                when="สังเกตป้ายนี้เพื่อทราบว่าผลลัพธ์มาจากเทมเพลตหรือโมเดล AI จริง"
                result="คลิกที่ป้ายเพื่อเปิดหน้าตั้งค่า API Key และสำรองข้อมูล"
              />
            </div>

            {/* Compact Topbar Tier Switcher for Live C-Level Demos */}
            <div
              role="group"
              aria-label="สลับพรีวิวแพ็กเกจ"
              className="hidden items-center rounded-xl border border-slate-200/90 bg-slate-50 p-0.5 lg:inline-flex"
            >
              <button
                type="button"
                onClick={() => setPackageTier('core')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors tabular-nums ${
                  packageTier === 'core'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Solo 6,900
              </button>
              <button
                type="button"
                onClick={() => setPackageTier('full')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors tabular-nums ${
                  packageTier === 'full'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Pro Team 19,900
              </button>
            </div>

            {/* Persona & KB Wizard Trigger */}
            <button
              type="button"
              onClick={() => setOpenDrawer('onboarding')}
              aria-label="ตั้งค่าธุรกิจและคลังความรู้"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 sm:h-9 sm:gap-2 sm:px-3"
            >
              <UserCog className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
              <span className="hidden sm:inline">ธุรกิจ / KB</span>
              <span className="hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums sm:inline">
                {completenessPct}%
              </span>
            </button>

            {/* Notifications Bell */}
            <button
              type="button"
              onClick={() => setOpenDrawer('notices')}
              aria-label="การแจ้งเตือนติดตามลูกค้า"
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 sm:h-9 sm:w-9"
            >
              <Bell className="h-4 w-4" strokeWidth={1.75} />
              {badgeCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white tabular-nums">
                  {badgeCount}
                </span>
              ) : null}
            </button>

            {/* Kie.ai Settings */}
            <button
              type="button"
              onClick={() => setOpenDrawer('settings')}
              aria-label="ตั้งค่า Kie.ai API และสำรองข้อมูล"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 sm:h-9 sm:w-9"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </button>

            {/* ? คู่มือ Guide Button */}
            <button
              type="button"
              onClick={() => setOpenDrawer('guide')}
              aria-label="คู่มือหน้านี้"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 sm:h-9 sm:px-3"
            >
              <HelpCircle className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
              <span className="hidden sm:inline">คู่มือ</span>
            </button>
          </div>
        </header>

        {/* In-App Browser Guard Banner (LINE / Facebook / Instagram) */}
        <InAppBrowserBanner />

        {/* Non-Blocking Storage Unavailable Notice */}
        {storageBlocked && !storageNoticeDismissed ? (
          <div
            role="status"
            aria-label="แจ้งเตือนพื้นที่จัดเก็บเบราว์เซอร์ถูกปิด"
            className="w-full min-w-0 border-b border-amber-200/90 bg-amber-50 px-3.5 py-2 text-amber-900 md:px-7 print:hidden"
          >
            <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2 sm:items-center">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0"
                  strokeWidth={1.75}
                />
                <p className="min-w-0 text-xs leading-snug">
                  เบราว์เซอร์ปิดการบันทึกข้อมูลถาวร (เช่น Private Mode): ข้อมูลที่แก้ไขจะไม่คงอยู่หลังรีเฟรชหน้า แนะนำให้ส่งออกไฟล์สำรอง .json ก่อนปิดแท็บ
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenDrawer('settings')}
                  className="inline-flex h-7 items-center rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100/70"
                >
                  สำรองข้อมูล .json
                </button>
                <button
                  type="button"
                  onClick={() => setStorageNoticeDismissed(true)}
                  aria-label="ปิดการแจ้งเตือนพื้นที่จัดเก็บ"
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
            aria-label="แจ้งเตือนพื้นที่จัดเก็บใกล้เต็ม"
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
                  จัดการพื้นที่ / สำรอง
                </button>
                <button
                  type="button"
                  onClick={() => setQuotaNoticeDismissed(true)}
                  aria-label="ปิดแจ้งเตือนพื้นที่ใกล้เต็ม"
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
          {(['/prep', '/proposals', '/insights', '/xray'] as const).map(
            (href) => {
              const item = NAV_ITEMS.find((n) => n.href === href);
              if (!item) return null;
              const Icon = item.icon;
              const active = normalizedPath === item.href;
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
                  <span>{t(`nav.${navKeyFromHref(item.href)}.short`)}</span>
                </Link>
              );
            }
          )}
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
            {packageTier === 'core' ? 'Solo 6,900' : 'Pro 19,900'}
          </button>
        </div>

        {/* Page Body */}
        <main className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 overflow-x-clip px-4 py-6 pb-24 md:px-7 md:py-7 md:pb-10 print:max-w-none print:p-0">
          {/* Non-Blocking Upgrade Banner when previewing Solo 6,900 on Pro Team routes */}
          {packageTier === 'core' && isOnTopPage ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/90 bg-blue-50/70 px-5 py-3.5 print:hidden">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                  <Lock className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-900">
                    อัปเกรด Pro Team (+13,000 THB) — พรีวิวแพ็กเกจ Solo 6,900
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    ฟีเจอร์ Role-Play Studio, Coaching 30-60-90 &amp; Product Quiz อยู่ในแพ็กเกจ Pro Team 19,900 (เปิดให้ทดลองคลิกพรีวิวได้ทันทีสำหรับเดโมลูกค้า)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPackageTier('full')}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
              >
                ปลดล็อกพรีวิว Pro Team 19,900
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
          ['/', '/crm', '/record', '/roleplay', '/team'].includes(item.href)
        ).map((item) => {
          const Icon = item.icon;
          const isActive = normalizedPath === item.href;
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
              <span className="truncate">{t(`nav.${navKeyFromHref(item.href)}.short`)}</span>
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

          {/* Copy Channel Selector */}
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-3">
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

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6 py-2">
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

      {/* 3. Kie.ai Settings & Backup Modal */}
      <SettingsBackupModal
        isOpen={openDrawer === 'settings'}
        onClose={closeDrawer}
      />

      {/* 4. View-Aware ? คู่มือหน้านี้ Modal */}
      {openDrawer === 'guide' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="คู่มือการใช้งานหน้านี้"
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
                  คู่มือหน้านี้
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
                aria-label="ปิดคู่มือ"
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
                      Smart Template vs AI (Kie.ai):
                    </span>{' '}
                    Smart Template ทำงานออฟไลน์ได้ทันที ส่วน AI (Kie.ai) จะเรียกโมเดลจริงเมื่อตั้งค่าและยืนยัน API Key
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
