import { NextRequest, NextResponse } from 'next/server';
import { buildFollowUpAlerts } from '@/lib/v3/followUp';
import type { Deal } from '@/lib/types';
import { clientIp, hasValidSecret, rateLimit } from '@/lib/v4/apiGuard';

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

function allowedRecipients(): string[] {
  const list = (process.env.LINE_ALLOWED_TO ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const def = process.env.LINE_DEFAULT_TO?.trim();
  if (def) list.push(def);
  return list;
}

export async function POST(req: NextRequest) {
  if (!rateLimit('a6-notify', clientIp(req.headers), 20)) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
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
  const secretConfigured = Boolean(process.env.AITEAMMATE_API_SECRET?.trim());
  const authorized = hasValidSecret(req.headers);
  if (secretConfigured && !authorized) {
    return NextResponse.json({ ok: false, error: 'Missing or invalid x-aiteammate-secret' }, { status: 401 });
  }
  const allowed = allowedRecipients();
  const requested = body.to?.trim();
  if (requested && !allowed.includes(requested)) {
    return NextResponse.json({ ok: false, error: 'Recipient is not in the allowlist' }, { status: 403 });
  }
  const to = requested || process.env.LINE_DEFAULT_TO?.trim() || allowed[0];
  const dryRun = body.dryRun === true || !token || !to;
  // Live pushes with a LINE token require a configured shared secret.
  if (!dryRun && !secretConfigured) {
    return NextResponse.json(
      { ok: false, error: 'AITEAMMATE_API_SECRET must be configured for live LINE pushes' },
      { status: 403 }
    );
  }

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
