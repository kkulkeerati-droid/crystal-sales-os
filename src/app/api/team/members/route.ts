import { NextRequest, NextResponse } from 'next/server';
import { guardApiRequest } from '@/lib/server/guard';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getSupabaseServerClient } from '@/lib/supabase/server';

const PLAN_MAX_SEATS: Record<string, number> = {
  solo: 1,
  pro_team: 10,
  executive: 25,
  corporate: 200,
};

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

export async function GET(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'team:members:get',
    limit: 60,
    windowSec: 60,
  });
  if (!guard.ok) return guard.response;

  if (guard.kind !== 'session') {
    return jsonError(
      401,
      'UNAUTHORIZED',
      'กรุณาเข้าสู่ระบบเพื่อดูรายชื่อสมาชิกและจัดการทีมใน Workspace'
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
      .select('id, email, full_name, role, created_at')
      .eq('tenant_id', guard.tenantId)
      .order('created_at', { ascending: true }),
    supabase
      .from('team_invites')
      .select('id, token, email, role, invited_by, expires_at, created_at')
      .eq('tenant_id', guard.tenantId)
      .is('accepted_at', null)
      .order('created_at', { ascending: false }),
  ]);

  if (membersRes.error) {
    return jsonError(
      500,
      'MEMBERS_FETCH_FAILED',
      `ไม่สามารถโหลดรายชื่อสมาชิกทีมได้: ${membersRes.error.message}`
    );
  }

  const planTier = tenantRes.data?.plan_tier ?? 'solo';
  const maxSeats = getMaxSeats(planTier);
  const tenantName = tenantRes.data?.name ?? 'Workspace';
  const origin = req.nextUrl.origin;

  // If team_invites table has not been migrated yet, return empty array gracefully
  const rawInvites = invitesRes.error ? [] : invitesRes.data ?? [];
  const nowMs = Date.now();
  const invites = rawInvites
    .filter((inv) => {
      const exp = Date.parse(inv.expires_at);
      return Number.isNaN(exp) || exp > nowMs;
    })
    .map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role as 'manager' | 'rep',
      expiresAt: inv.expires_at,
      createdAt: inv.created_at,
      inviteUrl: `${origin}/invite/${inv.token}`,
    }));

  const members = (membersRes.data ?? []).map((m) => ({
    id: m.id,
    email: m.email,
    fullName: m.full_name,
    role: m.role as 'owner' | 'manager' | 'rep',
    createdAt: m.created_at,
  }));

  return NextResponse.json({
    ok: true,
    members,
    invites,
    planTier,
    maxSeats,
    tenantName,
    currentUserId: guard.userId,
    currentUserRole: guard.role,
    summary: `โหลดสมาชิก ${members.length} คน และคำเชิญที่รอดำเนินการ ${invites.length} รายการ`,
  });
}

