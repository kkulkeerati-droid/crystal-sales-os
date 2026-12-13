import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { hasValidSecret } from '@/lib/v4/apiGuard';

export const runtime = 'nodejs';
export const maxDuration = 60;

const LINE_PUSH_URL = 'https://api.line.me/v2/bot/message/push';
const MAX_LINES_PER_DIGEST = 10;

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  plan_tier: string;
  settings: Record<string, unknown> | null;
}

interface OverdueDealRow {
  id: string;
  company: string;
  contact_name: string | null;
  stage: string;
  temp: string;
  value_thb: number | string | null;
  next_follow_up_date: string | null;
  owner_id: string | null;
}

interface TenantCronResult {
  tenantId: string;
  tenantName: string;
  overdueCount: number;
  sent: boolean;
  dryRun: boolean;
  reason?: string;
  error?: string;
  preview?: string;
}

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

function constantTimeEquals(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr);
  const b = Buffer.from(bStr);
  return a.length === b.length && timingSafeEqual(a, b);
}

function isAuthorizedCron(req: NextRequest): boolean {
  if (hasValidSecret(req.headers)) return true;

  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) return false;

  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  if (!token) return false;

  return constantTimeEquals(token, cronSecret);
}

function bangkokTodayIso(now: Date = new Date()): string {
  const offsetMs = 7 * 60 * 60 * 1000;
  const bkk = new Date(now.getTime() + offsetMs);
  return bkk.toISOString().slice(0, 10);
}

