import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Headphones,
  Layers,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';

const SELF_SERVE_STEPS = [
  {
    step: '01',
    icon: FileText,
    title: 'อัปโหลด PDF สินค้าเข้าคลัง KB (5 นาที)',
    desc: 'โยนไฟล์โบรชัวร์หรือใบราคา PDF ของบริษัท ให้ AI สกัดจุดขายและราคาเข้า Workspace ส่วนตัวทันที',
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
];

const PLANS = [
  {
    name: 'Beginner',
    price: '฿6,000',
    unit: '/ เดือน',
    badge: 'Free Trial 30 วัน',
    featured: false,
    desc: 'ครบชุด Flow ปิดการขายหลัก A1–A7 พร้อมใช้งานได้ทันทีไม่ต้องรอเซลล์',
    features: [
      'A1 Dashboard พัฒนาเซลล์ (ไม่ทับ CRM เดิม)',
      'A2 ดึงข้อมูลเว็บ/เพจลูกค้าจริง + AI',
      'A3 จับคู่สินค้า & ลิงก์ใบเสนอราคา /q/ นับยอดเปิดดู',
      'A4 ถอดเสียงประชุมจริง + สรุป MoM',
      'A6 แจ้งเตือน Follow-Up 09:00 น. + A7 สรุป 1 หน้า',
    ],
    cta: 'เริ่มทดลองใช้ฟรี 30 วัน',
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
    cta: 'เริ่มทดลองใช้ Pro ฟรี 30 วัน',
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
];

export default function WelcomeLandingPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] text-white shadow-xs">
              <Layers className="h-4 w-4" strokeWidth={2} />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-slate-950">
                Sale AITeamMate
              </p>
              <p className="text-[11px] text-slate-500">
                AI Digital Teammates for B2B Sales
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Play className="h-3.5 w-3.5 text-[#1D4ED8]" />
              ลองเล่น Sandbox
            </Link>
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
            >
              เริ่มฟรี 30 วัน
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-12 sm:px-6 lg:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-[#1D4ED8]">
              <Sparkles className="h-3.5 w-3.5" />
              Self-Serve Subscription · ทดลองใช้ฟรี 30 วัน ไม่ต้องผูกบัตร
            </div>
            <h1 className="mt-5 text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.15]">
              ทีมงาน AI ผู้ช่วยทีมขาย 10 Agents ที่เรียนรู้และโตไปพร้อมบริษัทคุณ
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
              อัดเสียงประชุม A4 ครั้งเดียว ข้อมูลจะถูกแยกเก็บปลอดภัยด้วย Multi-Tenant RLS
              แล้วป้อนต่อให้ A1–A10 ช่วยวิจัยลูกค้า สร้างลิงก์ใบเสนอราคา เตือนติดตาม และโค้ชทีมขายโดยไม่ทับซ้อนกับ Salesforce หรือ CRM เดิมของคุณ
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/login"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 sm:w-auto"
              >
                เริ่มทดลองใช้ฟรี 30 วันทันที
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 sm:w-auto"
              >
                <Play className="h-4 w-4 text-[#1D4ED8]" />
                เปิดทดลองใน Demo Sandbox (ไม่ต้องล็อกอิน)
              </Link>
            </div>
          </div>

          {/* 2-Mode Architecture Highlight */}
          <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                <Building2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
                สำหรับบริษัทที่มี CRM เดิมแล้ว (Salesforce / HubSpot / Zoho)
              </div>
              <h2 className="mt-3 text-base font-semibold text-slate-950">
                A1 โฟกัสพัฒนาเซลล์อย่างเดียว ไม่ทับซ้อน Pipeline เดิม
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                ไม่ต้องย้ายระบบ CRM เดิม ใช้ Sale AITeamMate เสริมพลังวิจัยลูกค้า ถอดเสียงประชุม โค้ชทีมขาย
                และส่งข้อมูลดีลกลับเข้า Salesforce ผ่าน Make.com Blueprint ได้ใน 5 นาที
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#1D4ED8]">
                <Users className="h-3.5 w-3.5" />
                สำหรับ SME ที่ยังไม่มี CRM (CRM Add-on)
              </div>
              <h2 className="mt-3 text-base font-semibold text-slate-950">
                เปิดโหมด A5 Auto-CRM &amp; Google Sheets 2-Way Sync ทันที
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                เปิดสวิตช์ CRM Pipeline บนแดชบอร์ด A1 พร้อมบอร์ด Kanban, ร่างอัปเดต CRM จากเสียงประชุม A4,
                และซิงก์ตารางดีล 2 ทางเข้า Google Sheets ของบริษัทคุณ
              </p>
            </div>
          </div>
        </section>

        {/* 4-Step Self-Serve Flow */}
        <section className="border-y border-slate-200/80 bg-white py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#1D4ED8] uppercase">
                Netflix-Style Self-Serve Onboarding
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">
                เริ่มใช้งานเองได้ใน 4 ขั้นตอน ไม่ต้องรอทีมเซลล์มานั่งเดโม
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SELF_SERVE_STEPS.map((s) => {
                const Icon = s.icon;
                return (
                  <div
                    key={s.step}
                    className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        STEP {s.step}
                      </span>
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#1D4ED8] shadow-xs ring-1 ring-slate-200">
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </div>
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-slate-950">
                      {s.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {s.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Transparent Subscription Pricing */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-wider text-[#1D4ED8] uppercase">
              Transparent Pricing
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">
              แพ็กเกจรายเดือนชัดเจน เริ่มต้นทดลองใช้ฟรี 30 วัน
            </h2>
            <p className="mt-2 text-xs text-slate-600">
              ค่า AI Token (Google Gemini API) คิดตามใช้งานจริง (Pay-per-use) โปร่งใสและควบคุมโควตาได้ทุก Workspace
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-2xl border p-6 ${
                  plan.featured
                    ? 'border-[#1D4ED8] bg-[#09090B] text-white shadow-lg'
                    : 'border-slate-200 bg-white text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.04)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">{plan.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        plan.featured
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-blue-50 text-[#1D4ED8]'
                      }`}
                    >
                      {plan.badge}
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-3xl font-semibold tracking-tight">
                      {plan.price}
                    </span>
                    <span
                      className={`text-xs ${
                        plan.featured ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {plan.unit}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      plan.featured ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {plan.desc}
                  </p>

                  <ul className="mt-5 space-y-2.5 text-xs">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            plan.featured ? 'text-blue-400' : 'text-emerald-600'
                          }`}
                          strokeWidth={2.25}
                        />
                        <span className={plan.featured ? 'text-slate-100' : 'text-slate-700'}>
                          {f}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={plan.href}
                  className={`mt-6 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-colors ${
                    plan.featured
                      ? 'bg-[#1D4ED8] text-white hover:bg-blue-600'
                      : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {plan.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Multi-Tenant RLS แยกข้อมูลทุกบริษัทเด็ดขาด
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
              <CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />
              รองรับ PDPA (ลบไฟล์เสียงชั่วคราวหลังถอดเสียงทันที)
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
