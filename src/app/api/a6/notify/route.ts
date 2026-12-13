import { NextRequest, NextResponse } from 'next/server';
import { buildFollowUpAlerts } from '@/lib/v3/followUp';
import type { Deal } from '@/lib/types';
import { guardApiRequest } from '@/lib/server/guard';

export const runtime = 'nodejs';
export const maxDuration = 30;

const LINE_PUSH_URL = 'https://api.line.me/v2/bot/message/push';
const MAX_LINES = 10;

interface NotifyBody {
  deals?: Deal[];
  to?: string;
  today?: string;
  dryRun?: boolean;
}

function line(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').slice(0, 120);
}

function buildMessage(alerts: ReturnType<typeof buildFollowUpAlerts>): string {
  const overdue = alerts.filter((a) => a.bucket === 'overdue');
  const rows = overdue
    .slice(0, MAX_LINES)
    .map((a, i) => `${i + 1}. ${line(a.company)} (${line(a.owner)}) - เกินกำหนด ${a.daysLate} วัน`);
  const more = overdue.length > MAX_LINES ? `\n+${overdue.length - MAX_LINES} รายการเพิ่มเติม` : '';
  return `Sale AITeamMate A6: แจ้งเตือนดีลเกินกำหนดติดตาม ${overdue.length} รายการ\n${rows.join('\n')}${more}`;
}

function allowedRecipients(): string[] {
  const list = (process.env.LINE_ALLOWED_TO ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const def = process.env.LINE_DEFAULT_TO?.trim();
  if (def && !list.includes(def)) list.push(def);
  return list;
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'a6-notify',
    limit: 20,
    windowSec: 60,
    allowByok: false,
  });
  if (!guard.ok) return guard.response;

  let body: NotifyBody;
  try {
    body = (await req.json()) as NotifyBody;
  } catch {
    const msg = 'รูปแบบข้อมูล JSON ไม่ถูกต้อง';
    return NextResponse.json({ ok: false, code: 'BAD_JSON', error: msg, message: msg }, { status: 400 });
  }

  if (!Array.isArray(body.deals)) {
    const msg = 'ไม่พบรายการดีล (deals) สำหรับตรวจสอบแจ้งเตือน';
    return NextResponse.json({ ok: false, code: 'MISSING_DEALS', error: msg, message: msg }, { status: 400 });
  }

  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? '')
    ? (body.today as string)
    : new Date().toISOString().slice(0, 10);

  const alerts = buildFollowUpAlerts(body.deals.slice(0, 2000), today);
  const overdue = alerts.filter((a) => a.bucket === 'overdue');
  const message = buildMessage(alerts);

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const allowed = allowedRecipients();
  const requested = body.to?.trim();
  if (requested && allowed.length > 0 && !allowed.includes(requested)) {
    const msg = 'รหัสผู้รับ LINE (to) ไม่อยู่ในรายการที่อนุญาต (LINE_ALLOWED_TO)';
    return NextResponse.json({ ok: false, code: 'RECIPIENT_NOT_ALLOWED', error: msg, message: msg }, { status: 403 });
  }
  const to = requested || process.env.LINE_DEFAULT_TO?.trim() || allowed[0];
  const dryRun = body.dryRun === true || !token || !to;

  if (overdue.length === 0) {
    return NextResponse.json({
      ok: true,
      sent: false,
      dryRun,
      overdueCount: 0,
      message: null,
      summary: 'ไม่มีดีลเกินกำหนดติดตามในวันนี้',
    });
  }

  if (dryRun) {
    const reason = !token
      ? 'ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN บนเซิร์ฟเวอร์'
      : !to
      ? 'ยังไม่ได้กำหนด LINE_DEFAULT_TO (User ID / Group ID ปลายทาง)'
      : 'ทดสอบแสดงตัวอย่างข้อความ (Dry Run)';
    return NextResponse.json({
      ok: true,
      sent: false,
      dryRun: true,
      reason,
      overdueCount: overdue.length,
      message,
      summary: `${reason} — พบดีลเกินกำหนด ${overdue.length} รายการ`,
    });
  }

  try {
    const res = await fetch(LINE_PUSH_URL, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to, messages: [{ type: 'text', text: message }] }),
    });
    if (!res.ok) {
      const msg = `LINE Messaging API ตอบกลับผิดพลาด (HTTP ${res.status})`;
      return NextResponse.json({ ok: false, code: 'LINE_API_ERROR', error: msg, message: msg }, { status: 502 });
    }
    return NextResponse.json({
      ok: true,
      sent: true,
      dryRun: false,
      overdueCount: overdue.length,
      message,
      summary: `ส่งแจ้งเตือนดีลเกินกำหนด ${overdue.length} รายการเข้า LINE เรียบร้อยแล้ว`,
    });
  } catch {
    const msg = 'ไม่สามารถเชื่อมต่อ LINE Messaging API ได้ในขณะนี้';
    return NextResponse.json({ ok: false, code: 'LINE_UNREACHABLE', error: msg, message: msg }, { status: 502 });
  }
}
