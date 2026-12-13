'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  Check,
  Copy,
  Cpu,
  Crown,
  Landmark,
  Layers,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { formatNumber } from '@/lib/formatters';
import {
  PLAN_LIMITS,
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

interface SubscriptionTierDisplay {
  id: 'beginner' | 'pro_team' | 'crm_addon' | 'corporate_custom';
  mappedPlanTier?: PlanTier;
  name: string;
  priceText: string;
  priceUnit?: string;
  badge?: string;
  scope: string;
  highlights: string;
}

const SUBSCRIPTION_TIERS: readonly SubscriptionTierDisplay[] = [
  {
    id: 'beginner',
    mappedPlanTier: 'solo',
    name: 'Beginner',
    priceText: '฿6,000',
    priceUnit: '/ด.',
    scope: 'A1–A7 ครบชุดปิดการขายหลัก',
    highlights:
      'แดชบอร์ด, วิจัยก่อนพบลูกค้า, จับคู่สินค้า/เคส, บันทึกประชุม A4, Auto-CRM, Win/Loss และ One-Page Brief',
  },
  {
    id: 'pro_team',
    mappedPlanTier: 'pro_team',
    name: 'Pro Team',
    priceText: '฿9,900',
    priceUnit: '/ด.',
    badge: 'แนะนำสำหรับทีมขาย',
    scope: 'A1–A10 + Shadow Coach + Role-Play',
    highlights:
      'ครบทุกเอเจนต์ A1–A10 พร้อม A8 Shadow Learning สอนสไตล์หัวหน้าทีม และห้องซ้อมขายจำลอง A10 Role-Play',
  },
  {
    id: 'crm_addon',
    name: 'CRM Add-on',
    priceText: 'ส่วนเสริมรายเดือน',
    scope: 'เชื่อมต่อและซิงก์ CRM องค์กร',
    highlights:
      'เพิ่มตัวเชื่อมต่อ HubSpot, Salesforce, Zoho, Pipedrive หรือ Webhook API เข้ากับ Pipeline ทีมขาย',
  },
  {
    id: 'corporate_custom',
    mappedPlanTier: 'corporate',
    name: 'Corporate Custom',
    priceText: 'ใบเสนอราคาองค์กร',
    scope: 'ติดตั้งแยก / เก็บข้อมูลฝั่งลูกค้า',
    highlights:
      'Dedicated Cloud หรือ On-Premise เก็บข้อมูลภายในองค์กร ปรับสิทธิ์และ SLA เฉพาะบริษัท',
  },
];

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
            แพ็กเกจ Subscription และโควตาการใช้งาน
          </h3>
          <HelpTip
            title="แพ็กเกจ Subscription และทดลองใช้ฟรี 30 วัน"
            what="แสดงสิทธิ์ทดลองใช้ฟรี 30 วัน ระดับแพ็กเกจปัจจุบัน (Beginner / Pro Team / CRM Add-on / Corporate Custom) จำนวนที่นั่งทีมขาย และโควตา AI ประจำวัน"
            when="ตรวจสอบก่อนเพิ่มสมาชิกในทีม เปรียบเทียบแพ็กเกจ หรือวางแผนงบประมาณ AI Token ของบริษัท"
            result="กดดูตารางแพ็กเกจเพื่อเปรียบเทียบฟีเจอร์และขั้นตอนอัปเกรดผ่าน PromptPay หรือใบเสนอราคาได้ทันที"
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

      {/* 30-Day Free Trial Highlight */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/90 bg-emerald-50/70 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <CalendarCheck
            className="h-4 w-4 shrink-0 text-emerald-700"
            strokeWidth={1.75}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-900">
              ทดลองใช้ฟรี 30 วัน (Free Trial)
            </p>
            <p className="text-[11px] text-emerald-800/90">
              เริ่มใช้งานแบบ Self-Serve ได้ทันทีโดยไม่ต้องผูกสัญญา และอัปเกรดเมื่อทีมพร้อม
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 tabular-nums">
          ฟรี 30 วัน
        </span>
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
        <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
          เข้าสู่ระบบ Cloud Workspace เพื่อตรวจสอบจำนวนที่นั่งทีมขายและโควตา AI ประจำวันแบบเรียลไทม์
        </p>
      )}

      {/* Pay-per-use AI Token Info Callout */}
      <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/50 px-3 py-2.5">
        <div className="flex min-w-0 items-start gap-2">
          <Cpu
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]"
            strokeWidth={1.75}
          />
          <p className="text-[11px] leading-relaxed text-slate-700">
            <strong className="font-semibold text-slate-900">
              ค่า AI Token (Pay-per-use):
            </strong>{' '}
            ใช้ Google Gemini API ตามการใช้งานจริงของบริษัท (ประหยัดและควบคุมโควตาได้)
          </p>
        </div>
        <HelpTip
          title="ค่า AI Token แบบจ่ายตามจริง (Pay-per-use)"
          what="แยกค่าแพ็กเกจซอฟต์แวร์รายเดือนออกจากค่า Google Gemini API Token เพื่อให้บริษัทจ่ายเฉพาะปริมาณที่ทีมขายใช้งานจริง"
          when="ใช้เมื่อต้องการตั้งงบประมาณ AI รายเดือน หรือเชื่อมต่อ Gemini API Key ของบริษัทเองเพื่อคุมต้นทุน"
          result="ไม่มีการบวกค่า AI เหมารวมเกินจำเป็น และสามารถกำหนดเพดานโควตาการใช้งานรายวันได้จากหน้าตั้งค่า"
        />
      </div>

      {/* Upgrade & PromptPay Toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="text-[11px] text-slate-500 tabular-nums">
          Beginner ฿6,000/ด. · Pro Team ฿9,900/ด. · รองรับใบกำกับภาษี
        </span>
        <button
          type="button"
          onClick={() => setShowUpgradeGuide((prev) => !prev)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
        >
          <Landmark className="h-3.5 w-3.5" strokeWidth={1.75} />
          {showUpgradeGuide ? 'ซ่อนตารางแพ็กเกจ' : 'ดูแพ็กเกจ / อัปเกรด'}
        </button>
      </div>

      {/* 4-Tier Subscription Comparison & Upgrade Guide */}
      {showUpgradeGuide ? (
        <div className="mt-3 space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Layers className="h-3.5 w-3.5 text-[#1D4ED8]" strokeWidth={1.75} />
              ตารางแพ็กเกจ Self-Serve Subscription (ทดลองใช้ฟรี 30 วัน)
            </span>
            <span className="text-[11px] text-slate-500">
              ไม่รวมค่า AI Token ตามใช้จริง
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SUBSCRIPTION_TIERS.map((tier) => {
              const isCurrent =
                Boolean(cloudSession) &&
                Boolean(tier.mappedPlanTier) &&
                activeTier === tier.mappedPlanTier;

              return (
                <div
                  key={tier.id}
                  className={`rounded-xl border p-3 ${
                    isCurrent
                      ? 'border-blue-500 bg-blue-50/60'
                      : tier.id === 'pro_team'
                      ? 'border-blue-200/90 bg-white'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900">
                      {tier.name}
                    </span>
                    {isCurrent ? (
                      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        ใช้งานอยู่
                      </span>
                    ) : tier.badge ? (
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                        {tier.badge}
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {tier.priceText}
                    {tier.priceUnit ? (
                      <span className="text-[11px] font-normal text-slate-500">
                        {tier.priceUnit}
                      </span>
                    ) : null}
                  </p>

                  <p className="mt-1 text-[11px] font-semibold text-[#1D4ED8]">
                    {tier.scope}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    {tier.highlights}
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
              ขั้นตอนอัปเกรดหลังทดลองใช้ฟรี 30 วัน (PromptPay / โอนบัญชีบริษัท / ใบแจ้งหนี้)
            </div>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] text-slate-600">
              <li>
                เลือกแพ็กเกจที่ต้องการ (Beginner ฿6,000/ด., Pro Team ฿9,900/ด., CRM Add-on หรือ Corporate Custom)
              </li>
              <li>
                โอนชำระผ่าน PromptPay หรือขอใบเสนอราคา/ใบกำกับภาษี (VAT 7%) กับทีมดูแลลูกค้า
              </li>
              <li>
                แจ้งสลิปพร้อมรหัส Workspace ID ด้านล่าง ทีมผู้ดูแลจะปรับสิทธิ์และเปิดใช้งานแพ็กเกจให้ทันที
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
