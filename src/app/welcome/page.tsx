import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BrainCircuit,
  Building2,
  Check,
  CheckCircle2,
  Cpu,
  FileText,
  Headphones,
  Layers,
  Lock,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
  Webhook,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';

const PREVIEW_REPS = [
  {
    name: 'นภัสวรรณ ก.',
    recordings: '12 คลิป',
    score: 83,
    status: 'พร้อมลงสนาม',
    statusTone: 'emerald',
  },
  {
    name: 'ธนากร พ.',
    recordings: '9 คลิป',
    score: 76,
    status: 'พัฒนาต่อ Discovery',
    statusTone: 'blue',
  },
  {
    name: 'พิชญา ว.',
    recordings: '6 คลิป',
    score: 63,
    status: 'ต้องซ้อมเพิ่ม',
    statusTone: 'amber',
  },
] as const;

const BENTO_AXES = [
  { label: 'Discovery & Need', score: 78 },
  { label: 'Objection Handling', score: 69 },
  { label: 'Value & Pricing', score: 74 },
  { label: 'Next-Step Closing', score: 71 },
] as const;

const SELF_SERVE_STEPS = [
  {
    step: '01',
    icon: FileText,
    title: 'อัปโหลด PDF สินค้าเข้าคลัง KB (5 นาที)',
    desc: 'โยนไฟล์โบรชัวร์หรือใบราคา PDF ของบริษัท ให้ AI สกัดจุดขาย ราคา และข้อโต้แย้งเข้า Workspace ส่วนตัวทันที',
  },
  {
    step: '02',
    icon: Mic,
    title: 'อัดเสียงหรือวางสรุปประชุมใน A4',
    desc: 'ถอดเสียงไทย/อังกฤษอัตโนมัติ สร้างสรุป MoM ข้อโต้แย้ง และคะแนนทักษะ 4 แกนในคลิกเดียว',
  },
  {
    step: '03',
    icon: Bell,
    title: 'รับสรุป 1 หน้า A7 & เตือนติดตาม A6',
    desc: 'ไม่ลืมตาม Lead ด้วยแจ้งเตือน LINE ทุกเช้า 09:00 น. และส่งลิงก์ใบเสนอราคาออนไลน์ /q/ ที่นับยอดเปิดดูได้',
  },
  {
    step: '04',
    icon: Headphones,
    title: 'โค้ชทีมสไตล์คุณ A8 & ซ้อม Role-Play A10',
    desc: 'AI เรียนรู้สไตล์การสอนของ Sales Manager (Shadow Learning) และสร้างห้องซ้อมขายเฉพาะองค์กร',
  },
] as const;

const PLANS = [
  {
    name: 'Beginner',
    price: '฿6,000',
    unit: '/ เดือน',
    badge: 'แพ็กเกจเริ่มต้น',
    featured: false,
    desc: 'ครบชุด Flow ปิดการขายหลัก A1–A7 พร้อมใช้งานได้ทันทีไม่ต้องรอทีมเดโม',
    features: [
      'A1 Dashboard พัฒนาเซลล์ (ไม่ทับ CRM เดิม)',
      'A2 ดึงข้อมูลเว็บ/เพจลูกค้าจริง + AI',
      'A3 จับคู่สินค้า & ลิงก์ใบเสนอราคา /q/ นับยอดเปิดดู',
      'A4 ถอดเสียงประชุมจริง + สรุป MoM',
      'A6 แจ้งเตือน Follow-Up 09:00 น. + A7 สรุป 1 หน้า',
    ],
    cta: 'เริ่มใช้งานแพ็กเกจ Beginner',
    href: '/login',
  },
  {
    name: 'Pro Team',
    price: '฿9,900',
    unit: '/ เดือน',
    badge: 'แนะนำสำหรับทีมขาย',
    featured: true,
    desc: 'ปลดล็อกทีมพัฒนาเซลล์ A1–A10 + Shadow Coach + AI Role-Play สูงสุด 10 ที่นั่ง',
    features: [
      'ทุกฟีเจอร์ในแพ็ก Beginner (A1–A7)',
      'A8 Sales Team Coach + Shadow Learning สไตล์หัวหน้าทีม',
      'A9 ที่ปรึกษาธุรกิจ 4 มิติ (Product/Service/Pricing/Promo)',
      'A10 ห้องซ้อม AI Role-Play จับเวลาและให้คะแนน',
      'เชิญสมาชิกทีมจริง Owner / Manager / Rep สูงสุด 10 คน',
    ],
    cta: 'เริ่มใช้งานแพ็กเกจ Pro Team',
    href: '/login',
  },
  {
    name: 'Corporate Custom',
    price: 'ใบเสนอราคา',
    unit: 'องค์กร',
    badge: 'Dedicated / On-Premise',
    featured: false,
    desc: 'ติดตั้งแยกเฉพาะองค์กร เก็บข้อมูลฝั่งลูกค้า 100% พร้อมเชื่อมต่อ CRM เดิม',
    features: [
      'Dedicated Supabase หรือ On-Premise Docker ฝั่งลูกค้า',
      'เชื่อมต่อ Salesforce / HubSpot / Zoho / Google Sheets',
      'ไม่จำกัดที่นั่งทีมขาย + ปรับ SLA และสิทธิ์เฉพาะบริษัท',
      'Onboarding & วาง Blueprint ทีมขายแบบ Done-For-You',
    ],
    cta: 'ทดลองเล่น Sandbox ก่อนคุยทีม',
    href: '/',
  },
] as const;

