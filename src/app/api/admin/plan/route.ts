import { NextRequest, NextResponse } from 'next/server';
import { guardApiRequest } from '@/lib/server/guard';
import {
  getPlanLimits,
  isPlanTier,
  type PlanTier,
} from '@/lib/server/planLimits';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { hasValidSecret } from '@/lib/v4/apiGuard';

export const runtime = 'nodejs';
export const maxDuration = 30;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorResponse(
  status: number,
  code: string,
  message: string
): NextResponse {
  return NextResponse.json(
    { ok: false, code, error: message, message },
    { status }
  );
}

/**
 * Computes the UTC ISO timestamp corresponding to 00:00:00 Asia/Bangkok (UTC+7) today.
 */
function startOfBangkokTodayUtcIso(now: Date = new Date()): string {
  const offsetMs = 7 * 60 * 60 * 1000;
  const bkk = new Date(now.getTime() + offsetMs);
  const bkkMidnightUtcMs =
    Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate()) -
    offsetMs;
  return new Date(bkkMidnightUtcMs).toISOString();
}

export async function GET(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'admin-plan-get',
    limit: 60,
    windowSec: 60,
    allowByok: false,
  });
  if (!guard.ok) return guard.response;

  let tenantId = '';
  if (guard.kind === 'session') {
    tenantId = guard.tenantId;
  } else if (guard.kind === 'secret') {
    const queryTenantId = (req.nextUrl.searchParams.get('tenantId') ?? '').trim();
    if (!queryTenantId || !UUID_RE.test(queryTenantId)) {
      return errorResponse(
        400,
        'MISSING_TENANT_ID',
        'กรุณาระบุพารามิเตอร์ tenantId (รูปแบบ UUID) เมื่อเรียกใช้งานด้วยรหัสลับผู้ดูแลระบบ'
      );
    }
    tenantId = queryTenantId;
  } else {
    return errorResponse(
      403,
      'FORBIDDEN',
      'ไม่สามารถตรวจสอบโควตาแพ็กเกจได้ กรุณาเข้าสู่ระบบก่อนใช้งาน'
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return errorResponse(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล Supabase (Service Role)'
    );
  }

  const { data: tenant, error: tenantErr } = await admin
    .from('tenants')
    .select('id, name, slug, plan_tier, updated_at')
    .eq('id', tenantId)
    .maybeSingle();

  if (tenantErr) {
    return errorResponse(
      500,
      'TENANT_QUERY_FAILED',
      'ไม่สามารถดึงข้อมูลแพ็กเกจของพื้นที่ทำงานได้ในขณะนี้'
    );
  }

  if (!tenant) {
    return errorResponse(
      404,
      'TENANT_NOT_FOUND',
      'ไม่พบข้อมูลพื้นที่ทำงาน (Workspace) ที่ต้องการตรวจสอบ'
    );
  }

  const { count: seatCount, error: seatErr } = await admin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId);

  if (seatErr) {
    return errorResponse(
      500,
      'SEAT_QUERY_FAILED',
      'ไม่สามารถนับจำนวนผู้ใช้งานในพื้นที่ทำงานได้ในขณะนี้'
    );
  }

  const todayStartIso = startOfBangkokTodayUtcIso();
  const { data: usageRows, error: usageErr } = await admin
    .from('api_usage')
    .select('route, count')
    .eq('tenant_id', tenantId)
    .gte('bucket_start', todayStartIso);

  if (usageErr) {
    return errorResponse(
      500,
      'USAGE_QUERY_FAILED',
      'ไม่สามารถดึงสถิติการใช้งาน AI ประจำวันได้ในขณะนี้'
    );
  }

  let todayAiCalls = 0;
  let todayAudioCalls = 0;
  for (const row of usageRows ?? []) {
    const route = typeof row.route === 'string' ? row.route : '';
    const count = typeof row.count === 'number' && Number.isFinite(row.count) ? row.count : 0;
    if (route === 'admin-plan-get') continue;
    todayAiCalls += count;
    if (route.includes('audio') || route.includes('transcribe')) {
      todayAudioCalls += count;
    }
  }

  const planTier: PlanTier = isPlanTier(tenant.plan_tier)
    ? tenant.plan_tier
    : 'solo';
  const limits = getPlanLimits(planTier);
  const activeSeats = typeof seatCount === 'number' ? seatCount : 0;

  return NextResponse.json({
    ok: true,
    tenantId: tenant.id,
    tenantName: tenant.name,
    planTier,
    limits,
    activeSeats,
    todayAiCalls,
    todayAudioCalls,
    seatQuotaExceeded: activeSeats > limits.maxSeats,
    aiQuotaExceeded: todayAiCalls >= limits.dailyAiLimit,
    updatedAt: tenant.updated_at,
    summary: `แพ็กเกจ ${limits.label} · ใช้งานแล้ว ${activeSeats}/${limits.maxSeats} ที่นั่ง · AI วันนี้ ${todayAiCalls}/${limits.dailyAiLimit} ครั้ง`,
  });
}

