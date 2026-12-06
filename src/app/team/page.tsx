'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  FileText,
  GraduationCap,
  Headphones,
  PhoneCall,
  RotateCcw,
  SlidersHorizontal,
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
import {
  LIVE_CALL_FEED,
  OBJECTION_HEATMAP,
  TEAM_REPS,
} from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type { CallFeedItem, TeamRep } from '@/lib/types';
import {
  TEMP_META,
  formatCompactThb,
  formatDuration,
} from '@/lib/formatters';

const PRODUCT_PILLARS = [
  {
    id: 'p1',
    title: '1. Core 7-Stage Acquisition Flow',
    summary:
      'ครอบคลุมตั้งแต่หาลีด, Cold Email, ประชุม First/Proposal Meeting, อัปเดต CRM อัตโนมัติ จนถึงรายงานวิเคราะห์สาเหตุปิดไม่ได้',
  },
  {
    id: 'p2',
    title: '2. Voice-to-MoM ภายใน 15 วินาที',
    summary:
      'เซลส์ไม่ต้องพิมพ์รายงานเอง แค่อัดเสียงหลังวางสาย ระบบสร้าง MoM + จุดต้องปรับ (Develop) และอัปเดต Stage ลง CRM ทันที',
  },
  {
    id: 'p3',
    title: '3. ROI & สิทธิประโยชน์หักภาษี 200%',
    summary:
      'แพ็กเกจรายปีสามารถนำเสนอความคุ้มค่าเทียบเคสที่กู้คืนได้เพียง 1 ดีล/เดือน พร้อมสิทธิ์หักค่าใช้จ่ายอบรมและซอฟต์แวร์ตามเงื่อนไข SME',
  },
  {
    id: 'p4',
    title: '4. 14-Day Onboarding & โอน Excel 48 ชม.',
    summary:
      'ลดความกังวลเรื่องทีมหน้างานไม่ยอมใช้ ด้วยทีม Customer Success ช่วยโอนไฟล์ Excel เดิมให้ฟรีภายใน 48 ชม. และประกบคู่ 14 วัน',
  },
] as const;

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  customerReadyAnswer: string;
}

const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    question:
      'เมื่อผู้บริหารกังวลว่า "ทีมขายหน้างาน 15 คนงานยุ่ง กลัวไม่ยอมกรอกข้อมูลใน CRM" ควรชูจุดขายใดเป็นอันดับแรก?',
    options: [
      'บังคับให้หัวหน้าทีมตรวจรายงานทุกวันศุกร์ตอนเย็น',
      'ชูระบบบันทึกเสียง 15 วินาทีหลังวางสายเพื่อสร้าง MoM อัตโนมัติ พร้อมทีม CS ช่วยโอน Excel ฟรีใน 48 ชม.',
      'เสนอส่วนลด 20% เพื่อให้ซื้อไปลองใช้ก่อน',
    ],
    correctIndex: 1,
    customerReadyAnswer:
      'คำตอบมาตรฐานสำหรับลูกค้า: "ทีมหน้างานไม่ต้องเสียเวลาคีย์เอกสารครับ แค่กดอัดเสียงสรุป 15 วินาทีหลังวางสาย ระบบจะสร้าง MoM และอัปเดต Pipeline ให้อัตโนมัติ พร้อมทีม CS ช่วยโอนไฟล์ Excel เดิมให้ฟรีใน 48 ชม."',
  },
  {
    id: 'q2',
    question:
      'หากฝ่ายจัดซื้อขอส่วนลด 15% และเครดิตเทอม 60 วันในรอบ Proposal Meeting แนวทางเจรจาที่ถูกต้องคือข้อใด?',
    options: [
      'ลดราคาให้ทันที 15% เพื่อรีบปิด PO ภายในสัปดาห์นี้',
      'แจ้งว่านโยบายลดราคาไม่ได้ แต่เสนอเครดิตเทอม 45 วัน + แถม Workshop อบรมทีมและ Custom Report แทน พร้อมชู ROI',
      'ขอเลื่อนการตัดสินใจไปไตรมาสหน้าเพื่อรอนโยบายใหม่',
    ],
    correctIndex: 1,
    customerReadyAnswer:
      'คำตอบมาตรฐานสำหรับลูกค้า: "นโยบายของเราไม่สามารถปรับลดราคา 15% ได้เนื่องจากรวม Dedicated Support แล้วครับ แต่เราสามารถอนุมัติเครดิตเทอม 45 วันและแถม Workshop อบรมทีม 2 วันเต็มแทน เพื่อให้ทีมเริ่มสร้างยอดคืนทุนได้ทันที"',
  },
  {
    id: 'q3',
    question:
      'เมื่อวิเคราะห์รายงาน Dashboard แล้วพบว่าสาเหตุปิดดีลไม่ได้ "ที่คน (Sales Skill)" สูงถึง 46% หัวหน้าทีมควรสั่งดำเนินการใดทันที?',
    options: [
      'สั่งทีมลดราคาขายลงอีก 10% ทุกดีล',
      'ยิงโฆษณาเพิ่มงบเป็น 2 เท่าเพื่อหา Lead ใหม่เข้ามาเติม',
      'ดึงข้อโต้แย้งจริงจากสาย Cloud PBX / MoM ส่งเข้าซ้อมใน Role-Play Studio จนได้คะแนน ≥80 PASS',
    ],
    correctIndex: 2,
    customerReadyAnswer:
      'แนวทางปฏิบัติสำหรับหัวหน้าทีม: "ใช้ฟีเจอร์ซ้อมแก้มือจากสายจริงใน Role-Play Studio และโค้ช 1-on-1 รายบุคคลจนคะแนน 4 แกนแตะ 80+ ก่อนออกพบลูกค้ารายใหญ่"',
  },
];

