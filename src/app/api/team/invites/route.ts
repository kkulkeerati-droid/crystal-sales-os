import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { guardApiRequest } from '@/lib/server/guard';
import { getSupabaseServerClient } from '@/lib/supabase/server';

const PLAN_MAX_SEATS: Record<string, number> = {
  solo: 1,
  pro_team: 10,
  executive: 25,
  corporate: 200,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getMaxSeats(planTier: string | null | undefined): number {
  if (!planTier) return 1;
  return PLAN_MAX_SEATS[planTier] ?? 1;
}

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json(
    { ok: false, code, error: message, message },
    { status }
  );
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'team:invites:create',
    limit: 20,
    windowSec: 60,
  });
  if (!guard.ok) return guard.response;

  if (guard.kind !== 'session') {
    return jsonError(
      401,
      'UNAUTHORIZED',
      'กรุณาเข้าสู่ระบบก่อนสร้างลิงก์เชิญสมาชิกทีม'
    );
  }

  if (guard.role !== 'owner' && guard.role !== 'manager') {
    return jsonError(
      403,
      'FORBIDDEN',
      'เฉพาะเจ้าของ Workspace (Owner) หรือผู้จัดการ (Manager) เท่านั้นที่สามารถเชิญสมาชิกได้'
    );
  }

  let body: { email?: unknown; role?: unknown };
  try {
    body = (await req.json()) as { email?: unknown; role?: unknown };
  } catch {
    return jsonError(400, 'INVALID_JSON', 'รูปแบบข้อมูลคำขอไม่ถูกต้อง');
  }

  const email =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const role: 'manager' | 'rep' =
    body.role === 'manager' ? 'manager' : 'rep';

  if (!email || !EMAIL_RE.test(email)) {
    return jsonError(
      400,
      'INVALID_EMAIL',
      'กรุณากรอกอีเมลที่ถูกต้อง เช่น name@company.co.th'
    );
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return jsonError(
      503,
      'SUPABASE_UNAVAILABLE',
      'ระบบฐานข้อมูล Cloud ยังไม่พร้อมใช้งานในขณะนี้'
    );
  }

  const [tenantRes, membersRes, invitesRes] = await Promise.all([
    supabase
      .from('tenants')
      .select('id, name, plan_tier')
      .eq('id', guard.tenantId)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('id, email')
      .eq('tenant_id', guard.tenantId),
    supabase
      .from('team_invites')
      .select('id, email, expires_at')
      .eq('tenant_id', guard.tenantId)
      .is('accepted_at', null),
  ]);

  if (membersRes.error) {
    return jsonError(
      500,
      'MEMBERS_CHECK_FAILED',
      `ไม่สามารถตรวจสอบจำนวนสมาชิกได้: ${membersRes.error.message}`
    );
  }

  if (invitesRes.error) {
    return jsonError(
      500,
      'INVITES_UNAVAILABLE',
      `ไม่สามารถเข้าถึงระบบคำเชิญได้ (${invitesRes.error.message}) กรุณาตรวจสอบว่าได้รัน SQL v4_2_p0_commercial.sql บน Supabase แล้ว`
    );
  }

  const existingMembers = membersRes.data ?? [];
  if (
    existingMembers.some(
      (m) => typeof m.email === 'string' && m.email.toLowerCase() === email
    )
  ) {
    return jsonError(
      409,
      'ALREADY_MEMBER',
      `อีเมล ${email} เป็นสมาชิกอยู่ใน Workspace นี้อยู่แล้ว`
    );
  }

  const nowMs = Date.now();
  const activeInvites = (invitesRes.data ?? []).filter((inv) => {
    const exp = Date.parse(inv.expires_at);
    return Number.isNaN(exp) || exp > nowMs;
  });

  const planTier = tenantRes.data?.plan_tier ?? 'solo';
  const maxSeats = getMaxSeats(planTier);
  const usedSeats = existingMembers.length + activeInvites.length;

  if (usedSeats >= maxSeats) {
    return jsonError(
      403,
      'SEAT_LIMIT_REACHED',
      `โควตาที่นั่งเต็มแล้ว (${usedSeats}/${maxSeats} ที่นั่ง สำหรับแพ็กเกจ ${planTier}) กรุณาอัปเกรดแพ็กเกจหรือยกเลิกคำเชิญที่ค้างอยู่`
    );
  }

  const token = crypto.randomBytes(24).toString('base64url');

  const { data: inserted, error: insertErr } = await supabase
    .from('team_invites')
    .insert({
      tenant_id: guard.tenantId,
      token,
      email,
      role,
      invited_by: guard.userId,
    })
    .select('id, token, email, role, expires_at, created_at')
    .single();

  if (insertErr || !inserted) {
    return jsonError(
      500,
      'INVITE_CREATE_FAILED',
      `ไม่สามารถสร้างคำเชิญได้: ${insertErr?.message ?? 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'}`
    );
  }

  const origin = req.nextUrl.origin;
  const inviteUrl = `${origin}/invite/${token}`;
  const roleLabel = role === 'manager' ? 'Manager' : 'Sales Rep';
  const summary = `สร้างลิงก์เชิญ ${email} (${roleLabel}) เรียบร้อยแล้ว ลิงก์มีอายุ 7 วัน`;

  return NextResponse.json({
    ok: true,
    invite: {
      id: inserted.id,
      email: inserted.email,
      role: inserted.role as 'manager' | 'rep',
      expiresAt: inserted.expires_at,
      createdAt: inserted.created_at,
      inviteUrl,
    },
    inviteUrl,
    message: summary,
    summary,
  });
}

