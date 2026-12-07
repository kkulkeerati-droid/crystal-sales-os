'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Award,
  BookOpenCheck,
  CalendarRange,
  Check,
  CheckCircle2,
  FileText,
  GraduationCap,
  Headphones,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  UserCog,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HelpTip } from '@/components/HelpTip';
import { RoleplayProgressSection } from '@/components/team/RoleplayProgressSection';
import {
  TEMP_META,
  formatCompactThb,
  formatDuration,
  formatNumber,
} from '@/lib/formatters';
import { buildCallFeedFromPreset } from '@/lib/industryPresets';
import { TEAM_REPS } from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type {
  BusinessPersona,
  CallFeedItem,
  IndustryPreset,
  TeamRep,
} from '@/lib/types';

interface TrainingPillar {
  id: string;
  title: string;
  summary: string;
}

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  customerReadyAnswer: string;
}

interface RepCoachingPlan {
  day30: string;
  day60: string;
  day90: string;
  managerChecklist: string[];
}

function buildDynamicTraining(
  persona: BusinessPersona,
  extraSpec: string,
  preset: IndustryPreset
): { pillars: TrainingPillar[]; questions: QuizQuestion[]; sourceLabel: string } {
  const brand = persona.companyName.trim() || preset.persona.companyName;
  const product = persona.productService.trim() || preset.persona.productService;
  const icp = persona.targetCustomer.trim() || preset.persona.targetCustomer;
  const price = persona.priceRange.trim() || preset.persona.priceRange;
  const uvp = persona.uniqueValue.trim() || preset.persona.uniqueValue;
  const objections =
    persona.commonObjections.trim() || preset.persona.commonObjections;
  const specNote = extraSpec.trim();

  const primaryObjection =
    objections.split(',')[0]?.trim() || preset.roleplay.sampleObjection;

  const pillars: TrainingPillar[] = [
    {
      id: 'p1',
      title: `1. สินค้าหลัก & กลุ่มเป้าหมาย (${brand})`,
      summary: `${product} — ออกแบบมาเพื่อ ${icp}`,
    },
    {
      id: 'p2',
      title: '2. จุดขายเหนือคู่แข่ง (Unique Value)',
      summary: specNote ? `${uvp} · สเปกเสริม: ${specNote.slice(0, 110)}` : uvp,
    },
    {
      id: 'p3',
      title: `3. ช่วงราคา & เงื่อนไขภาษี (${preset.taxBadge})`,
      summary: `ช่วงงบ ${price} — ${preset.coldEmail.roiMetricText} | ชำระเงิน: ${preset.paymentTerms}`,
    },
    {
      id: 'p4',
      title: '4. ข้อโต้แย้งหลักที่ทีมต้องรับมือให้ได้',
      summary: `ประเด็นที่พบบ่อย: ${objections} — ใช้หลัก รับฟังก่อน + อ้างอิง ${preset.productSuggestion.caseStudyTitle} + ปิดนัดขั้นตอนถัดไป`,
    },
  ];

  const questions: QuizQuestion[] = [
    {
      id: 'q1',
      question: `เมื่อลูกค้ากลุ่ม "${icp}" ตั้งข้อกังวลว่า "${primaryObjection}" ทีมของ ${brand} ควรชูจุดขายใดเป็นอันดับแรก?`,
      options: [
        'ลดราคาทันที 15–20% เพื่อปิดการขายในวันนั้นเลยโดยไม่อธิบายความคุ้มค่า',
        `ชูจุดขายหลัก "${uvp}" พร้อมอ้างอิง ${preset.productSuggestion.caseStudyTitle}`,
        'ส่งแคตตาล็อกราคาให้ลูกค้าไปอ่านเองทั้งหมดแล้วรอเดือนหน้าค่อยทักซ้ำ',
      ],
      correctIndex: 1,
      customerReadyAnswer: `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "เข้าใจความกังวลเรื่อง ${primaryObjection} ครับ/ค่ะ เราจึงออกแบบ ${product} โดยมีจุดเด่นคือ ${uvp} (${preset.productSuggestion.caseStudyOutcome})"`,
    },
    {
      id: 'q2',
      question: `หากลูกค้าหรือฝ่ายจัดซื้อสอบถามเรื่องงบประมาณในช่วง "${price}" (${preset.taxBadge}) แนวทางนำเสนอความคุ้มค่าที่ดีที่สุดคือข้อใด?`,
      options: [
        'แจ้งราคาเต็มอย่างเดียวโดยไม่เทียบผลลัพธ์และเงื่อนไขการชำระเงิน',
        `อธิบายผลลัพธ์ (${preset.coldEmail.roiMetricText}) ควบคู่กับเงื่อนไขที่ยืดหยุ่น: ${preset.paymentTerms}`,
        'แนะนำให้ลูกค้าไปลองใช้ของราคาถูกสุดในตลาดก่อนแล้วค่อยกลับมา',
      ],
      correctIndex: 1,
      customerReadyAnswer: `คำตอบมาตรฐานสำหรับลูกค้า: "เมื่อเทียบงบ ${price} กับผลลัพธ์ (${preset.coldEmail.roiMetricText}) พร้อมเงื่อนไข ${preset.taxBadge} (${preset.paymentTerms}) ทำให้คุ้มค่าและบริหารงบง่ายกว่ามากครับ/ค่ะ"`,
    },
    {
      id: 'q3',
      question: specNote
        ? `จากข้อมูลสินค้า/สเปกเพิ่มเติมที่อัปเดต ("${specNote.slice(0, 60)}${specNote.length > 60 ? '...' : ''}") ขั้นตอนปิดการสนทนารอบแรกที่ดีที่สุดสำหรับ ${preset.label} คือข้อใด?`
        : `หลังจากอธิบายจุดเด่นของ ${product} ครบถ้วนแล้ว ขั้นตอนปิดการสนทนาที่ดีที่สุดสำหรับ ${preset.label} คือข้อใด?`,
      options: [
        preset.team.quizIdealCloseOption,
        'รอให้ลูกค้าทักแชทกลับมาเองเมื่อพร้อมตัดสินใจซื้อ',
        'ส่งลิงก์หน้าเว็บไซต์รวมเพื่อให้ลูกค้าไปเปรียบเทียบเองทั้งหมด',
      ],
      correctIndex: 0,
      customerReadyAnswer: preset.team.quizCustomerReadyClose,
    },
  ];

  const hasPersona = Boolean(
    persona.companyName.trim() || persona.productService.trim()
  );
  const sourceLabel = specNote
    ? hasPersona
      ? `${preset.label} (${brand}) + สเปกเพิ่มเติม`
      : `${preset.label} + สเปกเพิ่มเติม`
    : hasPersona
    ? `${preset.label} (${brand})`
    : `มาตรฐาน ${preset.label}`;

  return { pillars, questions, sourceLabel };
}