export default function TeamCommandPage() {
  const router = useRouter();
  const { setRematchContext } = useSalesOS();

  const [activeTab, setActiveTab] = useState<'command' | 'quiz'>('command');
  const [mounted, setMounted] = useState(false);
  const [coachingRep, setCoachingRep] = useState<TeamRep | null>(null);
  const [selectedCall, setSelectedCall] = useState<CallFeedItem | null>(null);

  // Product Training Quiz state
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

  const teamSummary = useMemo(() => {
    const avgScore = Math.round(
      TEAM_REPS.reduce((sum, rep) => sum + rep.score, 0) / TEAM_REPS.length
    );
    const passCount = TEAM_REPS.filter((r) => r.status === 'PASS').length;
    const totalCalls = TEAM_REPS.reduce((sum, rep) => sum + rep.callsCount, 0);
    return { avgScore, passCount, totalCalls };
  }, []);

  const heatmapData = useMemo(() => {
    const shortLabels: Record<string, string> = {
      'obj-price': 'ราคาสูง / ขอส่วนลด',
      'obj-adoption': 'กลัวทีมไม่ยอมใช้',
      'obj-timing': 'รอของบไตรมาสหน้า',
      'obj-existing': 'ใช้ LINE / Excel เดิม',
      'obj-authority': 'รอถามบอร์ด / จัดซื้อ',
    };
    return OBJECTION_HEATMAP.map((item) => ({
      ...item,
      shortLabel: shortLabels[item.id] ?? item.category,
    }));
  }, []);

  const quizScore = useMemo(() => {
    const correct = QUIZ_QUESTIONS.filter(
      (q) => answers[q.id] === q.correctIndex
    ).length;
    const pct = Math.round((correct / QUIZ_QUESTIONS.length) * 100);
    return { correct, total: QUIZ_QUESTIONS.length, pct };
  }, [answers]);

  const sendRepToRolePlay = (rep: TeamRep) => {
    setRematchContext({
      company: `โจทย์ซ้อมของ ${rep.name} (${rep.role})`,
      contactName: rep.name,
      buyerLevel: rep.role === 'B2B' ? 'procurement' : rep.role === 'SDR' ? 'staff' : 'c_level',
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
    <div className="space-y-6">
      {/* Clean 2-Tab Switcher: Team Command & 1-on-1 Coaching vs Product Training Quiz */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <button
            type="button"
            onClick={() => setActiveTab('command')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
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
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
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
          title="การพัฒนาทีม (On-Top Add-On)"
          what="สลับระหว่างหน้าสั่งการทีมขาย 1-on-1 Coaching และห้องอบรมพร้อมแบบทดสอบความรู้สินค้า"
          when="ใช้ฝึกพนักงานใหม่ก่อนออกพบลูกค้าและตรวจมาตรฐานทีมขายรายสัปดาห์"
          result="ประเมินทั้งทักษะการคุย (Scorecard) และความแม่นยำด้านข้อมูลสินค้า (Certification Quiz)"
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
                {teamSummary.avgScore} / 100
              </p>
              <p className="mt-1 text-xs text-slate-500">เกณฑ์มาตรฐานทีม ≥80</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  ผ่านเกณฑ์พร้อมลงสนาม
                </span>
                <SlidersHorizontal className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {teamSummary.passCount} / {TEAM_REPS.length} คน
              </p>
              <p className="mt-1 text-xs text-slate-500">
                ต้องซ้อมเพิ่ม {TEAM_REPS.length - teamSummary.passCount} คน
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Cloud PBX Call Volume
                </span>
                <PhoneCall className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {teamSummary.totalCalls} สาย
              </p>
              <p className="mt-1 text-xs text-slate-500">
                บันทึกอัตโนมัติพร้อม MoM ล่าสุด {LIVE_CALL_FEED.length} สาย
              </p>
            </div>
          </section>

          {/* Main Grid: Team Leaderboard (7 cols) + Recharts Horizontal BarChart Heatmap (5 cols) */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Team Leaderboard */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Team Leaderboard
                  </h2>
                  <HelpTip
                    title="อันดับคะแนนทีมขาย"
                    what="จัดอันดับความพร้อมของพนักงานขายตามคะแนนสายจริงและ Win Rate"
                    when="ใช้คัดเลือกคนเข้าโค้ช 1-on-1 ประจำสัปดาห์"
                    result="กดปุ่ม โค้ช 1-on-1 เพื่อเปิดแถบวิเคราะห์จุดแข็งและสั่งซ้อม Role-Play"
                  />
                </div>
                <span className="text-xs text-slate-400">เกณฑ์ผ่าน ≥80</span>
              </div>

              <div className="divide-y divide-slate-100">
                {TEAM_REPS.map((rep) => {
                  const isPass = rep.status === 'PASS';
                  return (
                    <div
                      key={rep.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-slate-50/70"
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
                            {rep.callsCount} สาย · Win Rate {rep.winRate}% · เฉลี่ย{' '}
                            {formatCompactThb(rep.avgDealValue)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-sm font-semibold text-slate-900 tabular-nums">
                            {rep.score}/100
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

            {/* Win/Loss Objection Heatmap (Real Recharts Horizontal BarChart) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-5">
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
                <span className="text-xs text-slate-400 tabular-nums">รวม 100%</span>
              </div>

              <div className="h-[250px] w-full min-w-0">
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
                        width={136}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#475569', fontSize: 11.5 }}
                      />
                      <Tooltip
                        cursor={{ fill: '#F8FAFC' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const item = payload[0].payload as (typeof heatmapData)[number];
                          return (
                            <div className="max-w-[260px] rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
                              <p className="font-semibold text-slate-900">
                                {item.category}
                              </p>
                              <p className="mt-1 text-slate-600 tabular-nums">
                                สัดส่วน: {item.percentage}% · Win Rate เมื่อรับมือได้:{' '}
                                {item.winRateWhenHandled}%
                              </p>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-blue-700">
                                แนวตอบ: {item.sampleRebuttal}
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="percentage" radius={[0, 6, 6, 0]} barSize={20}>
                        {heatmapData.map((entry, idx) => (
                          <Cell
                            key={entry.id}
                            fill={idx === 0 ? '#2563EB' : idx === 1 ? '#3B82F6' : '#93C5FD'}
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

          {/* Live Cloud PBX Call Feed */}
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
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

            <div className="overflow-x-auto">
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
                  {LIVE_CALL_FEED.map((call) => {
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
                          <p className="text-xs text-slate-500">{call.repName}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className={`h-1.5 w-1.5 rounded-full ${tempInfo.dot}`} />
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
                              call.score >= 80 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {call.score}/100
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedCall(call)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              <FileText className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                              ดู MoM
                            </button>
                            <button
                              type="button"
                              onClick={() => sendCallToRolePlay(call)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                            >
                              <Headphones className="h-3.5 w-3.5" strokeWidth={1.75} />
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
          </section>
        </>
      ) : (
        /* TAB 2: Product Training Quiz (On-Top #2) */
        <div className="space-y-6">
          {/* 4-Pillar Product Summary */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PRODUCT_PILLARS.map((pillar) => (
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
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  แบบทดสอบรับรองความรู้สินค้า (Product Certification Quiz)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  ตอบครบ 3 ข้อเพื่อประเมินความพร้อมพร้อมดูคำตอบมาตรฐานสำหรับตอบลูกค้า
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
                    คะแนน {quizScore.correct}/{quizScore.total} ({quizScore.pct}%) ·{' '}
                    {quizScore.pct >= 80 ? 'PASS' : 'ทบทวนเพิ่ม'}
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
              {QUIZ_QUESTIONS.map((q, qIdx) => {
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
                  disabled={Object.keys(answers).length < QUIZ_QUESTIONS.length}
                  onClick={() => setSubmitted(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  ส่งคำตอบประเมินผล ({Object.keys(answers).length}/{QUIZ_QUESTIONS.length})
                </button>
              </div>
            ) : null}
          </section>
        </div>
      )}

      {/* 1-on-1 Coaching Slide-Over Drawer */}
      {coachingRep ? (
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
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
              <div>
                <p className="text-[11px] font-medium text-blue-600">
                  1-on-1 Coaching Brief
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

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6">
              <div className="grid grid-cols-3 gap-3 py-4">
                <div>
                  <p className="text-[11px] text-slate-400">คะแนนรวม</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {coachingRep.score}/100
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Win Rate</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {coachingRep.winRate}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">จำนวนสาย</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                    {coachingRep.callsCount}
                  </p>
                </div>
              </div>

              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">จุดแข็งเด่น</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {coachingRep.topStrength}
                </p>
              </div>

              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  หัวข้อโค้ชสัปดาห์นี้
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {coachingRep.coachingFocus}
                </p>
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

            <div className="border-t border-slate-200/80 px-6 py-4">
              <button
                type="button"
                onClick={() => sendRepToRolePlay(coachingRep)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs hover:opacity-95"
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
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4">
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6">
              <div className="py-4">
                <p className="text-xs text-slate-500">
                  ผู้ดูแล: <strong className="text-slate-800">{selectedCall.repName}</strong>{' '}
                  · ผู้ติดต่อ: <strong className="text-slate-800">{selectedCall.contactName}</strong>
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  คะแนนสาย:{' '}
                  <strong className="text-slate-900">{selectedCall.score}/100</strong>
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">สรุปการสนทนา</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {selectedCall.summary}
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">ข้อโต้แย้งหลัก</h3>
                <p className="mt-1.5 text-sm font-medium text-rose-700">
                  {selectedCall.keyObjection}
                </p>
              </div>
              <div className="py-4">
                <h3 className="text-xs font-semibold text-slate-900">Next Step / MoM Highlight</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {selectedCall.momHighlight}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-200/80 px-6 py-4">
              <button
                type="button"
                onClick={() => sendCallToRolePlay(selectedCall)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 text-xs font-semibold text-white shadow-xs hover:opacity-95"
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
