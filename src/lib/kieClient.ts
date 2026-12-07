import type { AiMode, KieSettings } from './types';

export interface KieChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface KieConnectionResult {
  ok: boolean;
  verified: boolean;
  mode: 'live' | 'demo';
  aiSource: AiMode;
  message: string;
}

export interface KieChatResult {
  ok: boolean;
  mode: 'live' | 'demo';
  aiSource: AiMode;
  content: string;
  error?: string;
}

const DEFAULT_KIE_BASE_URL = 'https://api.kie.ai/v1';

export function resolveAiMode(
  settings: Pick<KieSettings, 'apiKey'> & Partial<Pick<KieSettings, 'tier'>>,
  verified = true
): AiMode {
  const hasKey = Boolean(settings.apiKey?.trim());
  const activeTier = settings.tier ?? 'byok';
  if (hasKey && activeTier !== 'demo' && verified) {
    return 'kie-ai';
  }
  return 'smart-template';
}

function redactSecret(text: string, secret: string): string {
  if (!text || !secret || secret.length < 4) return text;
  return text.split(secret).join('[REDACTED]');
}

function normalizeBaseUrl(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_KIE_BASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return DEFAULT_KIE_BASE_URL;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return DEFAULT_KIE_BASE_URL;
  }
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

function extractAssistantText(payload: Record<string, unknown>): string {
  if (typeof payload.content === 'string' && payload.content.trim()) {
    return payload.content.trim();
  }
  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  const first = choices[0];
  if (
    first &&
    typeof first === 'object' &&
    'message' in first &&
    typeof (first as { message?: { content?: unknown } }).message?.content === 'string'
  ) {
    return (first as { message: { content: string } }).message.content.trim();
  }
  return '';
}

export async function sendKieChat(
  settings: KieSettings,
  messages: KieChatMessage[],
  maxTokens = 260
): Promise<KieChatResult> {
  const apiKey = settings.apiKey.trim();
  if (!apiKey || settings.tier === 'demo') {
    return {
      ok: false,
      mode: 'demo',
      aiSource: 'smart-template',
      content: '',
      error: 'กำลังทำงานในโหมด Smart Template',
    };
  }

  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  const model = settings.model.trim() || 'gpt-4o-mini';
  const isStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';

  // 1. Try Next.js server proxy /api/kie/chat first (skip on static export builds)
  if (!isStaticExport) {
    try {
      const proxyRes = await fetch('/api/kie/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-kie-api-key': apiKey,
        },
        body: JSON.stringify({
          model,
          baseUrl,
          messages,
          max_tokens: maxTokens,
        }),
      });

      if (
        proxyRes.status !== 404 &&
        proxyRes.status !== 405 &&
        isJsonResponse(proxyRes)
      ) {
        const data = (await proxyRes.json()) as Record<string, unknown>;
        if (proxyRes.ok && data.ok === true) {
          const text = extractAssistantText(data);
          if (text) {
            return {
              ok: true,
              mode: 'live',
              aiSource: 'kie-ai',
              content: text,
            };
          }
        }
        const rawErr =
          typeof data.error === 'string'
            ? data.error
            : `เชื่อมต่อ API ไม่สำเร็จ (${proxyRes.status})`;
        return {
          ok: false,
          mode: 'demo',
          aiSource: 'smart-template',
          content: '',
          error: redactSecret(rawErr, apiKey),
        };
      }
    } catch {
      // Fall through to direct browser BYOK attempt when server route is unavailable
    }
  }

  // 2. Static host fallback: attempt direct browser BYOK call to Kie.ai
  try {
    const directRes = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        max_tokens: maxTokens,
      }),
    });

    if (!isJsonResponse(directRes)) {
      return {
        ok: false,
        mode: 'demo',
        aiSource: 'smart-template',
        content: '',
        error:
          'บนเว็บ Static ไม่สามารถยิงคีย์ตรงได้เนื่องจาก CORS — ระบบสลับเป็น Smart Template ให้อัตโนมัติ หรือ deploy บน Vercel/Cloudflare เพื่อใช้คีย์จริง',
      };
    }

    const data = (await directRes.json()) as Record<string, unknown>;
    if (directRes.ok) {
      const text = extractAssistantText(data);
      if (text) {
        return {
          ok: true,
          mode: 'live',
          aiSource: 'kie-ai',
          content: text,
        };
      }
    }

    if (directRes.status === 401 || directRes.status === 403) {
      return {
        ok: false,
        mode: 'demo',
        aiSource: 'smart-template',
        content: '',
        error:
          'API Key ไม่ถูกต้องหรือหมดอายุ — ระบบสลับเป็น Smart Template ให้อัตโนมัติ',
      };
    }

    return {
      ok: false,
      mode: 'demo',
      aiSource: 'smart-template',
      content: '',
      error: `ไม่สามารถเรียกใช้งาน Kie.ai ได้ในขณะนี้ (${directRes.status}) — สลับเป็น Smart Template`,
    };
  } catch {
    return {
      ok: false,
      mode: 'demo',
      aiSource: 'smart-template',
      content: '',
      error:
        'บนเว็บ Static ไม่สามารถยิงคีย์ตรงได้เนื่องจาก CORS — ระบบสลับเป็น Smart Template ให้อัตโนมัติ หรือ deploy บน Vercel/Cloudflare เพื่อใช้คีย์จริง',
    };
  }
}

