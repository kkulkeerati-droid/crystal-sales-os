import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getSupabaseServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface BootstrapBody {
  fullName?: string;
  workspaceName?: string;
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServerClient();
  const admin = getSupabaseAdminClient();
  if (!supabase || !admin) {
    const msg = 'ยังไม่ได้ตั้งค่าระบบฐานข้อมูล Supabase บนเซิร์ฟเวอร์';
    return NextResponse.json({ ok: false, code: 'SUPABASE_NOT_CONFIGURED', error: msg, message: msg }, { status: 503 });
  }

  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();

  if (userErr || !user) {
    const msg = 'กรุณาเข้าสู่ระบบก่อนสร้างหรือเข้าถึง Workspace';
    return NextResponse.json({ ok: false, code: 'UNAUTHORIZED', error: msg, message: msg }, { status: 401 });
  }

  let body: BootstrapBody = {};
  try {
    body = (await req.json()) as BootstrapBody;
  } catch {
    body = {};
  }

  const fullName =
    body.fullName?.trim() ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '');
  const workspaceName =
    body.workspaceName?.trim() ||
    (typeof user.user_metadata?.workspace_name === 'string'
      ? user.user_metadata.workspace_name.trim()
      : '');

  const { data, error } = await admin.rpc('bootstrap_tenant', {
    p_user_id: user.id,
    p_email: user.email ?? '',
    p_full_name: fullName,
    p_workspace_name: workspaceName,
  });

  if (error || !Array.isArray(data) || !data[0]) {
    const msg = 'ไม่สามารถสร้างหรือโหลดข้อมูล Workspace ได้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json(
      { ok: false, code: 'BOOTSTRAP_FAILED', error: msg, message: msg },
      { status: 500 }
    );
  }

  const row = data[0] as {
    tenant_id: string;
    tenant_name: string;
    tenant_slug: string;
    locked_industry: 'B2B' | 'B2C';
    crm_mode: 'companion' | 'native';
    plan_tier: string;
    profile_role: 'owner' | 'manager' | 'rep';
    created: boolean;
  };

  return NextResponse.json({
    ok: true,
    summary: row.created
      ? `สร้าง Workspace "${row.tenant_name}" เรียบร้อยแล้ว`
      : `เชื่อมต่อ Workspace "${row.tenant_name}" แล้ว`,
    workspace: {
      tenantId: row.tenant_id,
      tenantName: row.tenant_name,
      tenantSlug: row.tenant_slug,
      lockedIndustry: row.locked_industry,
      crmMode: row.crm_mode,
      planTier: row.plan_tier,
      role: row.profile_role,
      created: row.created,
      userId: user.id,
      email: user.email ?? '',
      fullName: fullName || user.email?.split('@')[0] || 'User',
    },
  });
}