export default function WelcomeLandingPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] text-[#09090B]">
      {/* Sticky Glass-White Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link
            href="/welcome"
            className="flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 sm:gap-2.5"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white shadow-xs sm:h-8 sm:w-8">
              <Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold tracking-tight text-[#09090B] sm:text-sm">
                Sale AITeamMate
              </p>
              <p className="hidden truncate text-[11px] text-slate-500 sm:block">
                B2B AI Digital Teammates · v5.2
              </p>
            </div>
          </Link>

          <nav
            aria-label="ทางลัดหน้าหลัก"
            className="hidden items-center gap-6 text-xs font-medium text-slate-600 md:flex"
          >
            <a
              href="#ecosystem"
              className="transition-colors hover:text-[#09090B]"
            >
              ระบบ A1–A10
            </a>
            <a
              href="#crm-modes"
              className="transition-colors hover:text-[#09090B]"
            >
              โหมดเชื่อมต่อ CRM
            </a>
            <a
              href="#pricing"
              className="transition-colors hover:text-[#09090B]"
            >
              แพ็กเกจราคา
            </a>
            <Link
              href="/how-to"
              className="font-semibold text-[#1D4ED8] transition-colors hover:text-[#1E40AF]"
            >
              คู่มือ How-To
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:px-3.5 sm:text-xs"
            >
              <Play
                className="hidden h-3.5 w-3.5 text-[#1D4ED8] sm:block"
                strokeWidth={1.5}
              />
              ลองเล่น Sandbox
            </Link>
            <Link
              href="/login"
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#1D4ED8] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#1E40AF] sm:h-9 sm:px-4 sm:text-xs"
            >
              เริ่มใช้งานเลย
              <ArrowRight
                className="hidden h-3.5 w-3.5 sm:block"
                strokeWidth={1.5}
              />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Section 1: Light Editorial Hero (2-col on lg) */}
        <section className="relative bg-[#F8FAFC] pt-10 pb-16 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left Column: Editorial Headline + Subcopy + 2 Clear CTAs */}
              <div className="min-w-0 lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-[#EFF4FF] px-3.5 py-1.5 text-xs font-semibold text-[#1D4ED8]">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                  <span>Self-Serve Subscription · เริ่มใช้งานได้ใน 5 นาที</span>
                </div>

                <h1 className="mt-5 text-3xl font-semibold tracking-tight text-[#09090B] leading-[1.24] sm:text-[42px] sm:leading-[1.18]">
                  ทีมงาน AI ผู้ช่วยทีมขาย 10 Agents ที่เรียนรู้และโตไปพร้อมบริษัทคุณ
                </h1>

                <p className="mt-4 text-sm leading-[1.7] text-slate-600 sm:text-base">
                  อัดเสียงประชุม A4 ครั้งเดียว ข้อมูลจะถูกแยกเก็บปลอดภัยด้วย Multi-Tenant RLS
                  แล้วป้อนต่อให้ A1–A10 ช่วยวิจัยลูกค้า สร้างลิงก์ใบเสนอราคา เตือนติดตาม
                  และโค้ชทีมขายโดยไม่ทับซ้อน Salesforce หรือ CRM เดิมของคุณ
                </p>

                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link
                    href="/login"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1E40AF] sm:w-auto"
                  >
                    สมัครใช้งานเลยทันที
                    <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-slate-50 sm:w-auto"
                  >
                    <Play
                      className="h-4 w-4 shrink-0 text-[#1D4ED8]"
                      strokeWidth={1.5}
                    />
                    เปิดทดลองใน Demo Sandbox
                  </Link>
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-slate-200/80 pt-5 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <ShieldCheck
                      className="h-4 w-4 shrink-0 text-emerald-600"
                      strokeWidth={1.5}
                    />
                    Multi-Tenant RLS แยกฐานข้อมูล
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[#1D4ED8]"
                      strokeWidth={1.5}
                    />
                    Self-Serve พร้อมใช้ใน 5 นาที
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Webhook
                      className="h-4 w-4 shrink-0 text-slate-500"
                      strokeWidth={1.5}
                    />
                    ซิงก์ CRM เดิมหรือเปิด Auto-CRM
                  </span>
                </div>
              </div>

              {/* Right Column: Realistic App Preview Showcase Card */}
              <div className="min-w-0 lg:col-span-6">
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_20px_50px_-14px_rgba(9,9,11,0.14)]">
                  {/* Obsidian App Window Bar */}
                  <div className="border-b border-zinc-800 bg-[#09090B] px-4 py-3 text-white sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-zinc-600" />
                        <span className="h-2 w-2 rounded-full bg-zinc-600" />
                        <span className="h-2 w-2 rounded-full bg-zinc-600" />
                        <span className="ml-1.5 text-xs font-medium text-zinc-300">
                          A1 Command Workspace
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          <Webhook className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                          A5 Salesforce Webhook · Synced
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-[#1D4ED8]/20 px-2.5 py-0.5 text-[11px] font-medium text-blue-200">
                        <Mic className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                        A4 MoM Voice Extractor · Verified
                      </span>
                      <span className="text-[11px] text-zinc-400 tabular-nums">
                        อัปเดตล่าสุด 09:00 น.
                      </span>
                    </div>
                  </div>

                  {/* Slate Canvas App Body */}
                  <div className="space-y-3.5 bg-[#F8FAFC] p-4 sm:p-5">
                    {/* A1 Team Scoreboard Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-md bg-[#EFF4FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                              A1
                            </span>
                            <h2 className="text-sm font-semibold text-[#09090B]">
                              Team Skill Scoreboard
                            </h2>
                            <HelpTip
                              title="คะแนนทักษะเฉลี่ยทีม (A1)"
                              what="คะแนนประเมินทักษะการขาย 4 แกนของทีม คำนวณจากบทสนทนาประชุมจริงใน A4"
                              when="ใช้ตรวจความพร้อมทีมรายสัปดาห์ก่อนลงพบลูกค้ารายสำคัญ"
                              result="เห็นจุดแข็งและทักษะที่ต้องส่งไปซ้อมต่อใน A10 Role-Play ทันที"
                            />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            วิเคราะห์จากบันทึกประชุมจริง 27 ครั้ง
                          </p>
                        </div>

                        <div className="text-right tabular-nums">
                          <p className="text-2xl font-semibold tracking-tight text-[#09090B]">
                            73
                            <span className="text-xs font-medium text-slate-400">
                              /100
                            </span>
                          </p>
                          <p className="text-[11px] font-medium text-[#1D4ED8]">
                            +6 pts เดือนนี้
                          </p>
                        </div>
                      </div>

                      {/* Crystal Blue Progress Bar */}
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#1D4ED8]"
                          style={{ width: '73%' }}
                        />
                      </div>

                      {/* Rep Rows */}
                      <div className="mt-4 divide-y divide-slate-100">
                        {PREVIEW_REPS.map((rep) => (
                          <div
                            key={rep.name}
                            className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#09090B]">
                                {rep.name}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                A4 · {rep.recordings}
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-2.5">
                              <span className="text-xs font-semibold text-[#09090B] tabular-nums">
                                {rep.score}/100
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  rep.statusTone === 'emerald'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : rep.statusTone === 'blue'
                                    ? 'bg-[#EFF4FF] text-[#1D4ED8]'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {rep.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 2-Card Bottom Telemetry Strip */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-500">
                            A4 · ล่าสุดที่สกัดแล้ว
                          </span>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            PDPA ลบเสียงแล้ว
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-semibold text-[#09090B]">
                          บริษัท สยามโลจิสติกส์ จำกัด
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                          สกัด 3 ข้อโต้แย้ง + สร้างลิงก์ใบเสนอราคา /q/ พร้อมติดตาม
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-500">
                            A5 · Outbound CRM Sync
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-[#1D4ED8] tabular-nums">
                            200 OK
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-semibold text-[#09090B] tabular-nums">
                          ซิงก์ดีลมูลค่า ฿1,450,000
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                          ส่งเข้า Salesforce Pipeline ผ่าน Make.com Blueprint อัตโนมัติ
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Obsidian #09090B Dark Bento Architecture Grid */}
        <section
          id="ecosystem"
          className="border-y border-zinc-800 bg-[#09090B] py-16 text-white sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-blue-400 uppercase">
                A1–A10 AI Teammate Ecosystem
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white leading-[1.3] sm:text-3xl">
                ระบบนิเวศ AI 10 เอเจนต์ที่เชื่อมข้อมูลการขายทั้งทีมไว้ใน Flow เดียว
              </h2>
              <p className="mt-3 text-sm leading-[1.65] text-zinc-400">
                ไม่ต้องแยกหลายเครื่องมือ ตั้งแต่เตรียมข้อมูลก่อนเข้าพบ ถอดเสียงประชุม
                ซิงก์เข้า CRM ไปจนถึงโค้ชและซ้อมขายเฉพาะองค์กร
              </p>
            </div>

            {/* 12-Col Bento Grid */}
            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Bento Card 1: A1 Coaching Dashboard (7 cols) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111113] p-6 transition-colors duration-200 hover:border-[#1D4ED8] md:col-span-7">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                      A1 · Coaching Dashboard
                    </span>
                    <BarChart3
                      className="h-5 w-5 text-blue-400"
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-white">
                    วัดทักษะทีมขาย 4 แกนจากบทสนทนาจริง ไม่ทับซ้อน CRM
                  </h3>
                  <p className="mt-2 text-xs leading-[1.65] text-zinc-400 sm:text-sm">
                    เห็นภาพรวมคะแนนทีม ความพร้อมรายบุคคล (PASS &gt;= 80) และหัวข้อที่ลูกค้าโต้แย้งบ่อยที่สุด
                    โดยยังคงข้อมูลดีลหลักไว้ใน CRM เดิมของคุณ
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl border border-[#27272A] bg-[#18181B] p-4 sm:grid-cols-4">
                  {BENTO_AXES.map((axis) => (
                    <div key={axis.label} className="min-w-0">
                      <p className="truncate text-[11px] text-zinc-400">
                        {axis.label}
                      </p>
                      <p className="mt-1 text-base font-semibold text-white tabular-nums">
                        {axis.score}
                        <span className="text-[11px] font-normal text-zinc-500">
                          %
                        </span>
                      </p>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-[#1D4ED8]"
                          style={{ width: `${axis.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bento Card 2: A4 Voice-to-MoM & PDPA Auto-Delete (5 cols) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111113] p-6 transition-colors duration-200 hover:border-[#1D4ED8] md:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                      A4 · Voice-to-MoM
                    </span>
                    <Mic className="h-5 w-5 text-blue-400" strokeWidth={1.5} />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-white">
                    ถอดเสียงประชุมไทย/อังกฤษ &amp; ลบเสียงทันทีตามหลัก PDPA
                  </h3>
                  <p className="mt-2 text-xs leading-[1.65] text-zinc-400 sm:text-sm">
                    สกัดสรุปการประชุม (MoM) งบประมาณ ผู้มีอำนาจตัดสินใจ และ Action Items
                    พร้อมลบไฟล์เสียงชั่วคราวออกอัตโนมัติหลังถอดเสียงเสร็จ
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#18181B] px-4 py-3 text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-emerald-300">
                    <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                    PDPA Temp Audio Auto-Delete
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    VERIFIED
                  </span>
                </div>
              </div>

              {/* Bento Card 3: A5 Salesforce / HubSpot Make.com Sync (4 cols) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111113] p-6 transition-colors duration-200 hover:border-[#1D4ED8] md:col-span-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                      A5 · CRM Sync
                    </span>
                    <Webhook
                      className="h-5 w-5 text-blue-400"
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">
                    Salesforce &amp; HubSpot Make.com Sync
                  </h3>
                  <p className="mt-2 text-xs leading-[1.65] text-zinc-400">
                    ส่งข้อมูลดีลและสรุปประชุมจาก A4 กลับเข้า CRM องค์กรผ่าน Outbound Webhook
                    พร้อมดาวน์โหลด Make.com Blueprint และลายเซ็น HMAC-SHA256
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-1.5">
                  {['Salesforce', 'HubSpot', 'Zoho', 'Google Sheets'].map(
                    (crm) => (
                      <span
                        key={crm}
                        className="rounded-lg border border-zinc-800 bg-[#18181B] px-2.5 py-1 text-[11px] font-medium text-zinc-300"
                      >
                        {crm}
                      </span>
                    )
                  )}
                </div>
              </div>

              {/* Bento Card 4: A8 Sales Manager Shadow Learning (4 cols) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111113] p-6 transition-colors duration-200 hover:border-[#1D4ED8] md:col-span-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                      A8 · Shadow Learning
                    </span>
                    <BrainCircuit
                      className="h-5 w-5 text-blue-400"
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">
                    โค้ชทีมด้วยสไตล์ของ Sales Manager คุณ
                  </h3>
                  <p className="mt-2 text-xs leading-[1.65] text-zinc-400">
                    ป้อนแนวทางตอบคำถามและหลักคิดของหัวหน้าทีมเข้าคลัง Shadow Coach
                    เพื่อให้ AI สอนน้องใหม่ตามมาตรฐานจริงของบริษัท
                  </p>
                </div>

                <div className="mt-5 rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-2 text-[11px] text-zinc-300">
                  เชื่อมตรงคลัง Knowledge Base &amp; แผนพัฒนา 30-60-90 วัน
                </div>
              </div>

              {/* Bento Card 5: A10 AI Role-Play Arena (4 cols) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#27272A] bg-[#111113] p-6 transition-colors duration-200 hover:border-[#1D4ED8] md:col-span-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                      A10 · Role-Play Arena
                    </span>
                    <Headphones
                      className="h-5 w-5 text-blue-400"
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">
                    ห้องซ้อมขายจำลองกับลูกค้า AI จับเวลา
                  </h3>
                  <p className="mt-2 text-xs leading-[1.65] text-zinc-400">
                    ฝึกตอบข้อโต้แย้งเรื่องราคาและคู่แข่งแบบเรียลไทม์ พร้อมเกณฑ์ให้คะแนนก่อนออกไปปิดดีลจริง
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-2 text-[11px] text-zinc-300 tabular-nums">
                  <span>โหมดฝึกเข้มข้นรายสัปดาห์</span>
                  <span className="font-semibold text-blue-300">เกณฑ์ผ่าน 80/100</span>
                </div>
              </div>
            </div>

            {/* Full A1-A10 Pipeline Strip */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#111113] px-5 py-3.5 text-xs text-zinc-400">
              <span className="font-semibold text-zinc-200">
                ครบชุด A1–A10 ใน Workspace เดียว:
              </span>
              <span className="leading-relaxed">
                A2 วิจัยบริษัทลูกค้า · A3 จับคู่สินค้า &amp; ใบเสนอราคา /q/ · A6 เตือนติดตาม 09:00 น. · A7 สรุปผู้บริหาร 1 หน้า · A9 ที่ปรึกษาธุรกิจ 4 มิติ
              </span>
            </div>
          </div>
        </section>

        {/* Section 3: Light — 2-Mode CRM Comparison + 4-Step Netflix-Style Onboarding */}
        <section id="crm-modes" className="bg-[#F8FAFC] py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            {/* 2-Mode CRM Comparison */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold tracking-wider text-[#1D4ED8] uppercase">
                  Flexible CRM Architecture
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <h2 className="text-2xl font-semibold tracking-tight text-[#09090B] leading-[1.3] sm:text-3xl">
                    เลือกโหมดการทำงานให้ตรงกับโครงสร้างทีมขายของคุณ
                  </h2>
                  <HelpTip
                    title="2 โหมดการทำงานของระบบ"
                    what="เลือกระหว่างโหมดเสริม CRM เดิม (Companion) หรือเปิดใช้ระบบจัดการดีลในตัว (Auto-CRM)"
                    when="เลือกได้ทันทีเมื่อตั้งค่า Workspace และสลับเปลี่ยนได้ตลอดเวลาในหน้า CRM"
                    result="ทีมที่มี Salesforce/HubSpot อยู่แล้วไม่ต้องย้ายข้อมูล ส่วน SME ที่ยังไม่มีก็เริ่มใช้ได้ทันที"
                  />
                </div>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Mode 1: Existing CRM */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-7">
                <div className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800">
                  <Building2
                    className="h-4 w-4 text-[#1D4ED8]"
                    strokeWidth={1.5}
                  />
                  สำหรับบริษัทที่มี CRM เดิมแล้ว (Salesforce / HubSpot / Zoho)
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#09090B]">
                  A1 โฟกัสพัฒนาเซลล์อย่างเดียว ไม่ทับซ้อน Pipeline เดิม
                </h3>
                <p className="mt-2 text-xs leading-[1.65] text-slate-600 sm:text-sm">
                  ไม่ต้องบังคับเซลล์ย้ายระบบ CRM ที่ใช้อยู่ ใช้ Sale AITeamMate
                  เสริมพลังเตรียมเข้าพบ ถอดเสียง และโค้ชทีมขายโดยส่งข้อมูลกลับเข้าระบบเดิมอัตโนมัติ
                </p>
                <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]"
                      strokeWidth={1.5}
                    />
                    <span>ซ่อน Pipeline ซ้ำซ้อนบน A1 เพื่อให้หน้าจอโฟกัสการโค้ชล้วน</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]"
                      strokeWidth={1.5}
                    />
                    <span>ส่งสรุปประชุม A4 และมูลค่าดีลกลับผ่าน Outbound Webhook</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]"
                      strokeWidth={1.5}
                    />
                    <span>ดาวน์โหลด Make.com Blueprint ตั้งค่าเชื่อมต่อเสร็จใน 5 นาที</span>
                  </li>
                </ul>
              </div>

              {/* Mode 2: SME without CRM */}
              <div className="rounded-2xl border border-blue-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-7">
                <div className="inline-flex items-center gap-2 rounded-lg bg-[#EFF4FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8]">
                  <Users className="h-4 w-4" strokeWidth={1.5} />
                  สำหรับ SME ที่ยังไม่มี CRM (CRM Add-on)
                </div>
                <h3 className="mt-4 text-lg font-semibold text-[#09090B]">
                  เปิดโหมด A5 Auto-CRM &amp; Google Sheets 2-Way Sync ทันที
                </h3>
                <p className="mt-2 text-xs leading-[1.65] text-slate-600 sm:text-sm">
                  เปิดสวิตช์ CRM Pipeline บนแดชบอร์ด A1 ได้ทันที พร้อมบอร์ด Kanban
                  และการสร้างร่างอัปเดตดีลจากเสียงประชุมโดยไม่ต้องคีย์มือ
                </p>
                <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      strokeWidth={1.5}
                    />
                    <span>บอร์ด Kanban ติดตามสถานะดีล ครบตั้งแต่ Lead จนปิดการขาย</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      strokeWidth={1.5}
                    />
                    <span>A4 สกัดความคืบหน้าและราคาเสนอเพื่อร่างอัปเดตลง A5 ให้อัตโนมัติ</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      strokeWidth={1.5}
                    />
                    <span>ซิงก์ตารางดีล 2 ทางเข้า Google Sheets ของบริษัทคุณได้ทันที</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* 4-Step Netflix-Style Self-Serve Onboarding */}
            <div className="mt-16 border-t border-slate-200/80 pt-14">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold tracking-wider text-[#1D4ED8] uppercase">
                  Netflix-Style Self-Serve Onboarding
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#09090B] leading-[1.3] sm:text-3xl">
                  เริ่มใช้งานเองได้ใน 4 ขั้นตอน ไม่ต้องรอทีมเซลล์มานั่งเดโม
                </h2>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {SELF_SERVE_STEPS.map((s) => {
                  const Icon = s.icon;
                  return (
                    <div
                      key={s.step}
                      className="rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-[#1D4ED8]/40"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                          STEP {s.step}
                        </span>
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF4FF] text-[#1D4ED8]">
                          <Icon className="h-4 w-4" strokeWidth={1.5} />
                        </div>
                      </div>
                      <h3 className="mt-4 text-sm font-semibold leading-[1.45] text-[#09090B]">
                        {s.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-[1.65] text-slate-600">
                        {s.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Light — Transparent Pricing + Pay-per-use Gemini Token Transparency */}
        <section
          id="pricing"
          className="border-t border-slate-200/80 bg-white py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold tracking-wider text-[#1D4ED8] uppercase">
                Transparent Pricing
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#09090B] leading-[1.3] sm:text-3xl">
                แพ็กเกจรายเดือนชัดเจน ไม่มีค่าใช้จ่ายแอบแฝง
              </h2>
              <p className="mt-2.5 text-sm leading-[1.65] text-slate-600">
                เลือกแพ็กเกจที่เหมาะกับขนาดทีมขาย ปรับเพิ่มที่นั่งหรือเชื่อมต่อองค์กรได้ตลอดเวลา
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col justify-between rounded-2xl border p-6 sm:p-7 ${
                    plan.featured
                      ? 'border-[#1D4ED8] bg-[#09090B] text-white shadow-xl'
                      : 'border-slate-200 bg-white text-[#09090B] shadow-[0_1px_3px_rgba(15,23,42,0.04)]'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-semibold">{plan.name}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          plan.featured
                            ? 'bg-[#1D4ED8] text-white'
                            : 'bg-[#EFF4FF] text-[#1D4ED8]'
                        }`}
                      >
                        {plan.badge}
                      </span>
                    </div>

                    <div className="mt-5 flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-3xl font-semibold tracking-tight">
                        {plan.price}
                      </span>
                      <span
                        className={`text-xs ${
                          plan.featured ? 'text-zinc-400' : 'text-slate-500'
                        }`}
                      >
                        {plan.unit}
                      </span>
                    </div>

                    <p
                      className={`mt-2.5 text-xs leading-[1.65] ${
                        plan.featured ? 'text-zinc-300' : 'text-slate-600'
                      }`}
                    >
                      {plan.desc}
                    </p>

                    <ul className="mt-6 space-y-2.5 border-t border-current/10 pt-5 text-xs">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2.5">
                          <Check
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              plan.featured ? 'text-blue-400' : 'text-emerald-600'
                            }`}
                            strokeWidth={1.5}
                          />
                          <span
                            className={`leading-[1.55] ${
                              plan.featured ? 'text-zinc-100' : 'text-slate-700'
                            }`}
                          >
                            {f}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={plan.href}
                    className={`mt-7 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-colors ${
                      plan.featured
                        ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                        : 'border border-slate-300 bg-white text-[#09090B] hover:bg-slate-50'
                    }`}
                  >
                    {plan.cta}
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </div>
              ))}
            </div>

            {/* Pay-per-use Gemini Token Transparency Strip */}
            <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#1D4ED8] ring-1 ring-slate-200">
                  <Cpu className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#09090B]">
                      ความโปร่งใสค่า AI Token (Google Gemini API · Pay-per-use)
                    </h3>
                    <HelpTip
                      title="การคิดค่า AI Token แบบ Pay-per-use"
                      what="ค่าประมวลผลโมเดล Google Gemini แยกจากค่าแพ็กเกจซอฟต์แวร์ โดยคิดตามปริมาณการใช้งานจริง"
                      when="ใช้ตรวจสอบต้นทุน AI ของแต่ละบริษัทหรือเชื่อมต่อ API Key ขององค์กรเอง"
                      result="ควบคุมงบประมาณได้แม่นยำ ไม่มีค่าบวกเพิ่มแอบแฝง และตั้งเพดานรายวันได้"
                    />
                  </div>
                  <p className="mt-1 text-xs leading-[1.65] text-slate-600">
                    ค่า AI Token คิดตามการใช้งานจริงอย่างโปร่งใส หรือนำ Gemini API Key ของบริษัทมาเชื่อมต่อเอง (BYOK)
                    พร้อมตัวนับโควตารายวันในทุก Workspace
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 tabular-nums">
                  คิดตามจริง 100%
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
                  รองรับ BYOK องค์กร
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
                  ตั้งเพดานรายวันได้
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Dark Obsidian Final CTA + Trust Footer */}
        <section className="border-t border-zinc-800 bg-[#09090B] py-16 text-white sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="rounded-2xl border border-[#27272A] bg-[#111113] p-6 sm:p-10">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold tracking-wider text-blue-400 uppercase">
                    Ready in 5 Minutes
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white leading-[1.3] sm:text-3xl">
                    เริ่มปั้นทีมขายมาตรฐานเดียวกับ Top Performer ตั้งแต่วันนี้
                  </h2>
                  <p className="mt-2.5 text-sm leading-[1.65] text-zinc-400">
                    เปิด Workspace ของบริษัทคุณและเริ่มใช้งานได้ทันที หรือเข้าดูการทำงานจริงใน Demo Sandbox ก่อนตัดสินใจ
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                  >
                    สมัครใช้งานเลยทันที
                    <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#18181B] px-5 text-sm font-semibold text-white transition-colors hover:border-zinc-500"
                  >
                    <Play
                      className="h-4 w-4 shrink-0 text-blue-400"
                      strokeWidth={1.5}
                    />
                    เปิด Demo Sandbox
                  </Link>
                </div>
              </div>

              {/* Multi-Tenant RLS + PDPA Compliance Strip */}
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#27272A] pt-6 text-xs text-zinc-300">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Lock
                    className="h-4 w-4 shrink-0 text-emerald-400"
                    strokeWidth={1.5}
                  />
                  Multi-Tenant RLS แยกข้อมูลทุกบริษัทเด็ดขาด
                </span>
                <span className="inline-flex items-center gap-2 font-medium">
                  <ShieldCheck
                    className="h-4 w-4 shrink-0 text-blue-400"
                    strokeWidth={1.5}
                  />
                  รองรับ PDPA (ลบไฟล์เสียงชั่วคราวหลังถอดเสียงทันที)
                </span>
                <span className="inline-flex items-center gap-2 font-medium">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-zinc-400"
                    strokeWidth={1.5}
                  />
                  HMAC-SHA256 Signed Outbound Webhooks
                </span>
              </div>
            </div>

            {/* Trust Footer */}
            <footer className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-zinc-800/80 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5 text-zinc-300">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1D4ED8] text-white">
                  <Layers className="h-3.5 w-3.5" strokeWidth={1.5} />
                </div>
                <span className="font-semibold text-white">Sale AITeamMate</span>
                <span className="text-zinc-500">· AI Digital Teammates for B2B Sales</span>
              </div>
              <div className="flex flex-wrap items-center gap-5">
                <Link
                  href="/how-to"
                  className="transition-colors hover:text-zinc-200"
                >
                  คู่มือ How-To
                </Link>
                <Link href="/" className="transition-colors hover:text-zinc-200">
                  Demo Sandbox
                </Link>
                <Link
                  href="/login"
                  className="transition-colors hover:text-zinc-200"
                >
                  เข้าสู่ระบบ / สมัครใช้งาน
                </Link>
              </div>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
}