function diffDaysBetweenIso(olderIso: string, todayIso: string): number {
  const olderMs = Date.parse(`${olderIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(olderMs) || !Number.isFinite(todayMs)) return 0;
  return Math.max(1, Math.round((todayMs - olderMs) / 86_400_000));
}

function sanitizeLine(text: string, maxLen = 80): string {
  return text.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function formatThbCompact(value: number | string | null): string {
  const num = typeof value === 'number' ? value : Number(value ?? 0);
  const safe = Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
  return `฿${new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 }).format(safe)}`;
}

function buildTenantDigest(
  tenantName: string,
  todayIso: string,
  deals: OverdueDealRow[],
  ownerNameMap: Map<string, string>
): string {
  const lines = deals.slice(0, MAX_LINES_PER_DIGEST).map((deal, idx) => {
    const company = sanitizeLine(deal.company || 'ไม่ระบุบริษัท', 60);
    const contact = deal.contact_name
      ? ` (${sanitizeLine(deal.contact_name, 30)})`
      : '';
    const owner =
      (deal.owner_id ? ownerNameMap.get(deal.owner_id) : undefined) ||
      'ไม่ระบุผู้ดูแล';
    const daysLate = deal.next_follow_up_date
      ? diffDaysBetweenIso(deal.next_follow_up_date, todayIso)
      : 1;
    const val = formatThbCompact(deal.value_thb);
    return `${idx + 1}. ${company}${contact} | ${val} | เกินกำหนด ${daysLate} วัน (${sanitizeLine(owner, 30)})`;
  });

  const overflow =
    deals.length > MAX_LINES_PER_DIGEST
      ? `\n+${deals.length - MAX_LINES_PER_DIGEST} รายการเพิ่มเติมในระบบ`
      : '';

  return [
    `Sale AITeamMate สรุปติดตามลูกค้าประจำวัน 09:00 น. (${todayIso})`,
    `พื้นที่ทำงาน: ${sanitizeLine(tenantName, 60)} — ดีลเกินกำหนด ${deals.length} รายการ`,
    ...lines,
  ].join('\n') + overflow;
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return errorResponse(
      401,
      'UNAUTHORIZED',
      'ไม่มีสิทธิ์เรียกใช้งาน Daily Follow-Up Cron กรุณายืนยันตัวตนด้วย CRON_SECRET หรือรหัสลับผู้ดูแลระบบ'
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

  const today = bangkokTodayIso();
  const forceDryRun = req.nextUrl.searchParams.get('dryRun') === '1';
  const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim() || '';
  const globalDefaultTo = process.env.LINE_DEFAULT_TO?.trim() || '';

  const { data: tenants, error: tenantsErr } = await admin
    .from('tenants')
    .select('id, name, slug, plan_tier, settings')
    .order('created_at', { ascending: true });

  if (tenantsErr) {
    return errorResponse(
      500,
      'TENANTS_QUERY_FAILED',
      'ไม่สามารถดึงรายชื่อพื้นที่ทำงานสำหรับตรวจสอบแจ้งเตือนประจำวันได้'
    );
  }

  const tenantList = (tenants ?? []) as TenantRow[];
  const results: TenantCronResult[] = [];
  let alertsSent = 0;

  for (const tenant of tenantList) {
    const { data: dealsData, error: dealsErr } = await admin
      .from('deals')
      .select(
        'id, company, contact_name, stage, temp, value_thb, next_follow_up_date, owner_id'
      )
      .eq('tenant_id', tenant.id)
      .not('stage', 'in', '("won","lost")')
      .not('next_follow_up_date', 'is', null)
      .lt('next_follow_up_date', today)
      .order('next_follow_up_date', { ascending: true })
      .limit(50);

    if (dealsErr) {
      results.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        overdueCount: 0,
        sent: false,
        dryRun: false,
        error: 'ไม่สามารถดึงรายการดีลเกินกำหนดของพื้นที่ทำงานนี้ได้',
      });
      continue;
    }

    const overdueDeals = (dealsData ?? []) as OverdueDealRow[];
    if (overdueDeals.length === 0) {
      results.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        overdueCount: 0,
        sent: false,
        dryRun: false,
        reason: 'ไม่มีดีลเกินกำหนดติดตาม',
      });
      continue;
    }

    const ownerIds = Array.from(
      new Set(
        overdueDeals
          .map((d) => d.owner_id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
      )
    );

    const ownerNameMap = new Map<string, string>();
    if (ownerIds.length > 0) {
      const { data: profiles } = await admin
        .from('profiles')
        .select('id, full_name')
        .in('id', ownerIds);
      for (const p of profiles ?? []) {
        if (typeof p.id === 'string' && typeof p.full_name === 'string') {
          ownerNameMap.set(p.id, p.full_name);
        }
      }
    }

    const digest = buildTenantDigest(
      tenant.name,
      today,
      overdueDeals,
      ownerNameMap
    );

    const settings =
      tenant.settings && typeof tenant.settings === 'object'
        ? tenant.settings
        : null;
    const tenantLineTo =
      settings && typeof settings.line_default_to === 'string'
        ? settings.line_default_to.trim()
        : '';
    const recipient = tenantLineTo || globalDefaultTo;

    if (forceDryRun || !lineToken || !recipient) {
      const reason = forceDryRun
        ? 'โหมดทดสอบ (Dry Run)'
        : !lineToken
        ? 'ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN บนเซิร์ฟเวอร์'
        : 'ยังไม่ได้กำหนดปลายทาง LINE (tenant.settings.line_default_to หรือ LINE_DEFAULT_TO)';
      results.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        overdueCount: overdueDeals.length,
        sent: false,
        dryRun: true,
        reason,
        preview: digest,
      });
      continue;
    }

    try {
      const res = await fetch(LINE_PUSH_URL, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${lineToken}`,
        },
        body: JSON.stringify({
          to: recipient,
          messages: [{ type: 'text', text: digest }],
        }),
      });

      if (!res.ok) {
        results.push({
          tenantId: tenant.id,
          tenantName: tenant.name,
          overdueCount: overdueDeals.length,
          sent: false,
          dryRun: false,
          error: `LINE Messaging API ตอบกลับผิดพลาด (HTTP ${res.status})`,
        });
        continue;
      }

      alertsSent += 1;
      results.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        overdueCount: overdueDeals.length,
        sent: true,
        dryRun: false,
      });
    } catch {
      results.push({
        tenantId: tenant.id,
        tenantName: tenant.name,
        overdueCount: overdueDeals.length,
        sent: false,
        dryRun: false,
        error: 'ไม่สามารถเชื่อมต่อ LINE Messaging API ได้ในขณะนี้',
      });
    }
  }

  return NextResponse.json({
    ok: true,
    date: today,
    tenantsChecked: tenantList.length,
    alertsSent,
    results,
    summary: `ตรวจสอบ ${tenantList.length} Workspace เรียบร้อย ส่งแจ้งเตือน LINE แล้ว ${alertsSent} รายการ`,
  });
}
