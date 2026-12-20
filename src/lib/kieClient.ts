import type { AiMode, AiProvider, KieSettings } from './types';

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (แนะนำ — ฟรี & เร็ว)' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (ประหยัดโควต้าสูงสุด)' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (วิเคราะห์ซับซ้อน)' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash (สำรอง)' },
] as const;

export const KIE_MODELS = [
  'gpt-4o-mini',
  'gpt-4o',
  'gemini-2.5-flash',
  'claude-3-5-sonnet',
] as const;

export const GEMINI_FREE_TIER_429_MESSAGE =
  'โควต้า Gemini API (Free Tier) เต็มชั่วคราว (429) — รอ 30–60 วินาที หรือสลับเป็นรุ่น gemini-2.5-flash-lite';

const GEMINI_DIRECT_MAX_AUDIO_BYTES = 14 * 1024 * 1024;
const GEMINI_TRANSCRIBE_PROMPT =
  'ถอดเสียงการสนทนาขาย/ประชุมนี้เป็นข้อความภาษาไทย (หรืออังกฤษตามที่พูดจริง) แบบตรงตามเสียงพูดที่สุด แยกบรรทัดตามผู้พูดหากได้ยินชัดเจน ห้ามแต่งเรื่องเพิ่มหรือเติมข้อความที่ไม่ได้พูด หากไม่มีเสียงพูดเลยให้ตอบว่า EMPTY_AUDIO';

export function isGeminiApiKey(apiKey?: string | null): boolean {
  return Boolean(apiKey?.trim().startsWith('AIza'));
}

export function detectAiProvider(
  settings: Pick<KieSettings, 'apiKey' | 'baseUrl' | 'provider'>
): AiProvider {
  if (isGeminiApiKey(settings.apiKey)) return 'gemini';
  if (
    settings.provider === 'gemini' ||
    settings.provider === 'kie' ||
    settings.provider === 'openai'
  ) {
    return settings.provider;
  }
  if (settings.baseUrl?.includes('openai.com')) return 'openai';
  return 'kie';
}

export function getAiModeDisplayLabel(
  aiMode: AiMode,
  settings: Pick<KieSettings, 'apiKey' | 'baseUrl' | 'provider'>
): string {
  if (aiMode === 'smart-template') return 'Smart Template';
  const provider = detectAiProvider(settings);
  if (provider === 'gemini') return 'AI (Gemini)';
  if (provider === 'openai') return 'AI (OpenAI)';
  return 'AI (Kie.ai)';
}

function resolveGeminiModel(rawModel?: string): string {
  const trimmed = rawModel?.trim() || '';
  return trimmed.startsWith('gemini-') ? trimmed : 'gemini-2.5-flash';
}

function normalizeAudioMime(mimeType: string, filename: string): string {
  const lower = (mimeType || '').toLowerCase().split(';')[0].trim();
  if (lower && lower !== 'application/octet-stream') {
    if (lower === 'video/webm') return 'audio/webm';
    if (lower === 'audio/x-m4a' || lower === 'audio/m4a') return 'audio/mp4';
    if (lower === 'audio/x-wav') return 'audio/wav';
    return lower;
  }
  const ext = filename.toLowerCase().split('.').pop() || '';
  const map: Record<string, string> = {
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    mp4: 'audio/mp4',
    wav: 'audio/wav',
    webm: 'audio/webm',
    ogg: 'audio/ogg',
  };
  return map[ext] || 'audio/mpeg';
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function extractGeminiText(payload: Record<string, unknown>): string {
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  const first = candidates[0] as
    | { content?: { parts?: Array<{ text?: unknown }> } }
    | undefined;
  const parts = Array.isArray(first?.content?.parts) ? first.content.parts : [];
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
}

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
  const isGemini = detectAiProvider(settings) === 'gemini' || isGeminiApiKey(apiKey);
  const model = settings.model.trim() || (isGemini ? 'gemini-2.5-flash' : 'gpt-4o-mini');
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
  if (isGemini) {
    const geminiModel = resolveGeminiModel(settings.model);
    const systemParts: Array<{ text: string }> = [];
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

    for (const m of messages) {
      const text = String(m.content ?? '').trim();
      if (!text) continue;
      if (m.role === 'system') {
        systemParts.push({ text });
      } else {
        contents.push({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text }],
        });
      }
    }

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: 'สวัสดี' }] });
    }

    try {
      const directRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          geminiModel
        )}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            ...(systemParts.length > 0 ? { systemInstruction: { parts: systemParts } } : {}),
            contents,
            generationConfig: {
              temperature: 0.6,
              maxOutputTokens: maxTokens,
            },
          }),
        }
      );

      if (directRes.status === 429) {
        return {
          ok: false,
          mode: 'demo',
          aiSource: 'smart-template',
          content: '',
          error: redactSecret(GEMINI_FREE_TIER_429_MESSAGE, apiKey),
        };
      }

      if (directRes.status === 400 || directRes.status === 401 || directRes.status === 403) {
        const rawErr = await directRes.text().catch(() => '');
        let detail = '';
        try {
          const parsedErr = JSON.parse(rawErr) as { error?: { message?: unknown } };
          if (typeof parsedErr.error?.message === 'string') {
            detail = parsedErr.error.message.trim();
          }
        } catch {
          detail = rawErr.trim();
        }
        return {
          ok: false,
          mode: 'demo',
          aiSource: 'smart-template',
          content: '',
          error: redactSecret(
            `Gemini API Key ไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งาน (${directRes.status})${
              detail ? `: ${detail}` : ''
            } — กรุณาตรวจสอบคีย์ AIza... หรือสลับเป็น Smart Template`,
            apiKey
          ),
        };
      }

      if (!isJsonResponse(directRes)) {
        return {
          ok: false,
          mode: 'demo',
          aiSource: 'smart-template',
          content: '',
          error: redactSecret(
            `Gemini API ตอบกลับไม่ถูกต้อง (${directRes.status}) — ระบบสลับเป็น Smart Template ให้อัตโนมัติ`,
            apiKey
          ),
        };
      }

      const data = (await directRes.json()) as Record<string, unknown>;
      if (directRes.ok) {
        const text = extractGeminiText(data);
        if (text) {
          return {
            ok: true,
            mode: 'live',
            aiSource: 'kie-ai',
            provider: 'gemini-byok',
            content: text,
          };
        }
        return {
          ok: false,
          mode: 'demo',
          aiSource: 'smart-template',
          content: '',
          error: 'Gemini ไม่ได้ส่งข้อความตอบกลับ — ระบบสลับเป็น Smart Template ให้อัตโนมัติ',
        };
      }

      const apiErrMsg =
        typeof data.error === 'object' &&
        data.error !== null &&
        'message' in data.error
          ? String((data.error as { message?: unknown }).message)
          : '';
      return {
        ok: false,
        mode: 'demo',
        aiSource: 'smart-template',
        content: '',
        error: redactSecret(
          `ไม่สามารถเรียกใช้งาน Gemini API ได้ในขณะนี้ (${directRes.status})${
            apiErrMsg ? `: ${apiErrMsg}` : ''
          } — สลับเป็น Smart Template`,
          apiKey
        ),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      return {
        ok: false,
        mode: 'demo',
        aiSource: 'smart-template',
        content: '',
        error: redactSecret(
          `ไม่สามารถเชื่อมต่อ Gemini API ตรงจากเบราว์เซอร์ได้${
            msg ? ` (${msg})` : ''
          } — ระบบสลับเป็น Smart Template ให้อัตโนมัติ`,
          apiKey
        ),
      };
    }
  }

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
    const geminiModel = resolveGeminiModel(settings.model);
    const providerLabel =
      chatRes.provider === 'gemini-byok'
        ? `Gemini API (${geminiModel})`
        : chatRes.provider === 'gemini'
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

