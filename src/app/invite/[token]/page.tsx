'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  LogIn,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { setGuestSandboxEnabled } from '@/lib/cloud/supabaseSync';
import {
  getSupabaseBrowserClient,
  isSupabaseClientConfigured,
} from '@/lib/supabase/client';

type AuthState =
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'authenticated'; email: string; fullName: string };

interface AcceptSuccess {
  tenantName: string;
  role: 'manager' | 'rep';
  summary: string;
}

export default function InviteAcceptPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = typeof params?.token === 'string' ? params.token : '';

  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<AcceptSuccess | null>(null);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      if (!isSupabaseClientConfigured()) {
        if (active) setAuth({ status: 'guest' });
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        if (active) setAuth({ status: 'guest' });
        return;
      }
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!active) return;
        if (user) {
          setAuth({
            status: 'authenticated',
            email: user.email ?? '',
            fullName:
              typeof user.user_metadata?.full_name === 'string'
                ? user.user_metadata.full_name
                : '',
          });
        } else {
          setAuth({ status: 'guest' });
        }
      } catch {
        if (active) setAuth({ status: 'guest' });
      }
    }

    checkSession();
    return () => {
      active = false;
    };
  }, []);

  const handleAcceptInvite = async () => {
    if (!token || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/team/invites/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        tenantName?: string;
        role?: 'manager' | 'rep';
        summary?: string;
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setErrorMsg(
          data?.message ||
            data?.error ||
            'ไม่สามารถตอบรับคำเชิญได้ กรุณาตรวจสอบลิงก์หรือติดต่อหัวหน้าทีม'
        );
        return;
      }

      setGuestSandboxEnabled(false);
      setAccepted({
        tenantName: data.tenantName || 'Workspace',
        role: data.role === 'manager' ? 'manager' : 'rep',
        summary:
          data.summary ||
          `เข้าร่วมทีม ${data.tenantName || 'Workspace'} เรียบร้อยแล้ว`,
      });
      router.refresh();
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const loginHref = `/login?next=/invite/${token}`;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-2xl items-center justify-center px-4 py-10">
      <div className="w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_12px_36px_rgba(9,9,11,0.08)]">
        {/* Obsidian Header Strip */}
        <div className="bg-[#09090B] px-6 py-6 text-white sm:px-8">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white shadow-sm">
                <Users className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-blue-300 uppercase">
                  Sale AITeamMate · Team Invitation
                </p>
                <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-white">
                  คำเชิญเข้าร่วมทีมขาย Cloud Workspace
                </h1>
              </div>
            </div>

            <HelpTip
              title="การตอบรับคำเชิญเข้าทีม"
              what="เชื่อมบัญชีของคุณเข้ากับ Workspace ของบริษัท เพื่อให้ใช้งานดีล CRM, บันทึกประชุม A4 และแผนโค้ชร่วมกับทีมเดียวกัน"
              when="ใช้เมื่อได้รับลิงก์เชิญจากเจ้าของบริษัท (Owner) หรือผู้จัดการทีม (Manager)"
              result="เมื่อกดยืนยัน ระบบจะกำหนดสิทธิ์ตามคำเชิญและพากลับไปใช้งาน Workspace ของทีมทันที"
            />
          </div>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-8">
          {accepted ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                  strokeWidth={1.75}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-900">
                    เข้าร่วมทีมเรียบร้อยแล้ว
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                    {accepted.summary}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2">
                <div className="flex items-center gap-2.5">
                  <Building2
                    className="h-4 w-4 shrink-0 text-[#1D4ED8]"
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">Workspace</p>
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {accepted.tenantName}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck
                    className="h-4 w-4 shrink-0 text-[#1D4ED8]"
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">ตำแหน่งที่ได้รับ</p>
                    <p className="text-sm font-semibold text-slate-900">
                      {accepted.role === 'manager'
                        ? 'Manager (ผู้จัดการทีม)'
                        : 'Sales Rep (พนักงานขาย)'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/team"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
                >
                  ไปที่หน้าทีมขาย
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
                <Link
                  href="/"
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  เข้าหน้า Command Center
                </Link>
              </div>
            </div>
          ) : auth.status === 'loading' ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Loader2
                className="h-6 w-6 animate-spin text-[#1D4ED8]"
                strokeWidth={1.75}
              />
              <p className="mt-3 text-xs font-medium text-slate-500">
                กำลังตรวจสอบสถานะบัญชีของคุณ...
              </p>
            </div>
          ) : auth.status === 'authenticated' ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#1D4ED8]">
                  <UserCheck className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500">
                    เข้าสู่ระบบอยู่ด้วยบัญชี
                  </p>
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {auth.fullName ? `${auth.fullName} · ${auth.email}` : auth.email}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-600">
                เมื่อกดยืนยัน บัญชีนี้จะถูกเพิ่มเข้าสู่ Workspace ของทีมตามคำเชิญโดยอัตโนมัติ และสามารถซิงก์ข้อมูลดีล บันทึกประชุม A4 และเครื่องมือ AI 11 Agents ร่วมกับทีมได้ทันที
              </p>

              {errorMsg ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    strokeWidth={1.75}
                  />
                  <span>{errorMsg}</span>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleAcceptInvite}
                  disabled={submitting || !token}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      กำลังเข้าร่วมทีม...
                    </>
                  ) : (
                    <>
                      เข้าร่วมทีม Workspace
                      <ArrowRight className="h-4 w-4" strokeWidth={2} />
                    </>
                  )}
                </button>

                <Link
                  href="/team"
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  กลับหน้าหลัก
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-sm font-semibold text-slate-900">
                  คุณได้รับคำเชิญเข้าร่วมทีมบน Sale AITeamMate
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  กรุณาเข้าสู่ระบบหรือสมัครสมาชิกด้วยอีเมลทำงานของคุณก่อน จากนั้นระบบจะพากลับมาที่หน้านี้เพื่อกดเข้าร่วม Workspace ของทีมได้ทันที
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={loginHref}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 sm:w-auto"
                >
                  <LogIn className="h-4 w-4" strokeWidth={2} />
                  เข้าสู่ระบบ / สมัครสมาชิกเพื่อเข้าร่วม
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