function getRepCoachingPlan(
  rep: TeamRep,
  preset: IndustryPreset
): RepCoachingPlan {
  const topDeal = preset.sampleDeals[0]?.company ?? 'ลูกค้ารายใหญ่ของทีม';
  const topObj = rep.recentObjection;

  if (rep.status === 'PASS') {
    return {
      day30: `จัดทำสคริปต์และอัดคลิป Leader Benchmark ต้นแบบสำหรับกลุ่ม ${preset.label}`,
      day60: `รักษา Win Rate ≥35% ด้วยการคุมส่วนลดไม่เกิน 5% และใช้ ${preset.taxBadge} ปิดดีล`,
      day90: `ดูแลดีลขนาดใหญ่ระดับ ${preset.productSuggestion.enterpriseName} และเป็น Peer Coach ให้ทีม`,
      managerChecklist: [
        `ชื่นชมจุดแข็ง: ${rep.topStrength}`,
        `ทบทวนเคสเจรจาต่อรองล่าสุด (${topDeal}): "${topObj}"`,
        'มอบหมายบันทึกวิดีโอต้นแบบหัวหน้า (Leader Benchmark) 1 คลิปสัปดาห์นี้',
      ],
    };
  }
  return {
    day30: `ซ้อมรับมือข้อโต้แย้ง "${topObj}" ใน Role-Play Studio ให้ผ่าน ≥80 ติดต่อกัน 3 รอบ`,
    day60: `ยกระดับ Win Rate ด้วยการปิดขั้นตอนถัดไป (${preset.roleplay.checkpoints[3]?.label ?? 'Next Step'}) ตั้งแต่รอบแรก`,
    day90: `ขยับคะแนนทีมจาก ${rep.score} สู่ ≥80 PASS และปิดดีลระดับ ${preset.productSuggestion.recommendedName} สม่ำเสมอ`,
    managerChecklist: [
      `ฟังย้อนหลังสายดีล ${topDeal} ช่วงตอบข้อโต้แย้งราคา/เงื่อนไข`,
      `ซ้อมสด 5 นาทีหัวข้อ: "${topObj}"`,
      `ตั้งเป้าทำ Product Quiz (${preset.label}) ให้ได้ 100% ก่อนพบลูกค้าสัปดาห์หน้า`,
    ],
  };
}

