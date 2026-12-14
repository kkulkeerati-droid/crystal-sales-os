'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Award,
  BellRing,
  FileAudio,
  ShieldCheck,
  Trophy,
  Wallet,
} from 'lucide-react';
import { AgentBadge, StateBadge } from '@/components/AgentBadge';
import { HelpTip } from '@/components/HelpTip';
import {
  deriveTeamCoachingProfiles,
  summarizeTeamCoaching,
  type RepCoachingProfile,
  type TeamCoachingSummary,
} from '@/lib/agents/coaching';
import {
  formatCompactThb,
  formatNumber,
  localTodayIsoDate,
} from '@/lib/formatters';
import { TEAM_REPS } from '@/lib/mock-data';
import { useSalesOS } from '@/lib/store';
import type { Deal, MeetingRecord } from '@/lib/types';
import { buildFollowUpAlerts, countUrgentAlerts } from '@/lib/v3/followUp';
import { buildRepPerformance, sortReps } from '@/lib/v4/teamPerformance';

/** Kept for backwards compatibility with earlier imports. */
export function buildLeaderboard(deals: Deal[]) {
  return sortReps(buildRepPerformance(deals, []), 'closedRevenue');
}

type LeaderboardSort = 'score' | 'records';

export interface TeamPerformancePanelProps {
  coachingProfiles?: RepCoachingProfile[];
  teamSummary?: TeamCoachingSummary;
  deals?: Deal[];
  meetingRecords?: MeetingRecord[];
}

