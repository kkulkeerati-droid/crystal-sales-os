import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { guardApiRequest } from '@/lib/server/guard';
import { runServerChat, type ServerChatMessage } from '@/lib/server/providers';

interface AiChatBody {
  messages?: ServerChatMessage[];
  model?: string;
  temperature?: number;
  max_tokens?: number;
  baseUrl?: string;
}

export async function handleAiChatPost(req: NextRequest): Promise<NextResponse> {
  const guard = await guardApiRequest(req, {
    route: 'ai-chat',
    limit: 30,
    windowSec: 60,
    allowByok: true,
  });
  if (!guard.ok) return guard.response;

  let body: AiChatBody;
  try {
    body = (await req.json()) as AiChatBody;
  } catch {
    const msg = 'รูปแบบคำขอ JSON ไม่ถูกต้อง กรุณาตรวจสอบข้อมูลที่ส่งมาอีกครั้ง';
    return NextResponse.json({ ok: false, error: msg, message: msg }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    const msg = 'ไม่พบข้อความสนทนา (messages) สำหรับส่งให้ AI ประมวลผล';
    return NextResponse.json({ ok: false, error: msg, message: msg }, { status: 400 });
  }

  const byokKey =
    guard.kind === 'byok'
      ? guard.byokKey
      : (req.headers.get('x-kie-api-key') || req.headers.get('x-user-api-key') || '').trim() ||
        undefined;

  const result = await runServerChat({
    messages: body.messages.slice(0, 40),
    model: body.model,
    temperature: body.temperature,
    maxTokens: body.max_tokens,
    useServerKeys: guard.useServerKeys,
    byokKey,
    byokBaseUrl: body.baseUrl ?? req.headers.get('x-kie-base-url'),
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, error: result.error, message: result.error },
      { status: result.status }
    );
  }

  return NextResponse.json({
    ok: true,
    mode: 'live',
    provider: result.provider,
    model: result.model,
    content: result.content,
  });
}