export async function PATCH(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'team:members:patch',
    limit: 30,
    windowSec: 60,
  });
  if (!guard.ok) return guard.response;

  if (guard.kind !== 'session') {
    return jsonError(
      401,
      'UNAUTHORIZED',
      'กรุณาเข้าสู่ระบบก่อนแก้ไขสิทธิ์สมาชิกทีม'
    );
  }

  if (guard.role !== 'owner' && guard.role !== 'manager') {
    return jsonError(
      403,
      'FORBIDDEN',
      'เฉพาะเจ้าของ Workspace (Owner) หรือผู้จัดการ (Manager) เท่านั้นที่สามารถเปลี่ยนตำแหน่งสมาชิกได้'
    );
  }

  let body: { memberId?: unknown; role?: unknown };
  try {
    body = (await req.json()) as { memberId?: unknown; role?: unknown };
  } catch {
    return jsonError(400, 'INVALID_JSON', 'รูปแบบข้อมูลคำขอไม่ถูกต้อง');
  }

  const memberId = typeof body.memberId === 'string' ? body.memberId.trim() : '';
  const role = body.role === 'manager' || body.role === 'rep' ? body.role : null;

  if (!memberId || !role) {
    return jsonError(
      400,
      'INVALID_INPUT',
      'กรุณาระบุรหัสสมาชิก (memberId) และตำแหน่งที่ถูกต้อง (manager หรือ rep)'
    );
  }

  if (memberId === guard.userId) {
    return jsonError(
      400,
      'CANNOT_EDIT_SELF',
      'ไม่สามารถเปลี่ยนตำแหน่งบัญชีของตนเองได้'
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

  const { data: target, error: findErr } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', memberId)
    .eq('tenant_id', guard.tenantId)
    .maybeSingle();

  if (findErr) {
    return jsonError(
      500,
      'MEMBER_LOOKUP_FAILED',
      `ไม่สามารถตรวจสอบข้อมูลสมาชิกได้: ${findErr.message}`
    );
  }

  if (!target) {
    return jsonError(404, 'MEMBER_NOT_FOUND', 'ไม่พบสมาชิกนี้ใน Workspace ของคุณ');
  }

  if (target.role === 'owner') {
    return jsonError(
      403,
      'CANNOT_EDIT_OWNER',
      'ไม่สามารถเปลี่ยนตำแหน่งของเจ้าของ Workspace (Owner) ได้'
    );
  }

  const { data: updated, error: updateErr } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', memberId)
    .eq('tenant_id', guard.tenantId)
    .select('id, email, full_name, role, created_at')
    .single();

  if (updateErr || !updated) {
    return jsonError(
      500,
      'ROLE_UPDATE_FAILED',
      `ไม่สามารถอัปเดตตำแหน่งสมาชิกได้: ${updateErr?.message ?? 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'}`
    );
  }

  const roleLabel = role === 'manager' ? 'Manager (ผู้จัดการทีม)' : 'Sales Rep (พนักงานขาย)';
  const summary = `เปลี่ยนตำแหน่งของ ${updated.full_name || updated.email} เป็น ${roleLabel} เรียบร้อยแล้ว`;

  return NextResponse.json({
    ok: true,
    member: {
      id: updated.id,
      email: updated.email,
      fullName: updated.full_name,
      role: updated.role as 'owner' | 'manager' | 'rep',
      createdAt: updated.created_at,
    },
    message: summary,
    summary,
  });
}

export async function DELETE(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'team:members:delete',
    limit: 20,
    windowSec: 60,
  });
  if (!guard.ok) return guard.response;

  if (guard.kind !== 'session') {
    return jsonError(
      401,
      'UNAUTHORIZED',
      'กรุณาเข้าสู่ระบบก่อนลบสมาชิกออกจากทีม'
    );
  }

  if (guard.role !== 'owner' && guard.role !== 'manager') {
    return jsonError(
      403,
      'FORBIDDEN',
      'เฉพาะเจ้าของ Workspace (Owner) หรือผู้จัดการ (Manager) เท่านั้นที่สามารถลบสมาชิกได้'
    );
  }

  let memberId = req.nextUrl.searchParams.get('memberId')?.trim() ?? '';
  if (!memberId) {
    try {
      const body = (await req.json()) as { memberId?: unknown };
      if (typeof body.memberId === 'string') {
        memberId = body.memberId.trim();
      }
    } catch {
      // No JSON body provided
    }
  }

  if (!memberId) {
    return jsonError(400, 'INVALID_INPUT', 'กรุณาระบุรหัสสมาชิกที่ต้องการลบ');
  }

  if (memberId === guard.userId) {
    return jsonError(
      400,
      'CANNOT_REMOVE_SELF',
      'ไม่สามารถลบบัญชีของตนเองออกจาก Workspace ได้'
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

  const { data: target, error: findErr } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', memberId)
    .eq('tenant_id', guard.tenantId)
    .maybeSingle();

  if (findErr) {
    return jsonError(
      500,
      'MEMBER_LOOKUP_FAILED',
      `ไม่สามารถตรวจสอบข้อมูลสมาชิกได้: ${findErr.message}`
    );
  }

  if (!target) {
    return jsonError(404, 'MEMBER_NOT_FOUND', 'ไม่พบสมาชิกนี้ใน Workspace ของคุณ');
  }

  if (target.role === 'owner') {
    return jsonError(
      403,
      'CANNOT_REMOVE_OWNER',
      'ไม่สามารถลบเจ้าของ Workspace (Owner) ออกจากทีมได้'
    );
  }

  // profiles table has no authenticated DELETE policy by design; use service-role scoped strictly to guard.tenantId
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return jsonError(
      503,
      'ADMIN_UNAVAILABLE',
      'เซิร์ฟเวอร์ยังไม่พร้อมสำหรับคำสั่งลบสมาชิก (ยังไม่ได้ตั้งค่า Service Role Key)'
    );
  }

  const { error: deleteErr } = await admin
    .from('profiles')
    .delete()
    .eq('id', memberId)
    .eq('tenant_id', guard.tenantId);

  if (deleteErr) {
    return jsonError(
      500,
      'MEMBER_DELETE_FAILED',
      `ไม่สามารถลบสมาชิกออกจากทีมได้: ${deleteErr.message}`
    );
  }

  const summary = `นำ ${target.full_name || target.email} ออกจาก Workspace เรียบร้อยแล้ว`;
  return NextResponse.json({
    ok: true,
    removedMemberId: memberId,
    message: summary,
    summary,
  });
}
