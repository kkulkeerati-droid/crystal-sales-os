import type { AiMode, KieSettings } from './types';

export interface KieChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ServerHealthSnapshot {
  ok: boolean;
  engine: string;
  aiConfigured: boolean;
  whisperConfigured: boolean;
  supabaseConfigured: boolean;
  providers: {
    gemini: boolean;
    kie: boolean;
    openai: boolean;
  };
}

export interface KieConnectionResult {
  ok: boolean;
  verified: boolean;
  mode: 'live' | 'demo';
  aiSource: AiMode;
  provider?: string;
  message: string;
}

export interface KieChatResult {
  ok: boolean;
  mode: 'live' | 'demo';
  aiSource: AiMode;
  provider?: string;
  content: string;
  error?: string;
}

const DEFAULT_KIE_BASE_URL = 'https://api.kie.ai/v1';

let cachedHealth: ServerHealthSnapshot | null = null;
let healthPromise: Promise<ServerHealthSnapshot | null> | null = null;

export function resetServerHealthCacheForTests(): void {
  cachedHealth = null;
  healthPromise = null;
}

export async function fetchServerHealth(
  forceRefresh = false
): Promise<ServerHealthSnapshot | null> {
  if (process.env.NEXT_PUBLIC_STATIC_EXPORT === '1') return null;
  if (!forceRefresh && cachedHealth) return cachedHealth;
  if (!forceRefresh && healthPromise) return healthPromise;

  healthPromise = (async () => {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.toLowerCase().includes('application/json')) return null;
      const data = (await res.json()) as Partial<ServerHealthSnapshot> & {
        kieEnvConfigured?: boolean;
      };
      if (!data.ok) return null;
      const snap: ServerHealthSnapshot = {
        ok: true,
        engine: data.engine || 'Sale AITeamMate',
        aiConfigured: Boolean(data.aiConfigured ?? data.kieEnvConfigured),
        whisperConfigured: Boolean(data.whisperConfigured ?? data.kieEnvConfigured),
        supabaseConfigured: Boolean(data.supabaseConfigured),
        providers: {
          gemini: Boolean(data.providers?.gemini),
          kie: Boolean(data.providers?.kie),
          openai: Boolean(data.providers?.openai),
        },
      };
      cachedHealth = snap;
      return snap;
    } catch {
      return null;
    } finally {
      healthPromise = null;
    }
  })();

  return healthPromise;
}

export function resolveAiMode(
  settings: Pick<KieSettings, 'apiKey'> & Partial<Pick<KieSettings, 'tier'>>,
  verified = true,
  serverSessionReady = false
): AiMode {
  const activeTier = settings.tier ?? 'byok';
  if (activeTier === 'demo') return 'smart-template';
  if (serverSessionReady) return 'kie-ai';
  const hasKey = Boolean(settings.apiKey?.trim());
  if (hasKey && verified) {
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
  maxTokens = 450,
  options?: { allowServerSession?: boolean }
): Promise<KieChatResult> {
  const apiKey = settings.apiKey.trim();
  const isStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';

  if (settings.tier === 'demo') {
    return {
      ok: false,
      mode: 'demo',
      aiSource: 'smart-template',
      content: '',
      error: 'กำลังทำงานในโหมด Smart Template',
    };
  }

  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  const model = settings.model.trim() || 'gemini-3.1-flash-lite';
  const tryServerProxy = !isStaticExport && (Boolean(apiKey) || options?.allowServerSession !== false);

  // 1. Try Next.js server AI route (/api/ai/chat) — supports Authenticated Cloud Server Key (Gemini/Kie/OpenAI) & BYOK
  if (tryServerProxy) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) {
        headers['x-kie-api-key'] = apiKey;
      }

      const proxyRes = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          baseUrl: apiKey ? baseUrl : undefined,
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
              provider: typeof data.provider === 'string' ? data.provider : undefined,
              content: text,
            };
          }
        }
        const rawErr =
          typeof data.message === 'string'
            ? data.message
            : typeof data.error === 'string'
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

  if (!apiKey) {
    return {
      ok: false,
      mode: 'demo',
      aiSource: 'smart-template',
      content: '',
      error: 'กรุณาเข้าสู่ระบบเพื่อใช้ AI ของเซิร์ฟเวอร์ หรือกรอก API Key ในหน้าตั้งค่า',
    };
  }

  // 2. Static host fallback: direct browser BYOK call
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
          'บนเว็บ Static ไม่สามารถยิงคีย์ตรงได้เนื่องจาก CORS — ระบบสลับเป็น Smart Template ให้อัตโนมัติ',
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
          provider: 'byok',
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
      error: `ไม่สามารถเรียกใช้งาน AI ได้ในขณะนี้ (${directRes.status}) — สลับเป็น Smart Template`,
    };
  } catch {
    return {
      ok: false,
      mode: 'demo',
      aiSource: 'smart-template',
      content: '',
      error:
        'ไม่สามารถเชื่อมต่อ AI ตรงจากเบราว์เซอร์ได้ — ระบบสลับเป็น Smart Template ให้อัตโนมัติ',
    };
  }
}

export async function testKieConnection(
  settings: KieSettings
): Promise<KieConnectionResult> {
  const apiKey = settings.apiKey.trim();
  const health = await fetchServerHealth(true);

  if (settings.tier === 'demo') {
    return {
      ok: true,
      verified: false,
      mode: 'demo',
      aiSource: 'smart-template',
      message: health
        ? `ระบบพร้อมใช้งาน (${health.engine}) — โหมด Smart Template`
        : 'ระบบพร้อมใช้งาน (Static Mode) — ใช้ Smart Template โดยไม่ต้องกรอกคีย์',
    };
  }

  // Try live chat probe (works for both authenticated Server Key AND BYOK key)
  const chatRes = await sendKieChat(
    settings,
    [{ role: 'user', content: 'ตอบสั้นๆ ว่า OK' }],
    16,
    { allowServerSession: true }
  );

  if (chatRes.ok) {
    const providerLabel =
      chatRes.provider === 'gemini'
        ? 'Gemini 2.5 Flash (Server)'
        : chatRes.provider === 'kie'
        ? 'Kie.ai (Server)'
        : chatRes.provider === 'openai'
        ? 'OpenAI (Server)'
        : `BYOK (${settings.model})`;
    return {
      ok: true,
      verified: true,
      mode: 'live',
      aiSource: 'kie-ai',
      provider: chatRes.provider,
      message: `เชื่อมต่อ AI จริงสำเร็จ (${providerLabel}) — พร้อมใช้งานครบทุก Agent`,
    };
  }

  if (!apiKey && health?.aiConfigured) {
    return {
      ok: false,
      verified: false,
      mode: 'demo',
      aiSource: 'smart-template',
      message:
        'เซิร์ฟเวอร์มี AI Key พร้อมแล้ว กรุณาเข้าสู่ระบบ (Sign In) เพื่อปลดล็อกใช้งาน AI จริงทันที หรือใส่ BYOK Key ด้านล่าง',
    };
  }

  return {
    ok: false,
    verified: false,
    mode: 'demo',
    aiSource: 'smart-template',
    message:
      redactSecret(chatRes.error || '', apiKey) ||
      'ไม่สามารถเชื่อมต่อ AI ได้ — ระบบทำงานในโหมด Smart Template อัตโนมัติ',
  };
}
