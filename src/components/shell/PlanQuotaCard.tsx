'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Crown,
  Landmark,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { formatNumber, formatThb } from '@/lib/formatters';
import {
  PLAN_LIMITS,
  PLAN_TIER_ORDER,
  type PlanLimitSpec,
  type PlanTier,
} from '@/lib/server/planLimits';
import { useSalesOS } from '@/lib/store';

interface PlanQuotaResponse {
  ok: true;
  tenantId: string;
  tenantName: string;
  planTier: PlanTier;
  limits: PlanLimitSpec;
  activeSeats: number;
  todayAiCalls: number;
  todayAudioCalls?: number;
  seatQuotaExceeded?: boolean;
  aiQuotaExceeded?: boolean;
  summary?: string;
}

function barColorClass(pct: number): string {
  if (pct >= 90) return 'bg-rose-500';
  if (pct >= 70) return 'bg-amber-500';
  return 'bg-blue-600';
}

export function PlanQuotaCard() {
  const { cloudSession } = useSalesOS();
  const [data, setData] = useState<PlanQuotaResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showUpgradeGuide, setShowUpgradeGuide] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const loadPlanQuota = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/plan', {
        method: 'GET',
        cache: 'no-store',
        signal,
      });
      const json = (await res.json().catch(() => null)) as
        | PlanQuotaResponse
        | { ok: false; message?: string; error?: string }
        | null;

      if (!res.ok || !json || !json.ok) {
        if (res.status === 401) {
          setData(null);
          setErrorMsg(null);
          return;
        }
        setErrorMsg(
          (json && 'message' in json && json.message) ||
            'ไม่สามารถโหลดข้อมูลแพ็กเกจและโควตาได้ในขณะนี้'
        );
        return;
      }

      setData(json);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อตรวจสอบโควตาได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!cloudSession) {
      setData(null);
      setErrorMsg(null);
      return;
    }
    const controller = new AbortController();
    void loadPlanQuota(controller.signal);
    return () => controller.abort();
  }, [cloudSession, loadPlanQuota]);

  const activeTier: PlanTier = data?.planTier ?? 'solo';
  const activeLimits = data?.limits ?? PLAN_LIMITS[activeTier];
  const activeSeats = data?.activeSeats ?? 0;
  const todayAiCalls = data?.todayAiCalls ?? 0;

  const seatPct = Math.min(
    100,
    Math.round((activeSeats / Math.max(1, activeLimits.maxSeats)) * 100)
  );
  const aiPct = Math.min(
    100,
    Math.round((todayAiCalls / Math.max(1, activeLimits.dailyAiLimit)) * 100)
  );

  const workspaceId = data?.tenantId || cloudSession?.tenantId || '';

  const handleCopyWorkspaceId = async () => {
    if (!workspaceId) return;
    try {
      await navigator.clipboard.writeText(workspaceId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200/90 bg-white p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Crown
            className="h-4 w-4 shrink-0 text-amber-600"
            strokeWidth={1.75}
          />
          <h3 className="truncate text-xs font-semibold text-slate-900">
            แพ็กเกจและโควตาการใช้งาน
          </h3>
          <HelpTip
            title="แพ็กเกจและโควตาการใช้งาน (Plan & Quota)"
            what="แสดงระดับแพ็กเกจปัจจุบัน จำนวนที่นั่งทีมขาย และจำนวนครั้งการใช้งาน AI ประจำวันของ Workspace คุณ"
            when="ตรวจสอบก่อนเพิ่มสมาชิกในทีม หรือเมื่อใกล้เต็มโควตา AI ประจำวัน"
            result="หากต้องการอัปเกรด สามารถโอนชำระผ่าน PromptPay หรือขอใบเสนอราคาและส่งรหัส Workspace ให้ทีมดูแลเปิดสิทธิ์ได้ทันที"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
            {activeLimits.label}
          </span>
          {cloudSession ? (
            <button
              type="button"
              onClick={() => void loadPlanQuota()}
              disabled={loading}
              aria-label="รีเฟรชข้อมูลโควตา"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
            </button>
          ) : null}
        </div>
      </div>

      {/* Live Quota Meters or Guest Notice */}
      {cloudSession ? (
        <div className="mt-3 space-y-3">
          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600"
                strokeWidth={1.75}
              />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* Seats meter */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <Users
                    className="h-3.5 w-3.5 text-slate-500"
                    strokeWidth={1.75}
                  />
                  ที่นั่งทีมขาย (Seats)
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatNumber(activeSeats)} / {formatNumber(activeLimits.maxSeats)}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColorClass(seatPct)}`}
                  style={{ width: `${Math.max(4, seatPct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                {data?.seatQuotaExceeded
                  ? 'เกินจำนวนที่นั่งของแพ็กเกจ กรุณาอัปเกรด'
                  : `คงเหลือ ${formatNumber(Math.max(0, activeLimits.maxSeats - activeSeats))} ที่นั่ง`}
              </p>
            </div>

            {/* Daily AI meter */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <Sparkles
                    className="h-3.5 w-3.5 text-slate-500"
                    strokeWidth={1.75}
                  />
                  โควตา AI วันนี้
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatNumber(todayAiCalls)} / {formatNumber(activeLimits.dailyAiLimit)}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColorClass(aiPct)}`}
                  style={{ width: `${Math.max(4, aiPct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                ถอดเสียง A4 สูงสุด {formatNumber(activeLimits.dailyAudioLimit)} ครั้ง/วัน · รีเซ็ต 00:00 น.
              </p>
            </div>
          </div>

          {data?.seatQuotaExceeded || data?.aiQuotaExceeded ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900"
            >
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                strokeWidth={1.75}
              />
              <span>
                พื้นที่ทำงานของคุณใช้งานถึงขีดจำกัดของแพ็กเกจ {activeLimits.label} แล้ว กรุณาอัปเกรดแพ็กเกจเพื่อเพิ่มโควตาและจำนวนสมาชิก
              </span>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          เข้าสู่ระบบ Cloud Workspace เพื่อตรวจสอบจำนวนที่นั่งทีมขายและโควตา AI ประจำวันแบบเรียลไทม์
        </p>
      )}

      {/* Upgrade & PromptPay Toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="text-[11px] text-slate-500 tabular-nums">
          แพ็กเกจเริ่มต้น {formatThb(PLAN_LIMITS.solo.priceThb)}/เดือน · รองรับใบกำกับภาษี
        </span>
        <button
          type="button"
          onClick={() => setShowUpgradeGuide((prev) => !prev)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
        >
          <Landmark className="h-3.5 w-3.5" strokeWidth={1.75} />
          {showUpgradeGuide ? 'ซ่อนตารางแพ็กเกจ' : 'อัปเกรด / โอน PromptPay'}
        </button>
      </div>

      {/* 4-Tier Plan Comparison & Manual PromptPay Upgrade Guide */}
      {showUpgradeGuide ? (
        <div className="mt-3 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PLAN_TIER_ORDER.map((tierKey) => {
              const spec = PLAN_LIMITS[tierKey];
              const isCurrent = Boolean(cloudSession) && activeTier === tierKey;
              return (
                <div
                  key={tierKey}
                  className={`rounded-xl border p-2.5 ${
                    isCurrent
                      ? 'border-blue-500 bg-blue-50/60'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900">
                      {spec.label}
                    </span>
                    {isCurrent ? (
                      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        ใช้งานอยู่
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {formatThb(spec.priceThb)}
                    <span className="text-[11px] font-normal text-slate-500">
                      {' '}
                      / เดือน
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                    สูงสุด {formatNumber(spec.maxSeats)} ที่นั่ง · AI{' '}
                    {formatNumber(spec.dailyAiLimit)} ครั้ง/วัน · ถอดเสียง{' '}
                    {formatNumber(spec.dailyAudioLimit)}/วัน
                  </p>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-white p-3 text-xs leading-relaxed text-slate-700">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
              <Building2
                className="h-3.5 w-3.5 text-blue-600"
                strokeWidth={1.75}
              />
              ขั้นตอนอัปเกรดผ่าน PromptPay / โอนบัญชีบริษัท / ใบแจ้งหนี้
            </div>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] text-slate-600">
              <li>
                เลือกแพ็กเกจที่ต้องการ (Solo, Pro Team, Executive Coaching หรือ Corporate On-Site)
              </li>
              <li>
                โอนชำระผ่าน PromptPay หรือขอใบเสนอราคา/ใบกำกับภาษี (VAT 7%) กับทีมดูแลลูกค้า
              </li>
              <li>
                แจ้งสลิปพร้อมรหัส Workspace ID ด้านล่าง ทีมผู้ดูแลจะปรับสิทธิ์และเพิ่มโควตาให้ทันที
              </li>
            </ol>

            {workspaceId ? (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <span className="truncate font-mono text-[11px] text-slate-700">
                  Workspace ID: {workspaceId}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyWorkspaceId()}
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100"
                >
                  {copiedId ? (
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
                      คัดลอก ID
                    </>
                  )}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
