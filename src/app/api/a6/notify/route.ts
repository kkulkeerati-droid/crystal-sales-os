import { NextRequest, NextResponse } from 'next/server';
import { buildFollowUpAlerts } from '@/lib/v3/followUp';
import type { Deal } from '@/lib/types';

export const runtime = 'nodejs';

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
  const rows = overdue.slice(0, MAX_LINES).map(
    (a, i) => `${i + 1}. ${line(a.company)} (${line(a.owner)}) - ${a.daysLate}d late`
  );
  const more = overdue.length > MAX_LINES ? `\n+${overdue.length - MAX_LINES} more` : '';
  return `Sale AITeamMate A6: ${overdue.length} overdue follow-up(s)\n${rows.join('\n')}${more}`;
}

export async function POST(req: NextRequest) {
  let body: NotifyBody;
  try {
    body = (await req.json()) as NotifyBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }
  if (!Array.isArray(body.deals)) {
    return NextResponse.json({ ok: false, error: 'deals array is required' }, { status: 400 });
  }
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? '')
    ? (body.today as string)
    : new Date().toISOString().slice(0, 10);

  const alerts = buildFollowUpAlerts(body.deals.slice(0, 2000), today);
  const overdue = alerts.filter((a) => a.bucket === 'overdue');
  const message = buildMessage(alerts);

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const to = body.to?.trim() || process.env.LINE_DEFAULT_TO?.trim();
  const dryRun = body.dryRun === true || !token || !to;

  if (overdue.length === 0) {
    return NextResponse.json({ ok: true, sent: false, dryRun, overdueCount: 0, message: null });
  }

  if (dryRun) {
    return NextResponse.json({
      ok: true,
      sent: false,
      dryRun: true,
      reason: !token ? 'LINE_CHANNEL_ACCESS_TOKEN not set' : !to ? 'No LINE recipient (to) provided' : 'dryRun requested',
      overdueCount: overdue.length,
      message,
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
      return NextResponse.json({ ok: false, error: `LINE API returned ${res.status}` }, { status: 502 });
    }
    return NextResponse.json({ ok: true, sent: true, dryRun: false, overdueCount: overdue.length, message });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not reach LINE API' }, { status: 502 });
  }
}