export default function TeamCommandPage() {
  const router = useRouter();
  const {
    persona,
    activePreset,
    roleplayHistory,
    coachingChecks,
    setCoachingChecks,
    setRematchContext,
    setOpenDrawer,
  } = useSalesOS();

  const [activeTab, setActiveTab] = useState<'command' | 'quiz'>('command');
  const [mounted, setMounted] = useState(false);
  const [coachingRep, setCoachingRep] = useState<TeamRep | null>(null);
  const [selectedCall, setSelectedCall] = useState<CallFeedItem | null>(null);

  // Dynamic Product Training Quiz state
  const [extraSpec, setExtraSpec] = useState('');
  const [appliedSpec, setAppliedSpec] = useState('');
  const [generatedNotice, setGeneratedNotice] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!coachingRep && !selectedCall) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCoachingRep(null);
        setSelectedCall(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [coachingRep, selectedCall]);

  const callFeed = useMemo(
    () => buildCallFeedFromPreset(activePreset),
    [activePreset]
  );

  const dynamicReps = useMemo<TeamRep[]>(() => {
    const heat = activePreset.team.objectionHeatmap;
    const baseVal = activePreset.defaultDealValue;
    return TEAM_REPS.map((rep, idx) => {
      const seed = activePreset.sampleDeals[idx];
      return {
        ...rep,
        role:
          seed?.owner.match(/\(([^)]+)\)/)?.[1] ?? activePreset.label.slice(0, 14),
        avgDealValue: seed?.value ?? baseVal,
        recentObjection: heat[idx]?.category ?? rep.recentObjection,
      };
    });
  }, [activePreset]);

  const teamSummary = useMemo(() => {
    const avgScore = Math.round(
      dynamicReps.reduce((sum, rep) => sum + rep.score, 0) / dynamicReps.length
    );
    const passCount = dynamicReps.filter((r) => r.status === 'PASS').length;
    const totalCalls = dynamicReps.reduce((sum, rep) => sum + rep.callsCount, 0);
    return { avgScore, passCount, totalCalls };
  }, [dynamicReps]);

  const heatmapData = useMemo(() => {
    return activePreset.team.objectionHeatmap.map((item) => ({
      ...item,
      shortLabel:
        item.category.length > 23
          ? `${item.category.slice(0, 22)}...`
          : item.category,
    }));
  }, [activePreset]);

  const trainingContent = useMemo(
    () => buildDynamicTraining(persona, appliedSpec, activePreset),
    [persona, appliedSpec, activePreset]
  );

  const quizScore = useMemo(() => {
    const correct = trainingContent.questions.filter(
      (q) => answers[q.id] === q.correctIndex
    ).length;
    const pct = Math.round((correct / trainingContent.questions.length) * 100);
    return { correct, total: trainingContent.questions.length, pct };
  }, [answers, trainingContent.questions]);

  const repPlan = useMemo(
    () => (coachingRep ? getRepCoachingPlan(coachingRep, activePreset) : null),
    [coachingRep, activePreset]
  );

  const handleGenerateTraining = () => {
    setAppliedSpec(extraSpec);
    setAnswers({});
    setSubmitted(false);
    setGeneratedNotice(
      'สร้างบทเรียน 4 เสาหลักและข้อสอบ 3 ข้อจากข้อมูลสินค้าเรียบร้อยแล้ว'
    );
    window.setTimeout(() => setGeneratedNotice(null), 2600);
  };

  const toggleChecklistPoint = (repId: string, idx: number) => {
    const key = `${repId}-${idx}`;
    setCoachingChecks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const sendRepToRolePlay = (rep: TeamRep) => {
    setRematchContext({
      company: `โจทย์ซ้อมของ ${rep.name} (${rep.role})`,
      contactName: rep.name,
      buyerLevel:
        rep.role === 'B2B'
          ? 'procurement'
          : rep.role === 'SDR'
          ? 'staff'
          : 'c_level',
      scenario: rep.coachingFocus,
      objectionToPractice: rep.recentObjection,
      source: 'team',
    });
    setCoachingRep(null);
    router.push('/roleplay');
  };

  const sendCallToRolePlay = (call: CallFeedItem) => {
    setRematchContext({
      company: call.company,
      contactName: call.contactName,
      buyerLevel: 'manager',
      scenario: call.summary,
      objectionToPractice: call.keyObjection,
      source: 'team',
    });
    setSelectedCall(null);
    router.push('/roleplay');
  };

  return (
    <div className="min-w-0 space-y-6">
      {/* Clean 2-Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <button
            type="button"
            onClick={() => setActiveTab('command')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'command'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
            Team Command & 1-on-1 Coaching
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('quiz')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'quiz'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" strokeWidth={1.75} />
            Product Training Quiz
          </button>
        </div>

        <HelpTip
          title="การพัฒนาทีมและติดตามผล Role-Play"
          what="สลับระหว่างหน้าสั่งการทีมขาย 1-on-1 (พร้อมตารางความก้าวหน้า Role-Play และแผน 30-60-90 วัน) และห้องสร้างบทเรียน + ข้อสอบอัตโนมัติ"
          when="ใช้ฝึกพนักงานใหม่ก่อนออกพบลูกค้าและตรวจมาตรฐานทีมขายรายสัปดาห์"
          result="เช็กลิสต์โค้ชและคะแนน Role-Play บันทึกผ่านระบบ Workspace ของแอปและรวมอยู่ในไฟล์สำรอง .json อัตโนมัติ"
        />
      </div>

      {activeTab === 'command' ? (
        <>
          {/* Compact Team Summary Strip */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  คะแนนเฉลี่ยทีม
                </span>
                <Award className="h-4 w-4 text-blue-600" strokeWidth={1.75} />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatNumber(teamSummary.avgScore)} / 100
              </p>
              <p className="mt-1 text-xs text-slate-500">เกณฑ์มาตรฐานทีม ≥80</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  ผ่านเกณฑ์พร้อมลงสนาม
                </span>
                <SlidersHorizontal
                  className="h-4 w-4 text-emerald-600"
                  strokeWidth={1.75}
                />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatNumber(teamSummary.passCount)} /{' '}
                {formatNumber(dynamicReps.length)} คน
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ต้องซ้อมเพิ่ม{' '}
                {formatNumber(dynamicReps.length - teamSummary.passCount)} คน
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Cloud PBX Call Volume
                </span>
                <PhoneCall
                  className="h-4 w-4 text-slate-400"
                  strokeWidth={1.75}
                />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatNumber(teamSummary.totalCalls)} สาย
              </p>
              <p className="mt-1 text-xs text-slate-500">
                บันทึกอัตโนมัติพร้อม MoM ล่าสุด {formatNumber(callFeed.length)}{' '}
                สาย ({activePreset.label})
              </p>
            </div>
          </section>

          {/* Role-Play Progress & History (filtered by activePreset.id) */}
          <RoleplayProgressSection
            roleplayHistory={roleplayHistory}
            industryId={activePreset.id}
            industryLabel={activePreset.label}
            reps={dynamicReps}
            onStartRoleplay={() => router.push('/roleplay')}
          />

          {/* Main Grid: Team Leaderboard (7 cols) + Recharts Horizontal BarChart Heatmap (5 cols) */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Team Leaderboard */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Team Leaderboard
                  </h2>
                  <HelpTip
                    title="อันดับคะแนนทีมขาย"
                    what="จัดอันดับความพร้อมของพนักงานขายตามคะแนนสายจริงและ Win Rate"
                    when="ใช้คัดเลือกคนเข้าโค้ช 1-on-1 และวางแผน 30-60-90 วัน"
                    result="กดปุ่ม โค้ช 1-on-1 เพื่อเปิดแผน 30-60-90 วัน, เช็กลิสต์คุยกับลูกทีม และส่งซ้อม Role-Play"
                  />
                </div>
                <span className="text-xs text-slate-400">เกณฑ์ผ่าน ≥80</span>
              </div>

              <div className="divide-y divide-slate-100">
                {dynamicReps.map((rep) => {
                  const isPass = rep.status === 'PASS';
                  return (
                    <div
                      key={rep.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:px-6"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                          {rep.avatarInitials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {rep.name}{' '}
                            <span className="font-normal text-slate-400">
                              · {rep.role}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {formatNumber(rep.callsCount)} สาย · Win Rate{' '}
                            {formatNumber(rep.winRate)}% · เฉลี่ย{' '}
                            {formatCompactThb(rep.avgDealValue)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-sm font-semibold text-slate-900 tabular-nums">
                            {formatNumber(rep.score)}/100
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              isPass ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isPass ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                            />
                            {isPass ? 'PASS ≥80' : 'NEEDS DRILL'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCoachingRep(rep)}
                          className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                        >
                          โค้ช 1-on-1
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Win/Loss Objection Heatmap (Recharts Horizontal BarChart) */}
            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Objection Heatmap
                  </h2>
                  <HelpTip
                    title="แผนที่ข้อโต้แย้งของทีม"
                    what="แสดงสัดส่วนข้อโต้แย้ง 5 อันดับแรกที่ลูกค้าพูดบ่อยที่สุด (รวม 100%)"
                    when="ใช้วางแผนสคริปต์และหัวข้อซ้อมประจำสัปดาห์ให้ตรงจุดอ่อนจริง"
                    result="นำเมาส์ชี้บนแท่งกราฟเพื่อดูอัตราชนะเมื่อรับมือได้และแนวทางตอบกลับ"
                  />
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  รวม 100%
                </span>
              </div>

              <div className="h-[250px] w-full min-w-0 overflow-hidden">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={heatmapData}
                      layout="vertical"
                      margin={{ top: 4, right: 18, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke="#F1F5F9"
                      />
                      <XAxis
                        type="number"
                        domain={[0, 40]}
                        unit="%"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                      />
                      <YAxis
                        type="category"
                        dataKey="shortLabel"
                        width={120}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#475569', fontSize: 11 }}
                      />
                      <Tooltip
                        cursor={{ fill: '#F8FAFC' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const item = payload[0]
                            .payload as (typeof heatmapData)[number];
                          return (
                            <div className="max-w-[260px] rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
                              <p className="font-semibold text-slate-900">
                                {item.category}
                              </p>
                              <p className="mt-1 text-slate-600 tabular-nums">
                                สัดส่วน: {item.percentage}% · Win Rate
                                เมื่อรับมือได้: {item.winRateWhenHandled}%
                              </p>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-blue-700">
                                แนวตอบ: {item.sampleRebuttal}
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="percentage"
                        radius={[0, 6, 6, 0]}
                        barSize={20}
                      >
                        {heatmapData.map((entry, idx) => (
                          <Cell
                            key={entry.id}
                            fill={
                              idx === 0
                                ? '#2563EB'
                                : idx === 1
                                ? '#3B82F6'
                                : '#93C5FD'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full animate-pulse rounded-xl bg-slate-50" />
                )}
              </div>
            </div>
          </section>

          {/* Live Cloud PBX Call Feed (Table on md+, Card List on <md) */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Live Cloud PBX Call Feed
                </h2>
                <HelpTip
                  title="ฟีดสายโทรเข้า-ออก Cloud PBX"
                  what="รวมสายการขายที่บันทึกเสียงและสรุป MoM อัตโนมัติจากระบบโทรศัพท์องค์กร"
                  when="ใช้สุ่มตรวจคุณภาพสายของทีมและดึงเคสจริงมาซ้อมแก้มือ"
                  result="คลิก ดู MoM เพื่ออ่านสรุป หรือกด ซ้อมแก้มือ เพื่อส่งเข้าห้อง Role-Play"
                />
              </div>
              <span className="text-xs text-slate-400">อัปเดตอัตโนมัติ</span>
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                    <th className="px-6 py-3">เวลา / เซลส์</th>
                    <th className="px-4 py-3">บริษัท / ลูกค้า</th>
                    <th className="px-4 py-3">ข้อโต้แย้งหลัก</th>
                    <th className="px-4 py-3 text-right">ความยาว</th>
                    <th className="px-4 py-3 text-right">คะแนน</th>
                    <th className="px-6 py-3 text-right">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {callFeed.map((call) => {
                    const tempInfo = TEMP_META[call.temp];
                    return (
                      <tr
                        key={call.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-6 py-3.5">
                          <p className="text-xs font-semibold text-slate-900 tabular-nums">
                            {call.timestamp}
                          </p>
                          <p className="text-xs text-slate-500">
                            {call.repName}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`}
                            />
                            <p className="max-w-[210px] truncate font-medium text-slate-900">
                              {call.company}
                            </p>
                          </div>
                          <p className="pl-3.5 text-xs text-slate-500">
                            {call.contactName}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="max-w-[220px] truncate text-xs text-slate-600">
                            {call.keyObjection}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-slate-500 tabular-nums">
                          {formatDuration(call.durationSec)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              call.score >= 80
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {formatNumber(call.score)}/100
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedCall(call)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              <FileText
                                className="h-3.5 w-3.5 text-slate-400"
                                strokeWidth={1.75}
                              />
                              ดู MoM
                            </button>
                            <button
                              type="button"
                              onClick={() => sendCallToRolePlay(call)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                            >
                              <Headphones
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                              ซ้อมแก้มือ
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (<md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {callFeed.map((call) => {
                const tempInfo = TEMP_META[call.temp];
                return (
                  <div key={call.id} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${tempInfo.dot}`}
                          />
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {call.company}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          {call.timestamp} · {call.repName} ·{' '}
                          {formatDuration(call.durationSec)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-semibold tabular-nums ${
                          call.score >= 80
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {formatNumber(call.score)}/100
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      ข้อโต้แย้ง: {call.keyObjection}
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCall(call)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FileText
                          className="h-3.5 w-3.5 text-slate-400"
                          strokeWidth={1.75}
                        />
                        ดู MoM
                      </button>
                      <button
                        type="button"
                        onClick={() => sendCallToRolePlay(call)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        <Headphones
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                        />
                        ซ้อมแก้มือ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        /* TAB 2: Dynamic Product Training from System Data (Persona + Extra Spec) */
        <div className="space-y-6">
          {/* Dynamic Source Input Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    แหล่งข้อมูลสินค้าสำหรับสร้างบทเรียนและข้อสอบ
                  </h2>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                    {trainingContent.sourceLabel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  ดึงชื่อสินค้า ช่วงราคา USP และข้อโต้แย้งอัตโนมัติจาก Business
                  Persona หรือวางโบรชัวร์เพิ่มเติมด้านล่าง
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpenDrawer('persona')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
              >
                <UserCog
                  className="h-3.5 w-3.5 text-slate-500"
                  strokeWidth={1.75}
                />
                แก้ไข Business Persona
              </button>
            </div>

            {/* Live Persona Sync Preview Row */}
            <div className="mt-4 grid grid-cols-1 gap-3 border-y border-slate-100 py-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-slate-400">สินค้า / บริการหลัก</p>
                <p className="mt-0.5 font-medium text-slate-800">
                  {persona.productService.trim() ||
                    activePreset.persona.productService}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">ช่วงราคา</p>
                <p className="mt-0.5 font-medium text-slate-800 tabular-nums">
                  {persona.priceRange.trim() || activePreset.persona.priceRange}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">จุดขายหลัก (USP)</p>
                <p className="mt-0.5 truncate font-medium text-slate-800">
                  {persona.uniqueValue.trim() || activePreset.persona.uniqueValue}
                </p>
              </div>
            </div>

            {/* Optional Brochure / Spec Paste */}
            <div className="mt-4">
              <label
                htmlFor="extra-product-spec"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                วางข้อมูลโบรชัวร์ / สเปกสินค้าเพิ่มเติม (ไม่บังคับ)
              </label>
              <textarea
                id="extra-product-spec"
                rows={2}
                value={extraSpec}
                onChange={(e) => setExtraSpec(e.target.value)}
                placeholder="เช่น รับประกัน SLA 99.9%, มีทีม Support ภาษาไทย 7 วัน, แพ็กเกจโปรโมชั่น Q1 แถม Workshop 2 วัน..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
              {generatedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    strokeWidth={1.75}
                  />
                  {generatedNotice}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  กดปุ่มด้านขวาเพื่ออัปเดตบทเรียน 4
                  เสาหลักและข้อสอบให้ตรงกับสินค้าล่าสุด
                </span>
              )}

              <button
                type="button"
                onClick={handleGenerateTraining}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
                สร้างบทเรียน & ข้อสอบจากข้อมูลสินค้านี้
              </button>
            </div>
          </section>

          {/* 4-Pillar Product Summary */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {trainingContent.pillars.map((pillar) => (
              <div
                key={pillar.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
              >
                <div className="flex items-center gap-2">
                  <BookOpenCheck
                    className="h-4 w-4 shrink-0 text-blue-600"
                    strokeWidth={1.75}
                  />
                  <h2 className="text-sm font-semibold text-slate-900">
                    {pillar.title}
                  </h2>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {pillar.summary}
                </p>
              </div>
            ))}
          </section>

          {/* 3-Question Interactive Certification Quiz */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  แบบทดสอบรับรองความรู้สินค้า (Product Certification Quiz)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  ตอบครบ 3
                  ข้อเพื่อประเมินความพร้อมพร้อมดูคำตอบมาตรฐานสำหรับตอบลูกค้า
                </p>
              </div>

              {submitted ? (
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                      quizScore.pct >= 80
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    คะแนน {quizScore.correct}/{quizScore.total} ({quizScore.pct}%)
                    · {quizScore.pct >= 80 ? 'PASS' : 'ทบทวนเพิ่ม'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers({});
                      setSubmitted(false);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ทำใหม่
                  </button>
                </div>
              ) : null}
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              {trainingContent.questions.map((q, qIdx) => {
                const picked = answers[q.id];
                const isCorrect = picked === q.correctIndex;
                return (
                  <div key={q.id} className="py-5 first:pt-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {qIdx + 1}. {q.question}
                    </p>

                    <div className="mt-3 space-y-2">
                      {q.options.map((opt, optIdx) => {
                        const selected = picked === optIdx;
                        let optionStyle =
                          'border-slate-200/90 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40';
                        if (submitted) {
                          if (optIdx === q.correctIndex) {
                            optionStyle =
                              'border-emerald-300 bg-emerald-50/70 text-emerald-900 font-medium';
                          } else if (selected && optIdx !== q.correctIndex) {
                            optionStyle =
                              'border-rose-300 bg-rose-50/70 text-rose-900';
                          }
                        } else if (selected) {
                          optionStyle =
                            'border-blue-600 bg-blue-50/70 text-blue-900 font-medium';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`flex w-full items-start gap-2.5 rounded-xl border px-4 py-3 text-left text-xs leading-relaxed transition-colors ${optionStyle}`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                                selected
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-300 bg-white text-transparent'
                              }`}
                            >
                              •
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {submitted ? (
                      <div
                        className={`mt-3 flex items-start gap-2 rounded-xl px-4 py-3 text-xs leading-relaxed ${
                          isCorrect
                            ? 'bg-emerald-50/70 text-emerald-900'
                            : 'bg-blue-50/70 text-slate-800'
                        }`}
                      >
                        {isCorrect ? (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                            strokeWidth={1.75}
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-rose-500"
                            strokeWidth={1.75}
                          />
                        )}
                        <span>{q.customerReadyAnswer}</span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {!submitted ? (
              <div className="mt-4 flex justify-end border-t border-slate-100 pt-5">
                <button
                  type="button"
                  disabled={
                    Object.keys(answers).length <
                    trainingContent.questions.length
                  }
                  onClick={() => setSubmitted(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  ส่งคำตอบประเมินผล ({Object.keys(answers).length}/
                  {trainingContent.questions.length})
                </button>
              </div>
            ) : null}
          </section>
        </div>
      )}

      {/* 1-on-1 Coaching Slide-Over Drawer (uses store coachingChecks) */}
      {coachingRep && repPlan ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
            onClick={() => setCoachingRep(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`โค้ช 1-on-1 ${coachingRep.name}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[440px]"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
              <div>
                <p className="text-[11px] font-medium text-blue-600">
                  1-on-1 Coaching & 30–60–90 Plan
                </p>
                <h2 className="text-base font-semibold text-slate-900">
                  {coachingRep.name} ({coachingRep.role})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCoachingRep(null)}
                aria-label="ปิดหน้าต่างโค้ช"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
              <div className="grid grid-cols-3 gap-3 py-4">
                <div>
                  <p className="text-[11px] text-slate-400">คะแนนรวม</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {formatNumber(coachingRep.score)}/100
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Win Rate</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {formatNumber(coachingRep.winRate)}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">จำนวนสาย</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {formatNumber(coachingRep.callsCount)}
                  </p>
                </div>
              </div>

              {/* 30 - 60 - 90 Day Coaching Plan */}
              <div className="py-5">
                <div className="flex items-center gap-1.5">
                  <CalendarRange
                    className="h-4 w-4 text-blue-600"
                    strokeWidth={1.75}
                  />
                  <h3 className="text-xs font-semibold text-slate-900">
                    แผนพัฒนา 30 – 60 – 90 วัน
                  </h3>
                </div>

                <div className="mt-3 space-y-3">
                  {[
                    {
                      tag: '30 วัน: วางรากฐาน',
                      text: repPlan.day30,
                      dot: 'bg-blue-600',
                    },
                    {
                      tag: '60 วัน: ยกระดับ Win Rate',
                      text: repPlan.day60,
                      dot: 'bg-sky-500',
                    },
                    {
                      tag: '90 วัน: ปั้นเป็น Top Closer',
                      text: repPlan.day90,
                      dot: 'bg-emerald-500',
                    },
                  ].map((phase) => (
                    <div
                      key={phase.tag}
                      className="rounded-xl bg-slate-50/80 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${phase.dot}`} />
                        <span className="text-xs font-semibold text-slate-900">
                          {phase.tag}
                        </span>
                      </div>
                      <p className="mt-1 pl-4 text-xs leading-relaxed text-slate-600">
                        {phase.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Manager 1-on-1 Talking-Point Checklist (Persisted via SalesOS store) */}
              <div className="py-5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Manager 1-on-1 Talking-Point Checklist
                  </h3>
                  <HelpTip
                    title="เช็กลิสต์การโค้ช 1-on-1"
                    what="บันทึกหัวข้อที่พูดคุยกับลูกทีมแล้วในรอบสัปดาห์นี้"
                    when="ติ๊กทีละข้อระหว่างประชุม 1-on-1 กับพนักงานขาย"
                    result="บันทึกผ่าน SalesOS Workspace และรวมอยู่ในไฟล์สำรองข้อมูล .json อัตโนมัติ"
                  />
                </div>
                <div className="mt-3 space-y-2">
                  {repPlan.managerChecklist.map((point, idx) => {
                    const isChecked = Boolean(
                      coachingChecks[`${coachingRep.id}-${idx}`]
                    );
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={isChecked}
                        onClick={() => toggleChecklistPoint(coachingRep.id, idx)}
                        className={`flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs leading-relaxed transition-colors ${
                          isChecked
                            ? 'border-emerald-200 bg-emerald-50/60 text-slate-500 line-through'
                            : 'border-slate-200/80 bg-white text-slate-700 hover:border-blue-200'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            isChecked
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isChecked ? (
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          ) : null}
                        </span>
                        <span>{point}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  ข้อโต้แย้งล่าสุดที่ควรซ้อม
                </h3>
                <p className="mt-1.5 text-sm font-medium text-rose-700">
                  {coachingRep.recentObjection}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-200/80 px-5 py-4">
              <button
                type="button"
                onClick={() => sendRepToRolePlay(coachingRep)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Headphones className="h-4 w-4" strokeWidth={1.75} />
                ส่งซ้อมโจทย์นี้ใน Role-Play Studio
              </button>
            </div>
          </aside>
        </>
      ) : null}

      {/* MoM Preview Drawer from Call Feed */}
      {selectedCall ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
            onClick={() => setSelectedCall(null)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`สรุป MoM ${selectedCall.company}`}
            className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[440px]"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-blue-600 tabular-nums">
                  Cloud PBX MoM · {selectedCall.timestamp} ·{' '}
                  {formatDuration(selectedCall.durationSec)}
                </p>
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {selectedCall.company}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                aria-label="ปิดหน้าต่าง MoM"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
              <div className="py-4">
                <p className="text-xs text-slate-500">
                  ผู้ดูแล:{' '}
                  <strong className="text-slate-800">
                    {selectedCall.repName}
                  </strong>{' '}
                  · ผู้ติดต่อ:{' '}
                  <strong className="text-slate-800">
                    {selectedCall.contactName}
                  </strong>
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  คะแนนสาย:{' '}
                  <strong className="text-slate-900">
                    {formatNumber(selectedCall.score)}/100
                  </strong>
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  สรุปการสนทนา
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {selectedCall.summary}
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  ข้อโต้แย้งหลัก
                </h3>
                <p className="mt-1.5 text-sm font-medium text-rose-700">
                  {selectedCall.keyObjection}
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  Next Step / MoM Highlight
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {selectedCall.momHighlight}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-200/80 px-5 py-4">
              <button
                type="button"
                onClick={() => sendCallToRolePlay(selectedCall)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Headphones className="h-4 w-4" strokeWidth={1.75} />
                ซ้อมแก้มือจากสายนี้ใน Role-Play
              </button>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
