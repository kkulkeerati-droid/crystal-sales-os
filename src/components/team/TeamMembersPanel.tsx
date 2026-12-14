'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Link2,
  Loader2,
  LogIn,
  Mail,
  RefreshCw,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { useSalesOS } from '@/lib/store';

interface TeamMember {
  id: string;
  email: string;
  fullName: string;
  role: 'owner' | 'manager' | 'rep';
  createdAt: string;
}

interface PendingInvite {
  id: string;
  email: string;
  role: 'manager' | 'rep';
  expiresAt: string;
  createdAt: string;
  inviteUrl: string;
}

interface TeamMembersResponse {
  ok: boolean;
  code?: string;
  message?: string;
  error?: string;
  members?: TeamMember[];
  invites?: PendingInvite[];
  planTier?: string;
  maxSeats?: number;
  tenantName?: string;
  currentUserId?: string;
  currentUserRole?: 'owner' | 'manager' | 'rep';
}

const PLAN_LABELS: Record<string, string> = {
  solo: 'Solo',
  pro_team: 'Pro Team',
  executive: 'Executive',
  corporate: 'Corporate',
};

const ROLE_STYLES: Record<'owner' | 'manager' | 'rep', string> = {
  owner: 'border-[#09090B] bg-[#09090B] text-white',
  manager: 'border-blue-200 bg-blue-50 text-[#1D4ED8]',
  rep: 'border-slate-200 bg-slate-100 text-slate-700',
};

const ROLE_LABELS: Record<'owner' | 'manager' | 'rep', string> = {
  owner: 'Owner',
  manager: 'Manager',
  rep: 'Sales Rep',
};

function getInitials(name: string, email: string): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatThaiShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '-';
  try {
    return new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    }).format(new Date(ms));
  } catch {
    return iso.slice(0, 10);
  }
}

