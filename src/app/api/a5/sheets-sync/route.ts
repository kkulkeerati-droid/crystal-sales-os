import { NextRequest, NextResponse } from 'next/server';
import { sanitizePayload, validateAppsScriptUrl } from '@/lib/v4/netSafety';

export const runtime = 'nodejs';

const TIMEOUT_MS = 10000;

interface SyncBody {
  webhookUrl?: string;
  action?: 'push' | 'pull';
  deals?: unknown[];
  meetings?: unknown[];
}

export async function POST(req: NextRequest) {
  let body: SyncBody;
  try {
    body = (await req.json()) as SyncBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const target = validateAppsScriptUrl(body.webhookUrl ?? process.env.A5_SHEETS_WEBHOOK_URL);
  if (!target.ok) {
    return NextResponse.json({ ok: false, error: target.error }, { status: 400 });
  }

  const action = body.action === 'pull' ? 'pull' : 'push';
  const payload =
    action === 'push'
      ? {
          action,
          deals: sanitizePayload(Array.isArray(body.deals) ? body.deals : []),
          meetings: sanitizePayload(Array.isArray(body.meetings) ? body.meetings : []),
          sentAt: new Date().toISOString(),
        }
      : { action, sentAt: new Date().toISOString() };

  try {
    // Apps Script web apps answer POST with a 302 to script.googleusercontent.com;
    // follow manually so every hop stays on an allowed Google host.
    let url = target.url;
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      const first = hop === 0;
      res = await fetch(url, {
        method: first ? 'POST' : 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: first ? { 'Content-Type': 'text/plain;charset=utf-8' } : undefined,
        body: first ? JSON.stringify(payload) : undefined,
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        const next = loc ? validateAppsScriptUrl(new URL(loc, url).toString()) : null;
        if (!next || !next.ok) {
          return NextResponse.json({ ok: false, error: 'Blocked redirect target' }, { status: 502 });
        }
        url = next.url;
        continue;
      }
      break;
    }
    if (!res || !res.ok) {
      return NextResponse.json({ ok: false, error: `Apps Script returned ${res?.status ?? 'no response'}` }, { status: 502 });
    }
    const text = (await res.text()).slice(0, 200_000);
    let remote: unknown = null;
    try {
      remote = JSON.parse(text);
    } catch {
      remote = { raw: text.slice(0, 500) };
    }
    return NextResponse.json({
      ok: true,
      action,
      pushed: action === 'push' ? { deals: (payload.deals as unknown[]).length, meetings: (payload.meetings as unknown[]).length } : undefined,
      remote: action === 'pull' ? sanitizePayload(remote) : remote && typeof remote === 'object' ? sanitizePayload(remote) : null,
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return NextResponse.json({ ok: false, error: 'Apps Script request timed out' }, { status: 504 });
    }
    return NextResponse.json({ ok: false, error: 'Could not reach Apps Script' }, { status: 502 });
  }
}
