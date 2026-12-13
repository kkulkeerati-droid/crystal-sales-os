import { NextRequest, NextResponse } from 'next/server';
import { clientIp, rateLimit } from '@/lib/v4/apiGuard';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getSupabaseServerClient } from '@/lib/supabase/server';

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json(
    { ok: false, code, error: message, message },
    { status }
  );
}

function isSameOriginAllowed(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    if (origin === req.nextUrl.origin) return true;
    const extra = process.env.ALLOWED_ORIGIN?.trim();
    if (extra && origin === extra) return true;
    return false;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!isSameOriginAllowed(req)) {
    return jsonError(
      403,
      'FORBIDDEN_ORIGIN',
      'ไม่อนุญาตให้เรียก API ข้ามโดเมน (Cross-Origin blocked)'
    );
  }

  const ip = clientIp(req.headers);
  if (!rateLimit('team:invites:accept', ip, 20, 60_000)) {
    return jsonError(
      429,
      'RATE_LIMITED',
      'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง'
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

  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();

  if (authErr || !user) {
    return jsonError(
      401,
      'UNAUTHORIZED',
      'กรุณาเข้าสู่ระบบหรือสมัครสมาชิกก่อนกดตอบรับคำเชิญเข้าร่วมทีม'
    );
  }

  let body: { token?: unknown };
  try {
    body = (await req.json()) as { token?: unknown };
  } catch {
    return jsonError(400, 'INVALID_JSON', 'รูปแบบข้อมูลคำขอไม่ถูกต้อง');
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!token || token.length < 8) {
    return jsonError(400, 'INVALID_TOKEN', 'ลิงก์คำเชิญไม่ถูกต้องหรือไม่ครบถ้วน');
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return jsonError(
      503,
      'ADMIN_UNAVAILABLE',
      'เซิร์ฟเวอร์ยังไม่พร้อมสำหรับตอบรับคำเชิญ (ยังไม่ได้ตั้งค่า Service Role Key)'
    );
  }

  const fullName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : '';

  const { data, error: rpcErr } = await admin.rpc('accept_team_invite', {
    p_token: token,
    p_user_id: user.id,
    p_email: user.email ?? '',
    p_full_name: fullName,
  });

  if (rpcErr) {
    return jsonError(
      500,
      'INVITE_ACCEPT_FAILED',
      `ไม่สามารถตอบรับคำเชิญได้: ${rpcErr.message}`
    );
  }

  const row = (Array.isArray(data) ? data[0] : data) as {
    ok?: boolean;
    error_code?: string | null;
    tenant_id?: string | null;
    tenant_name?: string | null;
    assigned_role?: string | null;
  } | null;

  if (!row || !row.ok) {
    const code = row?.error_code ?? 'INVITE_REJECTED';
    if (code === 'INVITE_NOT_FOUND') {
      return jsonError(
        404,
        code,
        'ไม่พบคำเชิญนี้ หรือคำเชิญอาจถูกผู้จัดการทีมยกเลิกไปแล้ว'
      );
    }
    if (code === 'INVITE_ALREADY_USED') {
      return jsonError(
        409,
        code,
        'ลิงก์คำเชิญนี้ถูกใช้งานไปแล้ว กรุณาขอให้หัวหน้าทีมสร้างลิงก์ใหม่'
      );
    }
    if (code === 'INVITE_EXPIRED') {
      return jsonError(
        410,
        code,
        'ลิงก์คำเชิญนี้หมดอายุแล้ว (เกิน 7 วัน) กรุณาขอให้หัวหน้าทีมส่งลิงก์ใหม่'
      );
    }
    return jsonError(
      400,
      code,
      'ไม่สามารถเข้าร่วมทีมด้วยลิงก์คำเชิญนี้ได้ กรุณาติดต่อผู้ดูแล Workspace'
    );
  }

  const tenantName = row.tenant_name ?? 'Workspace';
  const role = (row.assigned_role === 'manager' ? 'manager' : 'rep') as
    | 'manager'
    | 'rep';
  const roleLabel =
    role === 'manager' ? 'Manager (ผู้จัดการทีม)' : 'Sales Rep (พนักงานขาย)';
  const summary = `เข้าร่วมทีม ${tenantName} ในตำแหน่ง ${roleLabel} เรียบร้อยแล้ว`;

  return NextResponse.json({
    ok: true,
    tenantId: row.tenant_id,
    tenantName,
    role,
    message: summary,
    summary,
  });
}
