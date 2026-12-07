'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  Bell,
  Briefcase,
  Building2,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  Mic,
  RotateCcw,
  Search,
  Settings,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { INDUSTRY_CATEGORIES, INDUSTRY_PRESETS } from '@/lib/industryPresets';
import { testKieConnection } from '@/lib/kieClient';
import { useSalesOS } from '@/lib/store';
import type { BusinessPersona, Deal, IndustryCategory } from '@/lib/types';
import {
  downloadDealIcs,
  formatCompactThb,
  formatNoticeMessage,
} from '@/lib/formatters';
import { HelpTip } from './HelpTip';

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  title: string;
  group: 'core' | 'ontop';
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  help: {
    what: string;
    when: string;
    result: string;
  };
  guideSteps: string[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Dashboard & Report',
    mobileLabel: 'ภาพรวม',
    title: 'Dashboard & Report',
    group: 'core',
    icon: LayoutDashboard,
    help: {
      what: 'หน้าสรุปตัวเลข Pipeline, วิเคราะห์สาเหตุปิดไม่ได้ (คน/สินค้า/ราคา) และสรุป Master Brief ลงชีท',
      when: 'เปิดดูช่วงเช้าและก่อนประชุมอัปเดตยอดประจำสัปดาห์',
      result: 'เห็นมูลค่าดีลพร้อมปิด จุดรั่วของทีม และส่งออก CSV ให้ทีม MKT หรือ Master Sheet ได้ใน 1 คลิก',
    },
    guideSteps: [
      'ตรวจ 4 การ์ด KPI ด้านบนและกราฟ Pipeline Velocity (รายสัปดาห์ / รายเดือน)',
      'ดูการ์ดวิเคราะห์สาเหตุปิดไม่ได้ (คน vs สินค้า vs ราคา) เพื่อรู้ทันทีว่าต้องแก้ที่จุดไหน',
      'กดปุ่ม สรุป Master Brief + ข้อมูลเว็บลงชีท เพื่อส่งออกไฟล์ CSV รวมประวัติลูกค้าทุกดีล',
      'ใช้ Funnel Breakdown กด Export CSV ส่งรายชื่อ Hot / Warm / Cold ให้ทีม MKT ได้ทันที',
    ],
  },
  {
    href: '/crm',
    label: 'หาลีด & Pipeline CRM',
    mobileLabel: 'CRM',
    title: 'Pipeline CRM',
    group: 'core',
    icon: Briefcase,
    help: {
      what: 'ตารางจัดการดีล, สร้าง Cold Email 3 ขั้นตอน และดูคำแนะนำสินค้า + Case Study รายดีล',
      when: 'ใช้คัดกรองลูกค้า เตรียม Cold Email หรืออ่าน Brief ก่อนโทรติดตาม',
      result: 'คลิกแถวลูกค้าเพื่อเปิดแถบ Inspector อ่าน Product Suggestion, ข้อความ 3 โทน และบทตอบข้อโต้แย้ง',
    },
    guideSteps: [
      'กดปุ่ม Cold Email เพื่อสร้างชุดอีเมลเปิดการขาย 3 ขั้นตอนที่ปรับตาม Business Persona อัตโนมัติ',
      'กรองดีลด้วยแท็บ ทั้งหมด / Hot / Warm / Cold หรือนำเข้าไฟล์ CSV รายชื่อ Lead ใหม่',
      'คลิกแถวลูกค้าเพื่อเปิด Slide-Over Inspector ดู Pre-Meeting Brief และ Product Suggestion & Case Study',
      'เลือกโทนข้อความ Next Best Action คัดลอกส่งลูกค้า หรือส่งข้อโต้แย้งไปซ้อมใน Role-Play',
    ],
  },
  {
    href: '/record',
    label: 'ประชุม & อัปเดต CRM',
    mobileLabel: 'อัดเสียง',
    title: 'Record & MoM',
    group: 'core',
    icon: Mic,
    help: {
      what: 'บันทึกเสียงหรืออัปโหลดไฟล์ประชุม แยกโหมด First Meeting และ Proposal Meeting พร้อมสรุป MoM + จุดที่ Sale ต้องปรับ',
      when: 'ใช้ทันทีหลังจบสายหรือประชุมกับลูกค้า เพื่ออัปเดต CRM อัตโนมัติ',
      result: 'ได้รายงาน MoM, หัวข้อ Develop สิ่งที่ Sale ต้องปรับ และอัปเดต Stage ลง CRM ใน 1 คลิก',
    },
    guideSteps: [
      'เลือกประเภทการประชุม: First Meeting (สำรวจปัญหา) หรือ Proposal Meeting (เสนอราคา & ปิดดีล)',
      'กด เริ่มอัดเสียงสด, อัปโหลดไฟล์เสียง หรือกด ทดลองสายตัวอย่าง 15 วินาที',
      'ตรวจสอบสรุป MoM, จุดที่ Sale ต้องปรับ (Develop) และคะแนนสายที่ระบบวิเคราะห์ให้',
      'กด บันทึกเข้า Pipeline CRM (อัปเดต Stage อัตโนมัติ) หรือกด ซ้อมแก้มือใน Role-Play',
    ],
  },
  {
    href: '/proposals',
    label: 'AI Proposal',
    mobileLabel: 'Proposal',
    title: 'AI Proposal & Deal Room',
    group: 'core',
    icon: FileText,
    help: {
      what: 'ห้องสร้างข้อเสนอโครงการ (B2B Proposal) และใบเสนอราคา 3 แพ็กเกจพร้อมคำนวณ VAT 7% และจุดคุ้มทุน ROI อัตโนมัติ',
      when: 'ใช้หลังจบรอบ First Meeting หรือก่อนเข้าประชุมเสนอราคา (Proposal Meeting)',
      result: 'ดึงข้อมูลจาก CRM + Persona มาสร้างเอกสารพร้อมสั่ง Print/PDF, คัดลอกข้อความ หรือสร้างข้อความส่ง LINE/Email',
    },
    guideSteps: [
      'เลือกดีลลูกค้าจาก Pipeline CRM ด้านบนเพื่อให้ระบบดึง Pain Points และมูลค่าดีลมาเติมให้อัตโนมัติ',
      'คลิกเทียบแพ็กเกจ Standard / Recommended / Enterprise พร้อมคำนวณ VAT 7% และสิทธิ์หักภาษี 200%',
      'ตรวจส่วน Objection Pre-Emption ที่ช่วยปิดข้อกังวลล่วงหน้าก่อนลูกค้าถาม',
      'กด Print / Export PDF หรือสร้างข้อความส่งพร้อมใบเสนอราคาทาง LINE / Email ได้ใน 1 คลิก',
    ],
  },
  {
    href: '/xray',
    label: 'Workflow X-Ray',
    mobileLabel: 'X-Ray',
    title: 'AI Workflow X-Ray',
    group: 'core',
    icon: Cpu,
    help: {
      what: 'เครื่องมือสแกนคอขวดองค์กรและออกแบบแผนผัง Multi-Agent Workflow แบบอินเทอร์แอ็กทีฟ พร้อมคำนวณ ROI และชั่วโมงที่ประหยัดได้',
      when: 'ใช้ตอนวิเคราะห์งานทีม (Discovery / Workshop) เพื่อแยกชัดเจนว่าส่วนไหนใช้ AI Agent, Automation หรือคนตัดสินใจ',
      result: 'ได้แผนผัง 3 เลนแบบเรียลไทม์, ตัวเลข ROI คืนทุน และส่งออก Blueprint (.md/.json) หรือส่งเข้า CRM ได้ทันที',
    },
    guideSteps: [
      'เลือกกลุ่มธุรกิจ/บทบาท, ปรับขนาดทีม (1–50 คน) และเลือกคอขวดที่กำลังเจออยู่ตอนนี้',
      'ดูตัวเลข ROI สดด้านบน (ชั่วโมงที่ประหยัด/สัปดาห์, มูลค่าประหยัด/เดือน และจำนวนวันคืนทุน)',
      'ตรวจสอบแผนผัง Multi-Agent 3 เลน: AI Agent (คิดเองได้) · Automation (เชื่อม API) · Human Decision',
      'กด Export Markdown / JSON เพื่อส่งให้ลูกค้า หรือกด ส่ง Workflow เข้า CRM & Team เพื่อสร้างดีลติดตามต่อ',
    ],
  },
  {
    href: '/roleplay',
    label: 'Role-Play Studio',
    mobileLabel: 'ซ้อมขาย',
    title: 'Role-Play Studio',
    group: 'ontop',
    icon: Headphones,
    help: {
      what: 'ห้องซ้อมการขายและ Cold Call 15 วินาทีกับลูกค้า AI ที่ปรับระดับตำแหน่งได้ 4 ระดับ',
      when: 'ใช้ซ้อมก่อนเข้าพบลูกค้ารายใหญ่ หรือซ้อมแก้มือจากข้อโต้แย้งที่พลาดในสายจริง',
      result: 'ได้คะแนนประเมิน 4 แกนแบบเรียลไทม์ (เกณฑ์ผ่าน 80+) พร้อมคำแนะนำโค้ชแบบกระชับ 2 บรรทัด',
    },
    guideSteps: [
      'เลือกโหมด Discovery Call หรือ Cold Call 15 วินาที และเลือกระดับลูกค้า (C-Level / Manager / จัดซื้อ / Staff)',
      'พิมพ์คำตอบหรือกดปุ่มไมโครโฟนเพื่อพูดภาษาไทยโต้ตอบ และเปิดสวิตช์เสียงลูกค้า (TTS) ได้ตามต้องการ',
      'ติดตามคะแนน 4 แกนด้านขวา (Opening, Discovery, Objection, Closing) ให้แตะ 80+ เพื่อผ่านเกณฑ์',
      'หากตั้งค่า Kie.ai API Key ในเมนูตั้งค่า ระบบจะเชื่อมต่อโมเดลสดอัตโนมัติ หรือใช้ Smart Demo ได้ทันที',
    ],
  },
  {
    href: '/team',
    label: 'Product Training & 1-1',
    mobileLabel: 'ทีมขาย',
    title: 'Product Training & 1-1',
    group: 'ontop',
    icon: Users,
    help: {
      what: 'ศูนย์พัฒนาทีมขาย รวม Team Command & 1-on-1 Coaching และ Product Training Quiz รับรองความรู้สินค้า',
      when: 'ใช้ตรวจสุขภาพทีมขาย โค้ชรายบุคคล และทดสอบความเข้าใจสินค้าก่อนให้เซลส์ลงสนามจริง',
      result: 'สลับแท็บระหว่าง Team Command & 1-on-1 กับแบบทดสอบ Product Training Quiz ได้ในหน้าเดียว',
    },
    guideSteps: [
      'ในแท็บ Team Command & 1-on-1 ตรวจอันดับทีมขาย กราฟ Objection Heatmap และฟีดสาย Cloud PBX',
      'คลิก โค้ช 1-on-1 เพื่อเปิดแถบวิเคราะห์จุดแข็ง-จุดอ่อนและส่งซ้อม Role-Play รายคน',
      'สลับไปแท็บ Product Training Quiz เพื่อทบทวนสรุปสินค้า 4 เสาหลักและทำแบบทดสอบ 3 ข้อ',
      'ตรวจผลคะแนนพร้อมคำตอบมาตรฐานสำหรับตอบลูกค้าได้ทันทีหลังส่งคำตอบ',
    ],
  },
];