export async function DELETE(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'team:invites:delete',
    limit: 30,
    windowSec: 60,
  });
  if (!guard.ok) return guard.response;

  if (guard.kind !== 'session') {
    return jsonError(
      401,
      'UNAUTHORIZED',
      'กรุณาเข้าสู่ระบบก่อนยกเลิกคำเชิญ'
    );
  }

  if (guard.role !== 'owner' && guard.role !== 'manager') {
    return jsonError(
      403,
      'FORBIDDEN',
      'เฉพาะเจ้าของ Workspace (Owner) หรือผู้จัดการ (Manager) เท่านั้นที่สามารถยกเลิกคำเชิญได้'
    );
  }

  let inviteId =
    req.nextUrl.searchParams.get('inviteId')?.trim() ||
    req.nextUrl.searchParams.get('id')?.trim() ||
    '';

  if (!inviteId) {
    try {
      const body = (await req.json()) as { inviteId?: unknown; id?: unknown };
      if (typeof body.inviteId === 'string') {
        inviteId = body.inviteId.trim();
      } else if (typeof body.id === 'string') {
        inviteId = body.id.trim();
      }
    } catch {
      // No JSON body provided
    }
  }

  if (!inviteId) {
    return jsonError(400, 'INVALID_INPUT', 'กรุณาระบุรหัสคำเชิญที่ต้องการยกเลิก');
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return jsonError(
      503,
      'SUPABASE_UNAVAILABLE',
      'ระบบฐานข้อมูล Cloud ยังไม่พร้อมใช้งานในขณะนี้'
    );
  }

  const { error: deleteErr } = await supabase
    .from('team_invites')
    .delete()
    .eq('id', inviteId)
    .eq('tenant_id', guard.tenantId);

  if (deleteErr) {
    return jsonError(
      500,
      'INVITE_REVOKE_FAILED',
      `ไม่สามารถยกเลิกคำเชิญได้: ${deleteErr.message}`
    );
  }

  const summary = 'ยกเลิกลิงก์คำเชิญเรียบร้อยแล้ว';
  return NextResponse.json({
    ok: true,
    revokedInviteId: inviteId,
    message: summary,
    summary,
  });
}