export function TeamMembersPanel() {
  const { cloudSession } = useSalesOS();
  const [loading, setLoading] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tenantName, setTenantName] = useState('Workspace');
  const [planTier, setPlanTier] = useState('solo');
  const [maxSeats, setMaxSeats] = useState(1);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<
    'owner' | 'manager' | 'rep'
  >('rep');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'rep' | 'manager'>('rep');
  const [inviting, setInviting] = useState(false);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Action feedback
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/team/members', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as TeamMembersResponse | null;

      if (res.status === 401 || data?.code === 'UNAUTHORIZED') {
        setGuestMode(true);
        return;
      }

      if (!res.ok || !data?.ok) {
        if (res.status === 503 || data?.code === 'SUPABASE_UNAVAILABLE') {
          setGuestMode(true);
          return;
        }
        setGuestMode(false);
        setLoadError(
          data?.message || data?.error || 'ไม่สามารถโหลดรายชื่อสมาชิกทีมได้'
        );
        return;
      }

      setGuestMode(false);
      setMembers(data.members ?? []);
      setInvites(data.invites ?? []);
      setPlanTier(data.planTier ?? 'solo');
      setMaxSeats(data.maxSeats ?? 1);
      setTenantName(data.tenantName ?? 'Workspace');
      setCurrentUserId(data.currentUserId ?? null);
      setCurrentUserRole(data.currentUserRole ?? 'rep');
    } catch {
      setLoadError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อโหลดรายชื่อทีมได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!cloudSession) {
      setGuestMode(true);
      setLoading(false);
      return;
    }
    void fetchMembers();
  }, [cloudSession, fetchMembers]);

  const canManage = currentUserRole === 'owner' || currentUserRole === 'manager';
  const usedSeats = members.length + invites.length;
  const seatPct = maxSeats > 0 ? Math.min(100, Math.round((usedSeats / maxSeats) * 100)) : 100;
  const seatFull = usedSeats >= maxSeats;

  const copyLink = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      setActionError('เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กรุณาคัดลอกลิงก์ด้วยตนเอง');
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || inviting) return;
    const cleanEmail = inviteEmail.trim();
    if (!cleanEmail) return;

    setInviting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch('/api/team/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, role: inviteRole }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        invite?: PendingInvite;
        inviteUrl?: string;
        summary?: string;
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setActionError(
          data?.message || data?.error || 'ไม่สามารถสร้างลิงก์เชิญได้'
        );
        return;
      }

      setInviteEmail('');
      if (data.inviteUrl) {
        setLatestInviteUrl(data.inviteUrl);
      }
      if (data.invite) {
        setInvites((prev) => [data.invite!, ...prev]);
      } else {
        await fetchMembers();
      }
      setActionSuccess(data.summary || 'สร้างลิงก์เชิญสมาชิกเรียบร้อยแล้ว');
    } catch {
      setActionError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setInviting(false);
    }
  };

  const handleToggleRole = async (member: TeamMember) => {
    if (!canManage || busyMemberId) return;
    const nextRole: 'manager' | 'rep' =
      member.role === 'manager' ? 'rep' : 'manager';

    setBusyMemberId(member.id);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch('/api/team/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: member.id, role: nextRole }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        member?: TeamMember;
        summary?: string;
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setActionError(
          data?.message || data?.error || 'ไม่สามารถเปลี่ยนตำแหน่งสมาชิกได้'
        );
        return;
      }

      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id ? { ...m, role: nextRole } : m
        )
      );
      setActionSuccess(data.summary || 'อัปเดตตำแหน่งสมาชิกเรียบร้อยแล้ว');
    } catch {
      setActionError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!canManage || busyMemberId) return;
    setBusyMemberId(memberId);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch(
        `/api/team/members?memberId=${encodeURIComponent(memberId)}`,
        { method: 'DELETE' }
      );
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        summary?: string;
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setActionError(
          data?.message || data?.error || 'ไม่สามารถลบสมาชิกออกจากทีมได้'
        );
        return;
      }

      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      setConfirmRemoveId(null);
      setActionSuccess(data.summary || 'นำสมาชิกออกจาก Workspace เรียบร้อยแล้ว');
    } catch {
      setActionError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!canManage || revokingInviteId) return;
    setRevokingInviteId(inviteId);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch(
        `/api/team/invites?id=${encodeURIComponent(inviteId)}`,
        { method: 'DELETE' }
      );
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        summary?: string;
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setActionError(
          data?.message || data?.error || 'ไม่สามารถยกเลิกคำเชิญได้'
        );
        return;
      }

      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
      setActionSuccess(data.summary || 'ยกเลิกลิงก์คำเชิญเรียบร้อยแล้ว');
    } catch {
      setActionError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setRevokingInviteId(null);
    }
  };

  // Graceful Guest Sandbox card when user is not logged in
  if (!loading && guestMode) {
    return (
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#09090B] text-white">
              <Users className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  สมาชิกทีมและลิงก์คำเชิญ (Cloud Workspace)
                </h2>
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  Guest Sandbox
                </span>
                <HelpTip
                  title="ระบบเชิญสมาชิกทีมจริง (Multi-User)"
                  what="สร้างลิงก์เชิญลูกทีมเข้า Workspace เดียวกัน กำหนดสิทธิ์ Manager หรือ Sales Rep และควบคุมโควตาที่นั่งตามแพ็กเกจ"
                  when="ใช้เมื่อต้องการให้ทีมขายหลายคนซิงก์ดีล CRM และบันทึกประชุม A4 ร่วมกันบน Cloud"
                  result="เข้าสู่ระบบเพื่อเปิดใช้งานการเชิญสมาชิกจริงและจัดการสิทธิ์รายบุคคล"
                />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                ขณะนี้คุณกำลังใช้งานในโหมดทดลอง (Guest Sandbox) จึงแสดงรายชื่อทีมตัวอย่างด้านล่าง เข้าสู่ระบบ Cloud Workspace เพื่อเชิญพนักงานขายจริงด้วยลิงก์และกำหนดสิทธิ์ Manager / Sales Rep
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
          >
            <LogIn className="h-3.5 w-3.5" strokeWidth={2} />
            เข้าสู่ระบบเพื่อจัดการทีมจริง
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#09090B] text-white">
            <Users className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-slate-900">
                สมาชิกทีมและสิทธิ์การใช้งาน · {tenantName}
              </h2>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                {PLAN_LABELS[planTier] ?? planTier}
              </span>
              <HelpTip
                title="การเชิญและจัดการสมาชิกทีม"
                what="ดูรายชื่อสมาชิกจริงใน Workspace สร้างลิงก์เชิญทางอีเมล เปลี่ยนสิทธิ์ระหว่าง Manager และ Sales Rep หรือนำสมาชิกออก"
                when="ใช้เมื่อมีพนักงานขายเข้าใหม่ ต้องการเลื่อนขั้นผู้จัดการทีม หรือปรับสิทธิ์การเข้าถึง"
                result="ลิงก์เชิญมีอายุ 7 วันและใช้ได้ครั้งเดียว โควตาที่นั่งจะคำนวณจากสมาชิกปัจจุบันรวมคำเชิญที่รอดำเนินการ"
              />
            </div>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              ใช้งานแล้ว {usedSeats} / {maxSeats} ที่นั่ง ({members.length} สมาชิก
              {invites.length > 0 ? ` · ${invites.length} รอตอบรับ` : ''})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Seat Progress Mini Meter */}
          <div className="hidden items-center gap-2 sm:flex">
            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${
                  seatFull ? 'bg-amber-500' : 'bg-[#1D4ED8]'
                }`}
                style={{ width: `${seatPct}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
              {usedSeats}/{maxSeats}
            </span>
          </div>

          <button
            type="button"
            onClick={fetchMembers}
            disabled={loading}
            aria-label="รีเฟรชรายชื่อสมาชิก"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-blue-300 hover:text-[#1D4ED8] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
            />
          </button>
        </div>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        {loading ? (
          <div className="flex items-center gap-2.5 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
            กำลังโหลดรายชื่อสมาชิกและคำเชิญของทีม...
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={fetchMembers}
              className="shrink-0 font-semibold text-rose-800 underline"
            >
              ลองใหม่
            </button>
          </div>
        ) : (
          <>
            {/* Status Banners */}
            {actionError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{actionError}</span>
              </div>
            ) : null}

            {actionSuccess ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{actionSuccess}</span>
              </div>
            ) : null}

            {/* Latest Created Invite Link Banner */}
            {latestInviteUrl ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Link2
                    className="h-4 w-4 shrink-0 text-[#1D4ED8]"
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#1D4ED8]">
                      ลิงก์คำเชิญล่าสุด (ส่งให้ลูกทีมทาง LINE หรืออีเมลได้ทันที)
                    </p>
                    <p className="truncate text-xs font-mono text-slate-700">
                      {latestInviteUrl}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyLink('latest', latestInviteUrl)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
                >
                  {copiedKey === 'latest' ? (
                    <>
                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                      คัดลอกแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                      คัดลอกลิงก์เชิญ
                    </>
                  )}
                </button>
              </div>
            ) : null}

            {/* Invite Form (Owner / Manager only) */}
            {canManage ? (
              <form
                onSubmit={handleCreateInvite}
                className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <UserPlus
                      className="h-4 w-4 text-[#1D4ED8]"
                      strokeWidth={1.75}
                    />
                    <span className="text-xs font-semibold text-slate-900">
                      เชิญสมาชิกใหม่เข้า Workspace
                    </span>
                  </div>
                  {seatFull ? (
                    <span className="text-[11px] font-medium text-amber-700 tabular-nums">
                      ที่นั่งเต็มแล้ว ({usedSeats}/{maxSeats}) — อัปเกรดแพ็กเกจเพื่อเพิ่มทีม
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      เหลืออีก {maxSeats - usedSeats} ที่นั่ง
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="relative sm:col-span-6">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      strokeWidth={1.75}
                    />
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="อีเมลลูกทีม เช่น sales@company.co.th"
                      disabled={seatFull || inviting}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <select
                      aria-label="เลือกตำแหน่งสมาชิก"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(
                          e.target.value === 'manager' ? 'manager' : 'rep'
                        )
                      }
                      disabled={seatFull || inviting}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      <option value="rep">Sales Rep (พนักงานขาย)</option>
                      <option value="manager">Manager (ผู้จัดการทีม)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={seatFull || inviting || !inviteEmail.trim()}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {inviting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          กำลังสร้าง...
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3.5 w-3.5" strokeWidth={2} />
                          สร้างลิงก์เชิญ
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
                <Shield className="h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  คุณอยู่ในตำแหน่ง Sales Rep — การเชิญสมาชิกหรือปรับสิทธิ์ทำได้โดย Owner หรือ Manager ของทีม
                </span>
              </div>
            )}

            {/* Members List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700">
                  สมาชิกในทีม ({members.length} คน)
                </h3>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                {members.map((member) => {
                  const isSelf = member.id === currentUserId;
                  const isOwner = member.role === 'owner';
                  const editable = canManage && !isSelf && !isOwner;
                  const isBusy = busyMemberId === member.id;

                  return (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[11px] font-semibold text-[#1D4ED8]">
                          {getInitials(member.fullName, member.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {member.fullName || member.email.split('@')[0]}
                            </p>
                            {isSelf ? (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                คุณ
                              </span>
                            ) : null}
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ROLE_STYLES[member.role]}`}
                            >
                              {ROLE_LABELS[member.role]}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-slate-500 tabular-nums">
                            {member.email} · เข้าร่วม {formatThaiShortDate(member.createdAt)}
                          </p>
                        </div>
                      </div>

                      {editable ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleRole(member)}
                            className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-[#1D4ED8] disabled:opacity-50"
                          >
                            {member.role === 'manager'
                              ? 'ปรับเป็น Rep'
                              : 'เลื่อนเป็น Manager'}
                          </button>

                          {confirmRemoveId === member.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRemoveMember(member.id)}
                                className="inline-flex h-7 items-center rounded-lg bg-rose-600 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
                              >
                                {isBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmRemoveId(null)}
                                className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRemoveId(member.id)}
                              aria-label={`นำ ${member.email} ออกจากทีม`}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                            >
                              <UserMinus className="h-3 w-3" strokeWidth={1.75} />
                              นำออก
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pending Invites List */}
            {invites.length > 0 ? (
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                  คำเชิญที่รอตอบรับ ({invites.length} รายการ)
                </h3>

                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                  {invites.map((inv) => {
                    const isRevoking = revokingInviteId === inv.id;
                    return (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {inv.email}
                            </p>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ROLE_STYLES[inv.role]}`}
                            >
                              {ROLE_LABELS[inv.role]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            หมดอายุ {formatThaiShortDate(inv.expiresAt)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyLink(inv.id, inv.inviteUrl)}
                            className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100"
                          >
                            {copiedKey === inv.id ? (
                              <>
                                <Check className="h-3 w-3" strokeWidth={2} />
                                คัดลอกแล้ว
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" strokeWidth={1.75} />
                                คัดลอกลิงก์เชิญ
                              </>
                            )}
                          </button>

                          {canManage ? (
                            <button
                              type="button"
                              disabled={isRevoking}
                              onClick={() => handleRevokeInvite(inv.id)}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                              {isRevoking ? 'กำลังยกเลิก...' : 'ยกเลิก'}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