const PERSONA_STEPS: Array<{
  step: number;
  title: string;
  fields: Array<{
    key: keyof BusinessPersona;
    label: string;
    placeholder: string;
    multiline?: boolean;
  }>;
}> = [
  {
    step: 1,
    title: 'ธุรกิจและสินค้า',
    fields: [
      {
        key: 'companyName',
        label: 'ชื่อบริษัท / แบรนด์',
        placeholder: 'เช่น บริษัท คริสตัล คลาวด์ เทค จำกัด',
      },
      {
        key: 'industry',
        label: 'กลุ่มอุตสาหกรรม',
        placeholder: 'เช่น B2B SaaS, คลินิกความงาม, โรงงาน OEM',
      },
      {
        key: 'productService',
        label: 'สินค้าหรือบริการหลัก',
        placeholder: 'เช่น แพลตฟอร์มบริหารทีมขายและระบบติดตาม Pipeline อัตโนมัติ',
        multiline: true,
      },
    ],
  },
  {
    step: 2,
    title: 'กลุ่มเป้าหมายและราคา',
    fields: [
      {
        key: 'targetCustomer',
        label: 'ลูกค้ากลุ่มเป้าหมาย (ICP)',
        placeholder: 'เช่น ผู้บริหารทีมขายหรือเจ้าของกิจการที่มีทีมเซลส์ 10–50 คน',
        multiline: true,
      },
      {
        key: 'priceRange',
        label: 'ช่วงราคาเฉลี่ย',
        placeholder: 'เช่น 180,000 – 450,000 บาท/ปี',
      },
      {
        key: 'salesTone',
        label: 'น้ำเสียงการสื่อสารของแบรนด์',
        placeholder: 'เช่น มืออาชีพ กระชับ อิงตัวเลข ROI ไม่ขายแบบกดดัน',
      },
    ],
  },
  {
    step: 3,
    title: 'จุดแข็งและข้อโต้แย้ง',
    fields: [
      {
        key: 'uniqueValue',
        label: 'จุดขายที่เหนือกว่าคู่แข่ง (UVP)',
        placeholder: 'เช่น ถอดเสียงสรุป MoM ใน 15 วินาที พร้อมทีม CS โอนข้อมูลฟรีใน 48 ชม.',
        multiline: true,
      },
      {
        key: 'commonObjections',
        label: 'ข้อโต้แย้งที่พบบ่อย',
        placeholder: 'เช่น ราคาสูงกว่างบ, กลัวทีมไม่ยอมใช้, ขอเครดิตเทอม 60 วัน',
        multiline: true,
      },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    persona,
    activePreset,
    updatePersonaField,
    applyPreset,
    loadPresetDeals,
    clearPersona,
    completenessPct,
    deals,
    markDealContacted,
    kieSettings,
    setKieSettings,
    kieVerified,
    setKieVerified,
    openDrawer,
    setOpenDrawer,
    packageTier,
    setPackageTier,
  } = useSalesOS();

  const [personaStep, setPersonaStep] = useState(1);
  const [personaSaved, setPersonaSaved] = useState(false);
  const [presetQuery, setPresetQuery] = useState('');
  const [presetCategory, setPresetCategory] = useState<'all' | IndustryCategory>('all');
  const [syncDealsOnPreset, setSyncDealsOnPreset] = useState(true);

  const filteredPresets = useMemo(() => {
    const q = presetQuery.trim().toLowerCase();
    return INDUSTRY_PRESETS.filter((preset) => {
      if (presetCategory !== 'all' && preset.category !== presetCategory) {
        return false;
      }
      if (!q) return true;
      return (
        preset.label.toLowerCase().includes(q) ||
        preset.subtitle.toLowerCase().includes(q) ||
        preset.persona.industry.toLowerCase().includes(q) ||
        preset.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [presetQuery, presetCategory]);

  const [noticeChannel, setNoticeChannel] = useState<'slack' | 'telegram' | 'line'>('line');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showApiKey, setShowApiKey] = useState(false);
  const [healthStatus, setHealthStatus] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const normalizedPath = useMemo(() => {
    if (!pathname || pathname === '/') return '/';
    return pathname.replace(/\/+$/, '') || '/';
  }, [pathname]);

  const activeNav = useMemo(
    () => NAV_ITEMS.find((item) => item.href === normalizedPath) ?? NAV_ITEMS[0],
    [normalizedPath]
  );

  const isOnTopPage = activeNav.group === 'ontop';

  // Close drawer/modal on Escape
  useEffect(() => {
    if (openDrawer === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDrawer('none');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDrawer, setOpenDrawer]);

  // Compute notification buckets cleanly using dynamic today date
  const { overdueDeals, todayDeals, coldDeals, badgeCount } = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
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

  const handleCopyNotice = async (deal: Deal) => {
    const text = formatNoticeMessage(deal, noticeChannel);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for non-HTTPS contexts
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

  const handleCheckHealth = async () => {
    setCheckingHealth(true);
    setHealthStatus(null);
    try {
      const res = await testKieConnection(kieSettings);
      setKieVerified(res.verified);
      setHealthStatus(res.message);
    } catch {
      setKieVerified(false);
      setHealthStatus(
        'บนเว็บ Demo Static ไม่สามารถยิงคีย์ตรงได้เนื่องจาก CORS — ระบบสลับเป็น Smart Thai Mode ให้อัตโนมัติ หรือ deploy บน Vercel/Cloudflare เพื่อใช้คีย์จริง'
      );
    } finally {
      setCheckingHealth(false);
    }
  };

  const currentStepData =
    PERSONA_STEPS.find((s) => s.step === personaStep) ?? PERSONA_STEPS[0];

  const hasTypedKey = Boolean(kieSettings.apiKey.trim()) && kieSettings.tier !== 'demo';
  const isLiveKie = kieVerified && hasTypedKey;

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#F8FAFC] text-slate-900">
      {/* Slim 232px Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r border-slate-200/80 bg-white md:flex print:hidden">
        {/* Brand Header */}
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200/70 px-5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-xs">
            <Layers className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
              Crystal Sales OS
            </p>
            <p className="truncate text-[11px] text-slate-400">
              AI Sales Operations
            </p>
          </div>
        </div>

        {/* Navigation Links (2-Part Commercial Architecture: Core + On-Top Add-Ons) */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="เมนูหลัก">
          {/* Group 1: Core Acquisition Flow */}
          <div>
            <p className="mb-2 px-3 text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase">
              FLOW การหาลูกค้าใหม่ (CORE)
            </p>
            <div className="space-y-1">
              {NAV_ITEMS.filter((i) => i.group === 'core').map((item) => {
                const Icon = item.icon;
                const isActive = normalizedPath === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-colors ${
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
                    <span className="truncate">{item.label}</span>
                    {item.href === '/crm' && deals.length > 0 ? (
                      <span className="ml-auto rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                        {deals.length}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Group 2: Team Development On-Top Add-Ons */}
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between px-3">
              <p className="text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase">
                การพัฒนาทีม (ON-TOP)
              </p>
              <span className="rounded-md border border-blue-200/80 bg-blue-50 px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wide text-blue-700">
                ADD-ON
              </span>
            </div>
            <div className="space-y-1">
              {NAV_ITEMS.filter((i) => i.group === 'ontop').map((item) => {
                const Icon = item.icon;
                const isActive = normalizedPath === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-colors ${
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
                    <span className="truncate">{item.label}</span>
                    {packageTier === 'core' ? (
                      <Lock
                        className="ml-auto h-3 w-3 shrink-0 text-slate-400"
                        strokeWidth={1.75}
                      />
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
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
                Core 3,990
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
                Full 4,990
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPersonaStep(1);
              setOpenDrawer('persona');
            }}
            className="w-full rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 text-left transition-colors hover:border-blue-200 hover:bg-blue-50/40"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">Business Persona</span>
              <span className="font-semibold text-blue-600 tabular-nums">
                {completenessPct}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-500 transition-all duration-300"
                style={{ width: `${completenessPct}%` }}
              />
            </div>
            <p className="mt-1.5 truncate text-[11px] font-medium text-blue-700">
              {activePreset.label}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {persona.companyName.trim()
                ? persona.companyName
                : 'คลิกเลือก 1 ใน 20 อุตสาหกรรม'}
            </p>
          </button>

          <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  isLiveKie
                    ? 'bg-emerald-500'
                    : hasTypedKey
                    ? 'bg-amber-500'
                    : 'bg-blue-500'
                }`}
              />
              {isLiveKie
                ? 'Kie.ai Live'
                : hasTypedKey
                ? 'Key ยังไม่ยืนยัน'
                : 'Smart Demo'}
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
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-3.5 backdrop-blur-md md:gap-3 md:px-7 print:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-sky-500 text-white md:hidden">
              <Layers className="h-3.5 w-3.5" strokeWidth={2} />
            </div>
            <h1 className="truncate text-[14px] font-semibold tracking-tight text-slate-900 sm:text-[15px]">
              {activeNav.title}
            </h1>
            <HelpTip
              title={activeNav.title}
              what={activeNav.help.what}
              when={activeNav.help.when}
              result={activeNav.help.result}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
                Core 3,990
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
                Full + Training 4,990
              </button>
            </div>

            {/* Persona Trigger */}
            <button
              type="button"
              onClick={() => {
                setPersonaStep(1);
                setOpenDrawer('persona');
              }}
              aria-label="ตั้งค่า Business Persona"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 sm:h-9 sm:gap-2 sm:px-3"
            >
              <UserCog className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
              <span className="hidden sm:inline">Persona</span>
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
              aria-label="ตั้งค่า Kie.ai API"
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

        {/* Mobile Secondary Quick-Links Strip for Proposal & X-Ray */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200/70 bg-white px-3.5 py-2 md:hidden print:hidden">
          {(['/proposals', '/xray'] as const).map((href) => {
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
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() =>
              setPackageTier((prev) => (prev === 'core' ? 'full' : 'core'))
            }
            className="ml-auto shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 tabular-nums"
          >
            {packageTier === 'core' ? 'Core 3,990' : 'Full 4,990'}
          </button>
        </div>

        {/* Page Body */}
        <main className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 px-4 py-6 pb-24 md:px-7 md:py-7 md:pb-10 print:max-w-none print:p-0">
          {/* Non-Blocking On-Top Upgrade Banner when previewing Core 3,990 on On-Top routes */}
          {packageTier === 'core' && isOnTopPage ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/90 bg-blue-50/70 px-5 py-3.5 print:hidden">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                  <Lock className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-900">
                    On-Top Upgrade (+1,000 THB) — พรีวิวแพ็กเกจ Core 3,990
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    ฟีเจอร์ Role-Play Studio, Product Training & 1-on-1 อยู่ในแพ็กเกจ Full + Training 4,990 (เปิดให้ทดลองคลิกพรีวิวได้ทันทีสำหรับเดโมลูกค้า)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPackageTier('full')}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-3.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
              >
                ปลดล็อกพรีวิว Full 4,990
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
                isActive ? 'font-semibold text-blue-600' : 'font-medium text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={isActive ? 2 : 1.75} />
              <span className="truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>

      {/* Backdrop for Drawers & Modals */}
      {openDrawer !== 'none' ? (
        <div
          className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] transition-opacity"
          onClick={() => setOpenDrawer('none')}
          aria-hidden="true"
        />
      ) : null}

      {/* 1. 3-Step Persona Wizard Slide-Over Drawer (with 20-Industry Preset Library) */}
      {openDrawer === 'persona' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ตั้งค่า Business Persona"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Business Persona
              </h2>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 tabular-nums">
                {completenessPct}%
              </span>
              <span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline">
                20 อุตสาหกรรมไทย
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenDrawer('none')}
              aria-label="ปิดหน้าต่าง Persona"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {/* 20-Industry Searchable Preset Library */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Building2 className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                  เลือกกลุ่มธุรกิจสำเร็จรูป (20 อุตสาหกรรม)
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      loadPresetDeals(activePreset.id);
                      setPersonaSaved(false);
                    }}
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    รีเซ็ตดีลตัวอย่าง
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearPersona();
                      setPersonaSaved(false);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-rose-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ล้างข้อมูล
                  </button>
                </div>
              </div>

              {/* Search & Sync Toggle */}
              <div className="mb-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <input
                    type="search"
                    value={presetQuery}
                    onChange={(e) => setPresetQuery(e.target.value)}
                    placeholder="ค้นหา เช่น คลินิก, โซลาร์, อสังหา, ประกัน, OEM..."
                    className="h-8 w-full rounded-lg border border-slate-200 bg-white pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
                  <input
                    type="checkbox"
                    checked={syncDealsOnPreset}
                    onChange={(e) => setSyncDealsOnPreset(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600"
                  />
                  ซิงก์ดีลตัวอย่างด้วย
                </label>
              </div>

              {/* Category Filter Pills */}
              <div className="mb-2.5 flex flex-wrap gap-1">
                {INDUSTRY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPresetCategory(cat.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      presetCategory === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Scrollable 2-Col Preset Grid */}
              <div className="grid max-h-[212px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredPresets.map((preset) => {
                  const isActive = activePreset.id === preset.id && persona.companyName.trim() !== '';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        applyPreset(preset.id, syncDealsOnPreset);
                        setPersonaSaved(false);
                      }}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20'
                          : 'border-slate-200/90 bg-white hover:border-blue-300 hover:bg-blue-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          <span className="mr-1 text-slate-400 tabular-nums">
                            {preset.order}.
                          </span>
                          {preset.label}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {preset.subtitle}
                      </p>
                      <p className="mt-1 truncate text-[10px] font-medium text-blue-700 tabular-nums">
                        {preset.taxBadge}
                      </p>
                    </button>
                  );
                })}
                {filteredPresets.length === 0 ? (
                  <p className="col-span-2 py-4 text-center text-xs text-slate-400">
                    ไม่พบกลุ่มธุรกิจที่ตรงกับคำค้นหา ลองพิมพ์คำสั้นลงหรือเลือก ทั้งหมด (20)
                  </p>
                ) : null}
              </div>

              {/* Active Industry Tax & Payment Hint */}
              <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-800">
                  โหมดภาษีปัจจุบัน ({activePreset.taxBadge}):
                </span>{' '}
                {activePreset.taxNote}
              </div>
            </div>

            {/* 3-Step Indicator */}
            <div className="mt-6 flex items-center gap-2 border-b border-slate-100 pb-4">
              {PERSONA_STEPS.map((s) => {
                const active = personaStep === s.step;
                return (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setPersonaStep(s.step)}
                    className={`flex-1 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    <span className="tabular-nums">{s.step}.</span> {s.title}
                  </button>
                );
              })}
            </div>

            {/* Step Fields */}
            <div className="mt-5 space-y-4">
              {currentStepData.fields.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`persona-${field.key}`}
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    {field.label}
                  </label>
                  {field.multiline ? (
                    <textarea
                      id={`persona-${field.key}`}
                      rows={3}
                      value={persona[field.key]}
                      onChange={(e) => {
                        updatePersonaField(field.key, e.target.value);
                        setPersonaSaved(false);
                      }}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  ) : (
                    <input
                      id={`persona-${field.key}`}
                      type="text"
                      value={persona[field.key]}
                      onChange={(e) => {
                        updatePersonaField(field.key, e.target.value);
                        setPersonaSaved(false);
                      }}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                  )}
                </div>
              ))}
            </div>

            {personaSaved ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                บันทึกข้อมูล Persona เรียบร้อยแล้ว
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200/80 px-6 py-4">
            <button
              type="button"
              disabled={personaStep === 1}
              onClick={() => setPersonaStep((s) => Math.max(1, s - 1))}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              ก่อนหน้า
            </button>

            {personaStep < 3 ? (
              <button
                type="button"
                onClick={() => setPersonaStep((s) => Math.min(3, s + 1))}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-95"
              >
                ถัดไป
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPersonaSaved(true);
                  window.setTimeout(() => setOpenDrawer('none'), 500);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-95"
              >
                <Check className="h-4 w-4" strokeWidth={1.75} />
                บันทึก Persona
              </button>
            )}
          </div>
        </div>
      ) : null}

      {/* 2. Notifications Slide-Over Drawer */}
      {openDrawer === 'notices' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ศูนย์แจ้งเตือนการติดตามลูกค้า"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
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
                                <Check className="h-3 w-3 text-emerald-600" strokeWidth={2} />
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
                            <CalendarPlus className="h-3 w-3" strokeWidth={1.75} />
                            .ics
                          </button>

                          <button
                            type="button"
                            onClick={() => markDealContacted(deal.id)}
                            className="ml-auto inline-flex h-7 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-blue-700"
                          >
                            <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />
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

      {/* 3. Kie.ai Settings Modal */}
      {openDrawer === 'settings' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ตั้งค่าการเชื่อมต่อ Kie.ai"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
                <h2 className="text-base font-semibold text-slate-900">
                  ตั้งค่า Kie.ai API
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                aria-label="ปิดหน้าต่างตั้งค่า"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  โหมดการทำงาน
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'demo', label: 'Smart Demo' },
                      { id: 'byok', label: 'BYOK Key' },
                      { id: 'enterprise', label: 'Enterprise' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setKieSettings((prev) => ({ ...prev, tier: t.id }));
                        if (t.id === 'demo') setKieVerified(false);
                      }}
                      className={`h-9 rounded-xl border text-xs font-medium transition-colors ${
                        kieSettings.tier === t.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="kie-api-key"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Kie.ai API Key
                </label>
                <div className="relative">
                  <input
                    id="kie-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    value={kieSettings.apiKey}
                    onChange={(e) => {
                      setKieVerified(false);
                      setKieSettings((prev) => ({
                        ...prev,
                        apiKey: e.target.value,
                        tier: e.target.value.trim() ? 'byok' : 'demo',
                      }));
                    }}
                    placeholder="เช่น kie_live_xxxxxxxxxxxx (เว้นว่างเพื่อใช้ Demo)"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label={showApiKey ? 'ซ่อนคีย์' : 'แสดงคีย์'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showApiKey ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="kie-model"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    โมเดล AI
                  </label>
                  <select
                    id="kie-model"
                    value={kieSettings.model}
                    onChange={(e) =>
                      setKieSettings((prev) => ({ ...prev, model: e.target.value }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="gpt-4o-mini">gpt-4o-mini</option>
                    <option value="gpt-4o">gpt-4o</option>
                    <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                    <option value="claude-3-5-sonnet">claude-3-5-sonnet</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="kie-base-url"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Base URL
                  </label>
                  <input
                    id="kie-base-url"
                    type="url"
                    value={kieSettings.baseUrl}
                    onChange={(e) => {
                      setKieVerified(false);
                      setKieSettings((prev) => ({ ...prev, baseUrl: e.target.value }));
                    }}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {healthStatus ? (
                <p className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800">
                  {healthStatus}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200/80 px-6 py-4">
              <button
                type="button"
                onClick={handleCheckHealth}
                disabled={checkingHealth}
                className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                {checkingHealth ? 'กำลังตรวจสอบ...' : 'ทดสอบการเชื่อมต่อ'}
              </button>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                className="inline-flex h-9 items-center rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-medium text-white shadow-xs hover:opacity-95"
              >
                เสร็จสิ้น
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 4. View-Aware ? คู่มือหน้านี้ Modal */}
      {openDrawer === 'guide' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="คู่มือการใช้งานหน้านี้"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
              <div>
                <p className="text-[11px] font-medium text-blue-600">
                  คู่มือหน้านี้
                </p>
                <h2 className="text-base font-semibold text-slate-900">
                  {activeNav.title}
                </h2>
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

            <div className="px-6 py-5">
              <ol className="space-y-3.5">
                {activeNav.guideSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-slate-700">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700 tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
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