export async function transcribeAudioWithGeminiDirect(
  apiKey: string,
  file: Blob,
  filename: string,
  model?: string
): Promise<{ ok: true; transcript: string } | { ok: false; error: string }> {
  const key = apiKey.trim();
  if (!key) {
    return {
      ok: false,
      error: 'กรุณากรอก Gemini API Key (AIza...) ก่อนถอดเสียงจากไฟล์',
    };
  }

  if (file.size > GEMINI_DIRECT_MAX_AUDIO_BYTES) {
    return {
      ok: false,
      error:
        'ไฟล์เสียงมีขนาดเกิน 14 MB สำหรับการถอดเสียงตรงจากเบราว์เซอร์ กรุณาตัดแบ่งไฟล์ให้เล็กลงหรืออัปโหลดผ่านโหมดเซิร์ฟเวอร์',
    };
  }

  const geminiModel = resolveGeminiModel(model);
  const cleanMime = normalizeAudioMime(file.type, filename);

  try {
    const buf = await file.arrayBuffer();
    const base64Audio = bytesToBase64(new Uint8Array(buf));

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        geminiModel
      )}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: GEMINI_TRANSCRIBE_PROMPT },
                {
                  inline_data: {
                    mime_type: cleanMime,
                    data: base64Audio,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 4096,
          },
        }),
      }
    );

    if (res.status === 429) {
      return {
        ok: false,
        error: redactSecret(GEMINI_FREE_TIER_429_MESSAGE, key),
      };
    }

    if (res.status === 400 || res.status === 401 || res.status === 403) {
      await res.text().catch(() => '');
      return {
        ok: false,
        error: redactSecret(
          `Gemini API Key ไม่ถูกต้องหรือไม่มีสิทธิ์ถอดเสียง (${res.status}) — กรุณาตรวจสอบคีย์ AIza...`,
          key
        ),
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        error: redactSecret(
          `ถอดเสียงด้วย Gemini ไม่สำเร็จ (HTTP ${res.status}) ระบบจะไม่สร้างบันทึกจำลอง กรุณาวางข้อความแทน`,
          key
        ),
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    const transcript = extractGeminiText(data);

    if (!transcript || transcript === 'EMPTY_AUDIO') {
      return {
        ok: false,
        error:
          'ไม่พบข้อความเสียงพูดในไฟล์ที่อัปโหลด ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาตรวจสอบไฟล์เสียงหรือใช้แท็บวางข้อความแทน',
      };
    }

    return { ok: true, transcript };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    return {
      ok: false,
      error: redactSecret(
        `เชื่อมต่อ Gemini API เพื่อถอดเสียงไม่สำเร็จ${
          msg ? ` (${msg})` : ''
        } ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาวางข้อความแทน`,
        key
      ),
    };
  }
}
