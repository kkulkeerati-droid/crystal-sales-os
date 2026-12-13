import { NextRequest, NextResponse } from 'next/server';
import { sanitizePayload, validateAppsScriptUrl } from '@/lib/v4/netSafety';
import { guardApiRequest } from '@/lib/server/guard';

export const runtime = 'nodejs';
export const maxDuration = 30;

const TIMEOUT_MS = 12_000;

interface SyncBody {
  webhookUrl?: string;
  action?: 'push' | 'pull';
  deals?: unknown[];
  meetings?: unknown[];
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'a5-sheets-sync',
    limit: 20,
    windowSec: 60,
    allowByok: false,
  });
  if (!guard.ok) return guard.response;

  let body: SyncBody;
  try {
    body = (await req.json()) as SyncBody;
  } catch {
    const msg = 'รูปแบบข้อมูล JSON ไม่ถูกต้อง';
    return NextResponse.json({ ok: false, code: 'BAD_JSON', error: msg, message: msg }, { status: 400 });
  }

  const target = validateAppsScriptUrl(body.webhookUrl ?? process.env.A5_SHEETS_WEBHOOK_URL);
  if (!target.ok) {
    const msg =
      'กรุณาระบุ Google Apps Script Web App URL ที่ถูกต้อง (ขึ้นต้นด้วย https://script.google.com/...)';
    return NextResponse.json(
      { ok: false, code: 'INVALID_WEBHOOK_URL', error: target.error, message: msg },
      { status: 400 }
    );
  }

  const action = body.action === 'pull' ? 'pull' : 'push';
  const deals = Array.isArray(body.deals) ? body.deals.slice(0, 500) : [];
  const meetings = Array.isArray(body.meetings) ? body.meetings.slice(0, 500) : [];

  const payload =
    action === 'push'
      ? {
          action,
          deals: sanitizePayload(deals),
          meetings: sanitizePayload(meetings),
          sentAt: new Date().toISOString(),
        }
      : { action, sentAt: new Date().toISOString() };

  try {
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
          const msg = 'ปลายทาง Redirect ของ Apps Script ไม่อยู่ในโดเมนที่อนุญาต';
          return NextResponse.json(
            { ok: false, code: 'BLOCKED_REDIRECT', error: msg, message: msg },
            { status: 502 }
          );
        }
        url = next.url;
        continue;
      }
      break;
    }

    if (!res || !res.ok) {
      const msg = `Google Apps Script ตอบกลับผิดพลาด (HTTP ${res?.status ?? 'no response'})`;
      return NextResponse.json(
        { ok: false, code: 'APPS_SCRIPT_ERROR', error: msg, message: msg },
        { status: 502 }
      );
    }

    const text = (await res.text()).slice(0, 200_000);
    let remote: unknown = null;
    try {
      remote = JSON.parse(text);
    } catch {
      remote = { raw: text.slice(0, 500) };
    }

    const sanitizedRemote =
      remote && typeof remote === 'object' ? sanitizePayload(remote) : null;

    return NextResponse.json({
      ok: true,
      action,
      pushed:
        action === 'push'
          ? { deals: deals.length, meetings: meetings.length }
          : undefined,
      remote: sanitizedRemote,
      summary:
        action === 'push'
          ? `ส่งข้อมูลขึ้น Google Sheets สำเร็จ (${deals.length} ดีล · ${meetings.length} บันทึกประชุม)`
          : 'ดึงข้อมูลล่าสุดจาก Google Sheets เรียบร้อยแล้ว',
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      const msg = 'Google Apps Script ใช้เวลาตอบกลับนานเกิน 12 วินาที กรุณาลองใหม่อีกครั้ง';
      return NextResponse.json(
        { ok: false, code: 'APPS_SCRIPT_TIMEOUT', error: msg, message: msg },
        { status: 504 }
      );
    }
    const msg = 'ไม่สามารถเชื่อมต่อ Google Apps Script ได้ กรุณาตรวจสิทธิ์การ Deploy (Anyone)';
    return NextResponse.json(
      { ok: false, code: 'APPS_SCRIPT_UNREACHABLE', error: msg, message: msg },
      { status: 502 }
    );
  }
}
