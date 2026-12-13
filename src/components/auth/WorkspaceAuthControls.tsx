'use client';

import React from 'react';
import Link from 'next/link';
import { Cloud, CloudOff, Loader2, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import type { CloudWorkspaceSession } from '@/lib/cloud/supabaseSync';

export interface WorkspaceAuthControlsProps {
  supabaseConfigured: boolean;
  session: CloudWorkspaceSession | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onSignOut: () => void;
}

export function WorkspaceAuthControls({
  supabaseConfigured,
  session,
  syncStatus,
  onSignOut,
}: WorkspaceAuthControlsProps) {
  if (process.env.NEXT_PUBLIC_STATIC_EXPORT === '1') return null;

  if (session) {
    return (
      <div className="flex items-center gap-1.5">
        <div
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800"
          title={`Workspace: ${session.tenantName} (${session.email})`}
        >
          {syncStatus === 'syncing' ? (
            <Loader2 className="h-3 w-3 animate-spin text-emerald-600" />
          ) : (
            <Cloud className="h-3 w-3 text-emerald-600" />
          )}
          <span className="max-w-[130px] truncate">{session.tenantName}</span>
          <span className="hidden text-[10px] font-medium text-emerald-600 sm:inline">
            · {syncStatus === 'syncing' ? 'กำลังซิงก์' : syncStatus === 'error' ? 'รอซิงก์' : 'Cloud'}
          </span>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          title="ออกจากระบบ"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden md:inline">ออก</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
        {supabaseConfigured ? (
          <ShieldCheck className="h-3 w-3 text-amber-600" />
        ) : (
          <CloudOff className="h-3 w-3 text-amber-600" />
        )}
        <span className="hidden sm:inline">โหมดทดลอง (Guest Sandbox)</span>
        <span className="sm:hidden">Sandbox</span>
      </span>
      <Link
        href="/login"
        className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-700 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-800"
      >
        <LogIn className="h-3.5 w-3.5" />
        <span>เข้าสู่ระบบ</span>
      </Link>
      <HelpTip
        title="Guest Sandbox vs Cloud Workspace"
        what="ตอนนี้คุณอยู่ในโหมดทดลองบนเบราว์เซอร์เครื่องนี้ เมื่อเข้าสู่ระบบข้อมูลจะซิงก์ลงฐานข้อมูล Supabase และปลดล็อก AI จริงบนเซิร์ฟเวอร์"
        when="กด 'เข้าสู่ระบบ' เมื่อต้องการใช้งานจริงกับทีมขายหรือบันทึกข้อมูลข้ามอุปกรณ์"
        result="พาไปหน้าเข้าสู่ระบบหรือสร้าง Workspace ใหม่ใน 1 นาที"
      />
    </div>
  );
}
