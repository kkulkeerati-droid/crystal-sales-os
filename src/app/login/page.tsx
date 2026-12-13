'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cloud,
  Lock,
  Mail,
  Play,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import {
  bootstrapAuthenticatedWorkspace,
  setGuestSandboxEnabled,
} from '@/lib/cloud/supabaseSync';
import {
  getSupabaseBrowserClient,
  isSupabaseClientConfigured,
} from '@/lib/supabase/client';

type AuthMode = 'signin' | 'signup';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackError = searchParams.get('error');

  const supabaseReady = isSupabaseClientConfigured();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    callbackError === 'auth_callback_failed'
      ? 'ลิงก์ยืนยันตัวตนหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
      : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleEnterGuestSandbox = () => {
    setGuestSandboxEnabled(true);
    router.push('/');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!supabaseReady) {
      setErrorMsg('ระบบยังไม่เชื่อมต่อ Supabase บนเซิร์ฟเวอร์ สามารถกด "ทดลองใช้ Demo Sandbox" ได้ทันที');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setErrorMsg('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg('ไม่สามารถเชื่อมต่อบริการยืนยันตัวตนได้');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(
            error.message.includes('Invalid login')
              ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง'
              : error.message.includes('Email not confirmed')
              ? 'บัญชีนี้ยังไม่ได้ยืนยันอีเมล กรุณาตรวจสอบกล่องจดหมายของคุณ'
              : `เข้าสู่ระบบไม่สำเร็จ: ${error.message}`
          );
          return;
        }
        setGuestSandboxEnabled(false);
        await bootstrapAuthenticatedWorkspace();
        router.push('/');
        router.refresh();
        return;
      }

      // Sign Up flow
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo:
            typeof window !== 'undefined'
              ? `${window.location.origin}/auth/callback`
              : undefined,
          data: {
            full_name: fullName.trim() || cleanEmail.split('@')[0],
            workspace_name: workspaceName.trim(),
          },
        },
      });

      if (error) {
        setErrorMsg(`สมัครสมาชิกไม่สำเร็จ: ${error.message}`);
        return;
      }

      if (data.session) {
        setGuestSandboxEnabled(false);
        await bootstrapAuthenticatedWorkspace({
          fullName: fullName.trim(),
          workspaceName: workspaceName.trim(),
        });
        router.push('/');
        router.refresh();
      } else {
        setSuccessMsg(
          'สมัครสมาชิกสำเร็จแล้ว กรุณาเปิดอีเมลเพื่อคลิกลิงก์ยืนยันตัวตน จากนั้นระบบจะสร้าง Workspace และพาเข้าหน้าหลักอัตโนมัติ'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-4xl items-center justify-center px-4 py-10">
      <div className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.06)] lg:grid-cols-12">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between bg-slate-950 p-7 text-white lg:col-span-5">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-300">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
              Sale AITeamMate v4.2 Cloud
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                ทีมงาน AI ผู้ช่วยทีมขาย 11 Agents
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                บันทึกประชุม A4 ครั้งเดียว ข้อมูลซิงก์ลงฐานข้อมูลกลาง Supabase และพัฒนา A1–A11 ให้ทีมขายฉลาดขึ้นทุกวัน
              </p>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-200">
              <li className="flex items-start gap-2">
                <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                <span>ซิงก์ดีล CRM และบันทึก MoM ข้ามมือถือและคอมพิวเตอร์แบบ Real-time</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>แยกข้อมูลแต่ละองค์กรด้วย Multi-Tenant Row Level Security (RLS)</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                <span>ใช้งาน AI วิเคราะห์ (A2–A11) และถอดเสียงจริง (A4) ทันทีเมื่อเข้าสู่ระบบ</span>
              </li>
            </ul>
          </div>

          <div className="mt-8 rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">ยังไม่พร้อมสมัครสมาชิก?</p>
              <HelpTip
                title="โหมดทดลอง (Guest Sandbox)"
                what="เปิดใช้งานแอปเต็มหน้าจอด้วยข้อมูลตัวอย่างบนเบราว์เซอร์เครื่องนี้โดยไม่ต้องสมัครบัญชี"
                when="ใช้เมื่อต้องการทดลองดูหน้าจอและฟีเจอร์ทั้งหมดก่อนลงทะเบียนทีมจริง"
                result="ข้อมูลจะเก็บชั่วคราวในเครื่องนี้และใช้โหมด Smart Template จนกว่าคุณจะเข้าสู่ระบบ"
              />
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
              กดเข้าทดลองใช้งานทุกหน้าได้ทันทีแบบไม่ต้องกรอกบัตรเครดิต
            </p>
            <button
              type="button"
              onClick={handleEnterGuestSandbox}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <Play className="h-3.5 w-3.5" />
              ทดลองใช้ Demo Sandbox
            </button>
          </div>
        </div>

        {/* Right auth form */}
        <div className="p-7 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                เข้าสู่ระบบ
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                สร้างบัญชี & Workspace ใหม่
              </button>
            </div>
            <HelpTip
              title="การเข้าสู่ระบบ Cloud Workspace"
              what="สร้างบัญชีเพื่อเก็บข้อมูลทีมขายลงฐานข้อมูล Supabase และปลดล็อก AI / ถอดเสียงจริงบนเซิร์ฟเวอร์"
              when="ใช้เมื่อต้องการทำงานจริงและซิงก์ข้อมูลข้ามอุปกรณ์"
              result="ระบบจะสร้าง Workspace ส่วนตัวขององค์กรคุณให้อัตโนมัติในครั้งแรก"
            />
          </div>

          <h2 className="mt-5 text-lg font-semibold text-slate-900">
            {mode === 'signin' ? 'เข้าสู่ระบบ Sale AITeamMate' : 'เริ่มต้นสร้าง Workspace ทีมขายของคุณ'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {mode === 'signin'
              ? 'ใช้อีเมลและรหัสผ่านเพื่อเชื่อมต่อข้อมูล Cloud และ AI บนเซิร์ฟเวอร์'
              : 'สร้างบัญชีแรกเป็น Owner ของบริษัท สามารถอัปโหลดข้อมูลเดิมจากเครื่องขึ้น Cloud ได้ทันที'}
          </p>

          {errorMsg ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {errorMsg}
            </div>
          ) : null}

          {successMsg ? (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
            >
              {successMsg}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'signup' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">ชื่อ-นามสกุล</span>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="เช่น คุณนัท ทีมขาย"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                    />
                  </div>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">ชื่อบริษัท / Workspace</span>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      placeholder="เช่น บริษัท คริสตัล จำกัด"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                    />
                  </div>
                </label>
              </div>
            ) : null}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">อีเมลทำงาน</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.co.th"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">รหัสผ่าน</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
            >
              {loading
                ? 'กำลังดำเนินการ...'
                : mode === 'signin'
                ? 'เข้าสู่ระบบ Cloud Workspace'
                : 'สร้างบัญชีและเริ่มใช้งานทันที'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-xs text-slate-500">
          กำลังโหลดหน้าเข้าสู่ระบบ...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
