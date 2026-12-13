import { createHmac } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { NextRequest, NextResponse } from 'next/server';
import { guardApiRequest } from '@/lib/server/guard';
import {
  isBlockedAddress,
  sanitizePayload,
  validatePublicHttpsUrl,
} from '@/lib/v4/netSafety';

export const runtime = 'nodejs';
export const maxDuration = 30;

const TIMEOUT_MS = 10_000;

interface CrmWebhookBody {
  webhookUrl?: string;
  signingSecret?: string;
  event?: string;
  deals?: unknown[];
  meetings?: unknown[];
}

async function assertPublicHost(hostname: string): Promise<void> {
  let addrs: Array<{ address: string }>;
  try {
    addrs = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('DNS_LOOKUP_FAILED');
  }
  if (addrs.length === 0 || addrs.some((a) => isBlockedAddress(a.address))) {
    throw new Error('BLOCKED_HOST');
  }
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRequest(req, {
    route: 'a5-crm-webhook',
    limit: 20,
    windowSec: 60,
    allowByok: false,
  });
  if (!guard.ok) return guard.response;

  let body: CrmWebhookBody;
  try {
    body = (await req.json()) as CrmWebhookBody;
  } catch {
    const msg = 'รูปแบบข้อมูล JSON ไม่ถูกต้อง';
    return NextResponse.json(
      { ok: false, code: 'BAD_JSON', error: msg, message: msg },
      { status: 400 }
    );
  }

  const target = validatePublicHttpsUrl(body.webhookUrl);
  if (!target.ok) {
    const msg =
      'กรุณาระบุ HTTPS Webhook URL ที่ถูกต้องและเป็นปลายทางสาธารณะ (เช่น Make.com, Zapier หรือ n8n)';
    return NextResponse.json(
      { ok: false, code: 'INVALID_WEBHOOK_URL', error: target.error, message: msg },
      { status: 400 }
    );
  }

  try {
    await assertPublicHost(target.url.hostname);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'BLOCKED_HOST';
    if (code === 'DNS_LOOKUP_FAILED') {
      const msg = 'ไม่สามารถตรวจสอบโดเมนของ Webhook URL ได้ กรุณาตรวจสอบ URL อีกครั้ง';
      return NextResponse.json(
        { ok: false, code: 'DNS_LOOKUP_FAILED', error: msg, message: msg },
        { status: 400 }
      );
    }
    const msg = 'ไม่อนุญาตให้ส่ง Webhook ไปยัง IP ภายในเครือข่าย, loopback หรือ metadata address';
    return NextResponse.json(
      {
        ok: false,
        code: 'BLOCKED_HOST',
        error: 'Private, loopback and metadata addresses are blocked',
        message: msg,
      },
      { status: 400 }
    );
  }

  const eventName =
    typeof body.event === 'string' && body.event.trim()
      ? body.event.trim().slice(0, 80)
      : 'deal.synced';
  const deals = Array.isArray(body.deals) ? body.deals.slice(0, 100) : [];
  const meetings = Array.isArray(body.meetings) ? body.meetings.slice(0, 50) : [];
  const sentAt = new Date().toISOString();

  const payload = {
    event: eventName,
    source: 'sale-aiteammate-v5',
    sentAt,
    deals: sanitizePayload(deals),
    meetings: sanitizePayload(meetings),
  };

  const bodyStr = JSON.stringify(payload);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'SaleAITeamMate-Webhook/5.0',
  };

  const signingSecret = typeof body.signingSecret === 'string' ? body.signingSecret.trim() : '';
  if (signingSecret) {
    const signature = createHmac('sha256', signingSecret).update(bodyStr, 'utf8').digest('hex');
    headers['x-aiteammate-signature'] = `sha256=${signature}`;
  }

  try {
    const upstream = await fetch(target.url, {
      method: 'POST',
      headers,
      body: bodyStr,
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!upstream.ok) {
      const msg = `ปลายทาง CRM Webhook ตอบกลับผิดพลาด (HTTP ${upstream.status}) กรุณาตรวจสอบ Scenario ใน Make/Zapier/n8n`;
      return NextResponse.json(
        {
          ok: false,
          code: 'WEBHOOK_UPSTREAM_ERROR',
          error: `Upstream webhook responded with HTTP ${upstream.status}`,
          message: msg,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      status: upstream.status,
      summary: 'ส่งข้อมูลไปยัง CRM Webhook (Make/Zapier/n8n) สำเร็จแล้ว',
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      const msg = 'ปลายทาง CRM Webhook ไม่ตอบกลับภายใน 10 วินาที กรุณาลองใหม่อีกครั้ง';
      return NextResponse.json(
        {
          ok: false,
          code: 'WEBHOOK_TIMEOUT',
          error: 'Webhook request timed out after 10s',
          message: msg,
        },
        { status: 504 }
      );
    }
    const msg =
      'ไม่สามารถส่งข้อมูลไปยัง CRM Webhook ได้ (ปลายทางอาจไม่รองรับ HTTPS, มีการ Redirect หรือเชื่อมต่อไม่ได้)';
    return NextResponse.json(
      {
        ok: false,
        code: 'WEBHOOK_UNREACHABLE',
        error: err instanceof Error ? err.message : 'Webhook delivery failed',
        message: msg,
      },
      { status: 502 }
    );
  }
}