interface UpgradePlanBody {
  tenantId?: unknown;
  planTier?: unknown;
  paymentRef?: unknown;
  note?: unknown;
}

export async function POST(req: NextRequest) {
  // Strictly operator-only: never trust client-supplied planTier or user session cookies
  if (!hasValidSecret(req.headers)) {
    return errorResponse(
      401,
      'UNAUTHORIZED',
      'เฉพาะผู้ดูแลระบบ (Operator) ที่ยืนยันรหัสลับถูกต้องเท่านั้นที่สามารถอัปเกรดแพ็กเกจได้'
    );
  }

  let body: UpgradePlanBody;
  try {
    body = (await req.json()) as UpgradePlanBody;
  } catch {
    return errorResponse(
      400,
      'BAD_JSON',
      'รูปแบบข้อมูล JSON ไม่ถูกต้อง กรุณาตรวจสอบคำขออีกครั้ง'
    );
  }

  const tenantId =
    typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
  if (!tenantId || !UUID_RE.test(tenantId)) {
    return errorResponse(
      400,
      'INVALID_TENANT_ID',
      'รหัสพื้นที่ทำงาน (tenantId) ไม่ถูกต้อง กรุณาระบุรูปแบบ UUID'
    );
  }

  if (!isPlanTier(body.planTier)) {
    return errorResponse(
      400,
      'INVALID_PLAN_TIER',
      'ระดับแพ็กเกจ (planTier) ไม่ถูกต้อง ต้องเป็น solo, pro_team, executive หรือ corporate เท่านั้น'
    );
  }

  const nextPlanTier: PlanTier = body.planTier;
  const paymentRef =
    typeof body.paymentRef === 'string' ? body.paymentRef.trim().slice(0, 120) : null;
  const note =
    typeof body.note === 'string' ? body.note.trim().slice(0, 300) : null;

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return errorResponse(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล Supabase (Service Role)'
    );
  }

  const { data: existing, error: fetchErr } = await admin
    .from('tenants')
    .select('id, name, plan_tier')
    .eq('id', tenantId)
    .maybeSingle();

  if (fetchErr) {
    return errorResponse(
      500,
      'TENANT_QUERY_FAILED',
      'ไม่สามารถตรวจสอบข้อมูลพื้นที่ทำงานก่อนอัปเกรดได้'
    );
  }

  if (!existing) {
    return errorResponse(
      404,
      'TENANT_NOT_FOUND',
      'ไม่พบพื้นที่ทำงาน (Workspace) ตาม tenantId ที่ระบุ'
    );
  }

  const previousPlanTier: PlanTier = isPlanTier(existing.plan_tier)
    ? existing.plan_tier
    : 'solo';

  const { data: updated, error: updateErr } = await admin
    .from('tenants')
    .update({ plan_tier: nextPlanTier })
    .eq('id', tenantId)
    .select('id, name, plan_tier, updated_at')
    .single();

  if (updateErr || !updated) {
    return errorResponse(
      500,
      'PLAN_UPDATE_FAILED',
      'ไม่สามารถบันทึกการอัปเกรดแพ็กเกจลงฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง'
    );
  }

  const limits = getPlanLimits(nextPlanTier);

  // Best-effort immutable audit log entry for manual PromptPay/bank transfer upgrade
  try {
    await admin.from('audit_logs').insert({
      tenant_id: tenantId,
      actor_id: null,
      action: 'plan_tier.upgraded',
      entity: 'tenants',
      entity_id: tenantId,
      detail: {
        previousPlanTier,
        newPlanTier: nextPlanTier,
        paymentRef,
        note,
        method: 'manual_promptpay_operator',
      },
    });
  } catch {
    // Do not fail an already committed upgrade if audit logging hiccups
  }

  return NextResponse.json({
    ok: true,
    tenantId: updated.id,
    tenantName: updated.name,
    previousPlanTier,
    planTier: nextPlanTier,
    limits,
    updatedAt: updated.updated_at,
    summary: `อัปเกรดแพ็กเกจของ ${updated.name} เป็น ${limits.label} (${limits.maxSeats} ที่นั่ง · AI ${limits.dailyAiLimit} ครั้ง/วัน) เรียบร้อยแล้ว`,
  });
}