export function TeamPerformancePanel({
  coachingProfiles: profilesProp,
  teamSummary: summaryProp,
  deals: dealsProp,
  meetingRecords: recordsProp,
}: TeamPerformancePanelProps = {}) {
  const {
    deals: storeDeals,
    meetingRecords: storeRecords,
    coachingPlans,
    activePreset,
    onboarding,
    t,
  } = useSalesOS();

  const [sortBy, setSortBy] = useState<LeaderboardSort>('score');

  const deals = dealsProp ?? storeDeals;
  const meetingRecords = recordsProp ?? storeRecords;

  const coachingProfiles = useMemo(
    () =>
      profilesProp ??
      deriveTeamCoachingProfiles({
        meetingRecords,
        coachingPlans,
        deals,
        activePreset,
      }),
    [profilesProp, meetingRecords, coachingPlans, deals, activePreset]
  );

  const teamSummary = useMemo(
    () => summaryProp ?? summarizeTeamCoaching(coachingProfiles),
    [summaryProp, coachingProfiles]
  );

  const pipelineMetrics = useMemo(() => {
    const activeDeals = deals.filter((d) => d.stage !== 'lost');
    const activeValue = activeDeals.reduce(
      (sum, d) => sum + (Number.isFinite(d.value) ? d.value : 0),
      0
    );
    const hotDeals = activeDeals.filter((d) => d.temp === 'hot');
    const wonDeals = deals.filter((d) => d.stage === 'won');
    const wonValue = wonDeals.reduce(
      (sum, d) => sum + (Number.isFinite(d.value) ? d.value : 0),
      0
    );
    return {
      activeCount: activeDeals.length,
      activeValue,
      hotCount: hotDeals.length,
      wonCount: wonDeals.length,
      wonValue,
    };
  }, [deals]);

  const trackedRepCount = useMemo(
    () => coachingProfiles.filter((p) => p.a4RecordCount > 0).length,
    [coachingProfiles]
  );

  const sortedProfiles = useMemo(() => {
    return [...coachingProfiles].sort((a, b) => {
      if (sortBy === 'records') {
        return (
          b.a4RecordCount - a.a4RecordCount ||
          b.overallSkillAvg - a.overallSkillAvg
        );
      }
      return (
        b.overallSkillAvg - a.overallSkillAvg ||
        b.a4RecordCount - a.a4RecordCount
      );
    });
  }, [coachingProfiles, sortBy]);

  const alerts = useMemo(
    () => buildFollowUpAlerts(deals, localTodayIsoDate(0)),
    [deals]
  );
  const urgent = countUrgentAlerts(alerts);

  const configuredTeamSize = onboarding?.teamSize;
  const hasTeamSizeMismatch =
    typeof configuredTeamSize === 'number' &&
    configuredTeamSize !== TEAM_REPS.length;

  const totalReps = coachingProfiles.length;
  const avgScoreClamped = Math.min(100, Math.max(0, teamSummary.avgScore));

  return (
    <section
      aria-label={t('a1.cmdTitle')}
      className="space-y-4"
    >
      {/* Top 4 High-Signal Executive KPIs (Zero Day-1 ฿0 / 0% placeholders) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* KPI 1: Team Avg Skill Score */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-600">
                คะแนนทักษะเฉลี่ยทีม
              </span>
              <HelpTip
                title="คะแนนทักษะเฉลี่ยทีม (A4)"
                what="ค่าเฉลี่ยคะแนน 4 ทักษะหลัก (Discovery, Objection, Closing, Rapport) ของเซลส์ทุกคนจากบันทึกประชุมจริง"
                when="ใช้ติดตามมาตรฐานการคุยขายของทีมเทียบกับเกณฑ์พร้อมลงสนาม 80/100"
                result="อัปเดตทันทีเมื่อมีการวิเคราะห์บันทึกประชุมใหม่ใน A4 Data Hub"
              />
            </div>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-[#1D4ED8]">
              <Award className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-semibold tracking-tight text-slate-950">
                {formatNumber(teamSummary.avgScore)}
              </span>
              <span className="text-xs font-medium text-slate-400">/ 100</span>
            </div>
            <div
              className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
                style={{ width: `${avgScoreClamped}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
              คำนวณจาก 4 ทักษะ · เป้าหมายทีม 80+
            </p>
          </div>
        </div>

        {/* KPI 2: Active Pipeline Value in Hand */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-600">
                มูลค่า Pipeline ในมือ
              </span>
              <HelpTip
                title="มูลค่า Pipeline ในมือ (Active Deals)"
                what="มูลค่ารวมของดีลที่ยังดำเนินการอยู่ทั้งหมด (ไม่นับดีลที่ปิดแพ้) พร้อมจำนวนดีล Hot ที่ใกล้ปิด"
                when="ใช้ประเมินมูลค่าโอกาสขายจริงที่ทีมกำลังถืออยู่แทนยอดปิดเป็นศูนย์ในวันเริ่มต้น"
                result="อัปเดตสดตามดีลในระบบและแยกป้าย Sandbox ชัดเจนเมื่อยังไม่มีดีลปิดชนะ"
              />
            </div>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Wallet className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span className="text-2xl font-semibold tracking-tight text-slate-950">
                {pipelineMetrics.activeValue > 0
                  ? formatCompactThb(pipelineMetrics.activeValue)
                  : '--'}
              </span>
              {pipelineMetrics.wonCount === 0 ? (
                <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                  ข้อมูลตัวอย่าง Sandbox
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums">
                  ปิดชนะ {formatCompactThb(pipelineMetrics.wonValue)}
                </span>
              )}
            </div>
            <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
              {formatNumber(pipelineMetrics.activeCount)} ดีลกำลังดูแล ·{' '}
              {formatNumber(pipelineMetrics.hotCount)} ดีล Hot
            </p>
          </div>
        </div>

        {/* KPI 3: Real A4 Meeting Recordings */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-600">
                บันทึกประชุม A4 จริง
              </span>
              <HelpTip
                title="จำนวนบันทึกประชุมใน A4 Data Hub"
                what="จำนวนไฟล์เสียงหรือบันทึกการคุยลูกค้าที่ถูกวิเคราะห์สรุป MoM ข้อโต้แย้ง และคะแนนทักษะแล้ว"
                when="ใช้เช็กความสม่ำเสมอในการเก็บข้อมูลภาคสนามของเซลส์แต่ละคน"
                result="ยิ่งบันทึกครบ 4 มิติ แผนโค้ช A8 และข้อมูลลูกค้า A7 ยิ่งแม่นยำ"
              />
            </div>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <FileAudio className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-semibold tracking-tight text-slate-950">
                {formatNumber(meetingRecords.length)}
              </span>
              <span className="text-xs font-medium text-slate-400">
                บันทึกคอล
              </span>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
              ครอบคลุม {formatNumber(trackedRepCount)}/{formatNumber(totalReps)} เซลส์ในทีม
            </p>
          </div>
        </div>

        {/* KPI 4: Ready for Field (Reps >= 80) */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-600">
                พร้อมลงสนาม
              </span>
              <HelpTip
                title="สัดส่วนเซลส์ที่พร้อมลงสนาม (คะแนน >= 80)"
                what="จำนวนเซลส์ที่ได้คะแนนเฉลี่ยจาก A4 ตั้งแต่ 80/100 ขึ้นไป เทียบกับจำนวนทีมทั้งหมด"
                when="ใช้ตัดสินใจว่าใครสามารถปล่อยลุยปิดดีลใหญ่ได้ และใครควรส่งซ้อม Role-Play ก่อน"
                result="คลิกดูรายชื่อและส่งซ้อม 1:1 ได้จากตาราง Leaderboard ด้านล่าง"
              />
            </div>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-semibold tracking-tight text-slate-950">
                {formatNumber(teamSummary.passCount)}/{formatNumber(totalReps)}
              </span>
              <span className="text-xs font-medium text-slate-400">คน</span>
            </div>
            <p className="mt-2 text-[11px] font-medium text-slate-600 tabular-nums">
              {teamSummary.needsDrillCount > 0
                ? `ต้องซ้อมเพิ่ม ${formatNumber(teamSummary.needsDrillCount)} คน`
                : 'ผ่านเกณฑ์ >= 80 ทุกคนแล้ว'}
            </p>
          </div>
        </div>
      </div>

      {/* Single Canonical Team Performance & Coaching Leaderboard */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#09090B] text-white">
                <Trophy className="h-3.5 w-3.5" strokeWidth={1.85} />
              </span>
              <h2 className="text-sm font-semibold tracking-tight text-slate-950">
                {t('a1.teamSummary')}
              </h2>
              <AgentBadge agent="A8" variant="inline" />
              <HelpTip
                title="ตารางผลงานทีมขายและคะแนนโค้ช (A4 -> A8)"
                what="รวมอันดับคะแนนทักษะเฉลี่ยจากบันทึกประชุม A4 จำนวนคอล ทักษะที่ต้องเสริม และสถานะความพร้อมของเซลส์ทุกคนในตารางเดียว"
                when="ใช้ดูว่าใครพร้อมลงสนาม (PASS) และใครต้องซ้อมเพิ่ม (NEEDS DRILL) พร้อมกดเข้าหน้าโค้ช 1:1 ทันที"
                result="คลิกปุ่ม โค้ช 1:1 ท้ายแถวเพื่อเปิดแผนพัฒนา 30-60-90 วันของคนนั้นในหน้า Team"
              />
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              เฉลี่ยทีม {formatNumber(teamSummary.avgScore)}/100 · พร้อมลงสนาม{' '}
              {formatNumber(teamSummary.passCount)} คน · ต้องซ้อมเพิ่ม{' '}
              {formatNumber(teamSummary.needsDrillCount)} คน
              {hasTeamSizeMismatch ? (
                <span className="ml-1.5 text-slate-400">
                  (ทีมที่ตั้งค่าไว้ {formatNumber(configuredTeamSize)} คน · ตัวอย่างในตาราง{' '}
                  {formatNumber(TEAM_REPS.length)} คน)
                </span>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="เรียงลำดับตารางทีมขาย"
              className="inline-flex rounded-xl border border-[#E2E8F0] bg-slate-50 p-0.5"
            >
              <button
                type="button"
                aria-pressed={sortBy === 'score'}
                onClick={() => setSortBy('score')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  sortBy === 'score'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                เรียงตามคะแนน
              </button>
              <button
                type="button"
                aria-pressed={sortBy === 'records'}
                onClick={() => setSortBy('records')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  sortBy === 'records'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                เรียงตามคอล A4
              </button>
            </div>

            <Link
              href="/crm"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-slate-700 tabular-nums transition-colors hover:border-blue-300 hover:bg-slate-50"
            >
              <BellRing
                className={`h-3.5 w-3.5 ${
                  urgent > 0 ? 'text-[#1D4ED8]' : 'text-slate-400'
                }`}
                strokeWidth={1.75}
              />
              {t('a1.urgent')}: {formatNumber(urgent)}
            </Link>

            <Link
              href="/team?tab=coaching"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#09090B] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
            >
              เปิดแผนโค้ช A8
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
            </Link>
          </div>
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="divide-y divide-slate-100 sm:hidden">
          {sortedProfiles.map((profile, idx) => {
            const weak = profile.weakestSkills[0];
            const scoreClamped = Math.min(100, Math.max(0, profile.overallSkillAvg));
            const barColor =
              profile.overallSkillAvg >= 80
                ? 'bg-[#1D4ED8]'
                : profile.overallSkillAvg >= 70
                  ? 'bg-sky-500'
                  : 'bg-amber-500';
            return (
              <div key={profile.rep.id} className="space-y-2.5 px-5 py-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <p className="truncate text-sm font-semibold text-slate-950">
                        {profile.rep.name}
                      </p>
                      <span className="rounded-md border border-[#E2E8F0] bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {profile.rep.role}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      บันทึก A4: {formatNumber(profile.a4RecordCount)} คอล · เสริม:{' '}
                      {weak.shortLabel} ({formatNumber(weak.score)}/100)
                    </p>
                  </div>
                  <StateBadge
                    state={profile.rep.status === 'PASS' ? 'applied' : 'pending'}
                    label={profile.rep.status === 'PASS' ? 'PASS' : 'NEEDS DRILL'}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-1 items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${scoreClamped}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-900 tabular-nums">
                      {formatNumber(profile.overallSkillAvg)}/100
                    </span>
                  </div>
                  <Link
                    href={`/team?tab=coaching&rep=${encodeURIComponent(profile.rep.id)}`}
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                  >
                    โค้ช 1:1
                    <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table (sm+) */}
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full text-left">
            <caption className="sr-only">{t('kpi.teamLeaderboard')}</caption>
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-slate-50/70 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <th className="px-6 py-3">พนักงานขาย</th>
                <th className="px-4 py-3 text-right">บันทึก A4</th>
                <th className="px-4 py-3">คะแนนเฉลี่ย</th>
                <th className="px-4 py-3">ทักษะที่ควรเสริม</th>
                <th className="px-4 py-3 text-right">สถานะ</th>
                <th className="px-6 py-3 text-right">โค้ชทีม</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sortedProfiles.map((profile, idx) => {
                const weak = profile.weakestSkills[0];
                const scoreClamped = Math.min(
                  100,
                  Math.max(0, profile.overallSkillAvg)
                );
                const barColor =
                  profile.overallSkillAvg >= 80
                    ? 'bg-[#1D4ED8]'
                    : profile.overallSkillAvg >= 70
                      ? 'bg-sky-500'
                      : 'bg-amber-500';

                return (
                  <tr
                    key={profile.rep.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-slate-50 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <p className="font-semibold text-slate-950">
                            {profile.rep.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {profile.rep.role}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      {formatNumber(profile.a4RecordCount)} คอล
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="w-12 shrink-0 text-sm font-semibold text-slate-950 tabular-nums">
                          {formatNumber(profile.overallSkillAvg)}
                          <span className="text-[11px] font-normal text-slate-400">
                            /100
                          </span>
                        </span>
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${scoreClamped}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                      <span className="font-medium text-slate-800">
                        {weak.shortLabel}
                      </span>{' '}
                      <span className="text-slate-400">
                        ({formatNumber(weak.score)}/100)
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <StateBadge
                        state={profile.rep.status === 'PASS' ? 'applied' : 'pending'}
                        label={
                          profile.rep.status === 'PASS' ? 'PASS' : 'NEEDS DRILL'
                        }
                      />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        href={`/team?tab=coaching&rep=${encodeURIComponent(
                          profile.rep.id
                        )}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:border-blue-300 hover:bg-blue-50"
                      >
                        โค้ช 1:1
                        <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
