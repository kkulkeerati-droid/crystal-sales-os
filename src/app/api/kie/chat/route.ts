import { NextRequest, NextResponse } from 'next/server';
import { resolveTrustedUpstreamUrl } from '@/lib/upstreamUrl';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface KieChatRequestBody {
  messages?: ChatMessage[];
  model?: string;
  temperature?: number;
  max_tokens?: number;
  baseUrl?: string;
}

export async function POST(req: NextRequest) {
  let body: KieChatRequestBody;
  try {
    body = (await req.json()) as KieChatRequestBody;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'รูปแบบคำขอ JSON ไม่ถูกต้อง กรุณาตรวจสอบข้อมูลที่ส่งมาอีกครั้ง',
      },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: 'ไม่พบข้อความสนทนา (messages) สำหรับส่งให้ AI ประมวลผล',
      },
      { status: 400 }
    );
  }

  const headerKey = req.headers.get('x-kie-api-key')?.trim();
  const apiKey = headerKey || process.env.KIE_API_KEY?.trim();

  const upstreamCheck = resolveTrustedUpstreamUrl(
    body.baseUrl ?? req.headers.get('x-kie-base-url'),
    { usingServerEnvKey: !headerKey }
  );
  if (!upstreamCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: upstreamCheck.code,
        error: upstreamCheck.error,
      },
      { status: upstreamCheck.status }
    );
  }

  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'ยังไม่ได้ตั้งค่า Kie.ai API Key กรุณากรอกคีย์ในเมนูตั้งค่า หรือสลับไปใช้โหมด Demo',
      },
      { status: 401 }
    );
  }

  const endpoint = `${upstreamCheck.baseUrl}/chat/completions`;

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: body.model?.trim() || 'gpt-4o-mini',
        messages: body.messages,
        temperature: typeof body.temperature === 'number' ? body.temperature : 0.6,
        max_tokens: typeof body.max_tokens === 'number' ? body.max_tokens : 900,
      }),
    });

    const rawText = await upstream.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = { raw: rawText };
    }

    if (!upstream.ok) {
      const upstreamError =
        typeof parsed.error === 'object' &&
        parsed.error !== null &&
        'message' in parsed.error
          ? String((parsed.error as { message?: unknown }).message)
          : `รหัสข้อผิดพลาด ${upstream.status}`;

      return NextResponse.json(
        {
          ok: false,
          error: `การเชื่อมต่อ Kie.ai ไม่สำเร็จ: ${upstreamError}`,
          status: upstream.status,
        },
        { status: upstream.status }
      );
    }

    const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
    const firstMessage =
      choices[0] &&
      typeof choices[0] === 'object' &&
      'message' in choices[0] &&
      typeof (choices[0] as { message?: { content?: unknown } }).message
        ?.content === 'string'
        ? (choices[0] as { message: { content: string } }).message.content
        : '';

    return NextResponse.json({
      ok: true,
      mode: 'live',
      content: firstMessage,
      data: parsed,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unknown network error';
    return NextResponse.json(
      {
        ok: false,
        error: `ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Kie.ai ได้ในขณะนี้ (${detail})`,
      },
      { status: 502 }
    );
  }
}