export async function testKieConnection(
  settings: KieSettings
): Promise<KieConnectionResult> {
  const apiKey = settings.apiKey.trim();

  let serverEngine = 'Crystal Sales OS';
  let serverHasEnvKey = false;
  let hasBackendApi = false;

  if (process.env.NEXT_PUBLIC_STATIC_EXPORT !== '1') {
    try {
      const healthRes = await fetch('/api/health');
      if (healthRes.ok && isJsonResponse(healthRes)) {
        const health = (await healthRes.json()) as {
          ok?: boolean;
          engine?: string;
          kieEnvConfigured?: boolean;
        };
        if (health.ok) {
          hasBackendApi = true;
          if (health.engine) serverEngine = health.engine;
          serverHasEnvKey = Boolean(health.kieEnvConfigured);
        }
      }
    } catch {
      // Running on static host without /api/health
    }
  }

  if (!apiKey || settings.tier === 'demo') {
    if (hasBackendApi && serverHasEnvKey && settings.tier !== 'demo') {
      return {
        ok: true,
        verified: true,
        mode: 'live',
        aiSource: 'kie-ai',
        message: `เชื่อมต่อพร้อมใช้งาน (${serverEngine}) — ใช้คีย์จาก Server Env`,
      };
    }
    return {
      ok: true,
      verified: false,
      mode: 'demo',
      aiSource: 'smart-template',
      message: hasBackendApi
        ? `ระบบพร้อมใช้งาน (${serverEngine}) — โหมด Smart Template`
        : 'ระบบพร้อมใช้งาน (Static Mode) — ใช้ Smart Template โดยไม่ต้องกรอกคีย์',
    };
  }

  const chatRes = await sendKieChat(
    settings,
    [{ role: 'user', content: 'ตอบสั้นๆ ว่า OK' }],
    12
  );

  if (chatRes.ok) {
    return {
      ok: true,
      verified: true,
      mode: 'live',
      aiSource: 'kie-ai',
      message: `ยืนยันคีย์ Kie.ai สำเร็จ (${settings.model}) — พร้อมใช้งาน AI (Kie.ai)`,
    };
  }

  return {
    ok: false,
    verified: false,
    mode: 'demo',
    aiSource: 'smart-template',
    message:
      redactSecret(chatRes.error || '', apiKey) ||
      'บนเว็บ Static ไม่สามารถยิงคีย์ตรงได้เนื่องจาก CORS — ระบบสลับเป็น Smart Template ให้อัตโนมัติ หรือ deploy บน Vercel/Cloudflare เพื่อใช้คีย์จริง',
  };
}
