import 'server-only';
import { resolveTrustedUpstreamUrl } from '@/lib/upstreamUrl';

export interface ServerChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type ServerProviderId = 'gemini' | 'kie' | 'openai' | 'byok';

export interface ProviderAvailability {
  gemini: boolean;
  kie: boolean;
  openai: boolean;
  aiConfigured: boolean;
  whisperConfigured: boolean;
}

export function getProviderAvailability(): ProviderAvailability {
  const gemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const kie = Boolean(process.env.KIE_API_KEY?.trim());
  const openai = Boolean(process.env.OPENAI_API_KEY?.trim());
  return {
    gemini,
    kie,
    openai,
    aiConfigured: gemini || kie || openai,
    whisperConfigured: gemini || openai || kie,
  };
}

export interface ChatCompletionInput {
  messages: ServerChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  useServerKeys: boolean;
  byokKey?: string;
  byokBaseUrl?: string | null;
  timeoutMs?: number;
}

export type ChatCompletionResult =
  | { ok: true; content: string; provider: ServerProviderId; model: string }
  | { ok: false; status: number; code: string; error: string };

function redact(text: string, secret?: string): string {
  if (!text || !secret || secret.length < 4) return text;
  return text.split(secret).join('[REDACTED]');
}

async function callGeminiChat(
  apiKey: string,
  messages: ServerChatMessage[],
  opts: { model?: string; temperature: number; maxTokens: number; timeoutMs: number }
): Promise<ChatCompletionResult> {
  const requested = opts.model?.trim() || '';
  const defaultModel = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const model = requested.startsWith('gemini-') ? requested : defaultModel;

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

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(opts.timeoutMs),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemParts.length > 0 ? { systemInstruction: { parts: systemParts } } : {}),
        contents,
        generationConfig: {
          temperature: opts.temperature,
          maxOutputTokens: opts.maxTokens,
        },
      }),
    });

    if (!res.ok) {
      await res.text().catch(() => '');
      if (res.status === 429) {
        return {
          ok: false,
          status: 429,
          code: 'GEMINI_RATE_LIMITED',
          error:
            'โควต้า Gemini API (Free Tier) เต็มชั่วคราว (429) — รอ 30–60 วินาที หรือสลับเป็นรุ่น gemini-2.5-flash-lite',
        };
      }
      return {
        ok: false,
        status: 502,
        code: 'GEMINI_UPSTREAM_ERROR',
        error: redact(`Gemini API ตอบกลับผิดพลาด (HTTP ${res.status})`, apiKey),
      };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!text) {
      return {
        ok: false,
        status: 502,
        code: 'GEMINI_EMPTY_RESPONSE',
        error: 'Gemini ไม่ได้ส่งข้อความตอบกลับ กรุณาลองใหม่อีกครั้ง',
      };
    }

    return { ok: true, content: text, provider: 'gemini', model };
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK_ERROR',
      error: isTimeout
        ? 'การเชื่อมต่อ Gemini AI หมดเวลา กรุณาลองใหม่อีกครั้ง'
        : 'ไม่สามารถเชื่อมต่อ Gemini AI ได้ในขณะนี้',
    };
  }
}

async function callOpenAiCompatChat(
  apiKey: string,
  baseUrl: string,
  provider: 'kie' | 'openai' | 'byok',
  messages: ServerChatMessage[],
  opts: { model?: string; temperature: number; maxTokens: number; timeoutMs: number }
): Promise<ChatCompletionResult> {
  const model =
    opts.model?.trim() ||
    (provider === 'kie'
      ? process.env.KIE_MODEL?.trim() || 'gpt-4o-mini'
      : 'gpt-4o-mini');

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(opts.timeoutMs),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature,
        max_tokens: opts.maxTokens,
      }),
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      const msg =
        typeof parsed.error === 'object' &&
        parsed.error !== null &&
        'message' in parsed.error
          ? String((parsed.error as { message?: unknown }).message)
          : `HTTP ${res.status}`;
      return {
        ok: false,
        status: res.status === 401 || res.status === 403 ? res.status : 502,
        code: 'UPSTREAM_CHAT_ERROR',
        error: redact(`การเชื่อมต่อ AI ไม่สำเร็จ: ${msg}`, apiKey),
      };
    }

    const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
    const first = choices[0] as { message?: { content?: unknown } } | undefined;
    const text =
      typeof first?.message?.content === 'string' ? first.message.content.trim() : '';

    if (!text) {
      return {
        ok: false,
        status: 502,
        code: 'UPSTREAM_EMPTY_RESPONSE',
        error: 'ผู้ให้บริการ AI ไม่ได้ส่งข้อความตอบกลับ',
      };
    }

    return { ok: true, content: text, provider, model };
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK_ERROR',
      error: isTimeout
        ? 'การเชื่อมต่อเซิร์ฟเวอร์ AI หมดเวลา กรุณาลองใหม่'
        : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ AI ได้ในขณะนี้',
    };
  }
}

export async function runServerChat(
  input: ChatCompletionInput
): Promise<ChatCompletionResult> {
  const temperature =
    typeof input.temperature === 'number' && Number.isFinite(input.temperature)
      ? Math.max(0, Math.min(2, input.temperature))
      : 0.5;
  const maxTokens =
    typeof input.maxTokens === 'number' && Number.isFinite(input.maxTokens)
      ? Math.max(16, Math.min(4096, Math.round(input.maxTokens)))
      : 1024;
  const timeoutMs = input.timeoutMs ?? 45_000;

  // 1. Explicit BYOK caller key (never touches server env keys)
  if (input.byokKey?.trim()) {
    const key = input.byokKey.trim();
    // If user pasted a Gemini key directly (`AIza...`)
    if (key.startsWith('AIza')) {
      return callGeminiChat(key, input.messages, {
        model: input.model,
        temperature,
        maxTokens,
        timeoutMs,
      });
    }
    const upstream = resolveTrustedUpstreamUrl(input.byokBaseUrl, {
      usingServerEnvKey: false,
    });
    if (!upstream.ok) {
      return {
        ok: false,
        status: upstream.status,
        code: upstream.code,
        error: upstream.error,
      };
    }
    return callOpenAiCompatChat(key, upstream.baseUrl, 'byok', input.messages, {
      model: input.model,
      temperature,
      maxTokens,
      timeoutMs,
    });
  }

  if (!input.useServerKeys) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'กรุณาเข้าสู่ระบบเพื่อใช้งาน AI ของเซิร์ฟเวอร์ หรือกรอก API Key ของคุณเอง',
    };
  }

  // 2. Server provider cascade: Gemini (Primary) -> Kie.ai -> OpenAI
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const kieKey = process.env.KIE_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  let lastErr: ChatCompletionResult | null = null;

  if (geminiKey) {
    const res = await callGeminiChat(geminiKey, input.messages, {
      model: input.model,
      temperature,
      maxTokens,
      timeoutMs,
    });
    if (res.ok) return res;
    lastErr = res;
  }

  if (kieKey) {
    const upstream = resolveTrustedUpstreamUrl(process.env.KIE_BASE_URL, {
      usingServerEnvKey: true,
      expectedServerHost: 'api.kie.ai',
    });
    if (upstream.ok) {
      const res = await callOpenAiCompatChat(kieKey, upstream.baseUrl, 'kie', input.messages, {
        model: input.model,
        temperature,
        maxTokens,
        timeoutMs,
      });
      if (res.ok) return res;
      lastErr = res;
    }
  }

  if (openaiKey) {
    const res = await callOpenAiCompatChat(
      openaiKey,
      'https://api.openai.com/v1',
      'openai',
      input.messages,
      {
        model: input.model,
        temperature,
        maxTokens,
        timeoutMs,
      }
    );
    if (res.ok) return res;
    lastErr = res;
  }

  return (
    lastErr ?? {
      ok: false,
      status: 503,
      code: 'NO_AI_PROVIDER_CONFIGURED',
      error: 'ยังไม่ได้ตั้งค่า AI API Key บนเซิร์ฟเวอร์ (GEMINI_API_KEY / KIE_API_KEY / OPENAI_API_KEY)',
    }
  );
}

export interface AudioTranscribeInput {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  useServerKeys: boolean;
  byokKey?: string;
  byokBaseUrl?: string | null;
  timeoutMs?: number;
}

export type AudioTranscribeResult =
  | { ok: true; transcript: string; provider: ServerProviderId }
  | { ok: false; status: number; code: string; error: string };

function normalizeAudioMime(mimeType: string, filename: string): string {
  const lower = mimeType.toLowerCase().split(';')[0].trim();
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

const TRANSCRIBE_PROMPT =
  'ถอดเสียงการสนทนาขาย/ประชุมนี้เป็นข้อความภาษาไทย (หรืออังกฤษตามที่พูดจริง) แบบตรงตามเสียงพูดที่สุด แยกบรรทัดตามผู้พูดหากได้ยินชัดเจน ห้ามแต่งเรื่องเพิ่มหรือเติมข้อความที่ไม่ได้พูด หากไม่มีเสียงพูดเลยให้ตอบว่า EMPTY_AUDIO';

async function transcribeWithGemini(
  apiKey: string,
  buffer: Buffer,
  filename: string,
  mimeType: string,
  timeoutMs: number
): Promise<AudioTranscribeResult> {
  const model = process.env.GEMINI_AUDIO_MODEL?.trim() || 'gemini-2.5-flash';
  const cleanMime = normalizeAudioMime(mimeType, filename);
  const inlineThresholdBytes = 14 * 1024 * 1024;

  let uploadedFileName: string | null = null;

  try {
    let mediaPart: Record<string, unknown>;

    if (buffer.byteLength <= inlineThresholdBytes) {
      mediaPart = {
        inline_data: {
          mime_type: cleanMime,
          data: buffer.toString('base64'),
        },
      };
    } else {
      // Upload via Gemini Files API for larger audio (14 MB - 25 MB)
      const uploadRes = await fetch(
        `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            'X-Goog-Upload-Protocol': 'raw',
            'X-Goog-Upload-Header-Content-Length': String(buffer.byteLength),
            'X-Goog-Upload-Header-Content-Type': cleanMime,
            'Content-Type': cleanMime,
          },
          body: new Uint8Array(buffer),
        }
      );

      if (!uploadRes.ok) {
        return {
          ok: false,
          status: 502,
          code: 'GEMINI_FILE_UPLOAD_ERROR',
          error: `อัปโหลดไฟล์เสียงไปยัง Gemini ไม่สำเร็จ (HTTP ${uploadRes.status})`,
        };
      }

      const uploadJson = (await uploadRes.json()) as {
        file?: { name?: string; uri?: string };
      };
      const fileUri = uploadJson.file?.uri;
      uploadedFileName = uploadJson.file?.name ?? null;
      if (!fileUri) {
        return {
          ok: false,
          status: 502,
          code: 'GEMINI_FILE_URI_MISSING',
          error: 'ไม่ได้รับ URI ไฟล์เสียงจาก Gemini',
        };
      }

      mediaPart = {
        file_data: {
          mime_type: cleanMime,
          file_uri: fileUri,
        },
      };
    }

    const genRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: TRANSCRIBE_PROMPT }, mediaPart],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 4096,
          },
        }),
      }
    );

    if (!genRes.ok) {
      if (genRes.status === 429) {
        return {
          ok: false,
          status: 429,
          code: 'GEMINI_RATE_LIMITED',
          error:
            'โควต้า Gemini API (Free Tier) เต็มชั่วคราว (429) — รอ 30–60 วินาที หรือสลับเป็นรุ่น gemini-2.5-flash-lite',
        };
      }
      return {
        ok: false,
        status: 502,
        code: 'GEMINI_TRANSCRIBE_ERROR',
        error: `ถอดเสียงด้วย Gemini ไม่สำเร็จ (HTTP ${genRes.status})`,
      };
    }

    const data = (await genRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const transcript = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!transcript || transcript === 'EMPTY_AUDIO') {
      return {
        ok: false,
        status: 422,
        code: 'EMPTY_TRANSCRIPTION',
        error:
          'ไม่พบข้อความเสียงพูดในไฟล์ที่อัปโหลด ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาตรวจสอบไฟล์เสียงหรือใช้แท็บวางข้อความแทน',
      };
    }

    return { ok: true, transcript, provider: 'gemini' };
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK_ERROR',
      error: isTimeout
        ? 'ถอดเสียงใช้เวลานานเกินกำหนด กรุณาตัดแบ่งไฟล์ให้สั้นลงหรือใช้แท็บวางข้อความแทน'
        : 'เชื่อมต่อเซิร์ฟเวอร์ถอดเสียงไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
    };
  } finally {
    if (uploadedFileName) {
      fetch(
        `https://generativelanguage.googleapis.com/v1beta/${uploadedFileName}?key=${encodeURIComponent(
          apiKey
        )}`,
        { method: 'DELETE' }
      ).catch(() => undefined);
    }
  }
}

async function transcribeWithWhisper(
  apiKey: string,
  baseUrl: string,
  provider: 'openai' | 'kie' | 'byok',
  buffer: Buffer,
  filename: string,
  mimeType: string,
  timeoutMs: number
): Promise<AudioTranscribeResult> {
  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(buffer)], {
      type: normalizeAudioMime(mimeType, filename),
    });
    form.append('file', blob, filename);
    form.append('model', 'whisper-1');
    form.append('language', 'th');

    const res = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });

    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 401 || res.status === 403 ? res.status : 502,
        code: 'UPSTREAM_WHISPER_ERROR',
        error: redact(
          `บริการถอดเสียงต้นทางตอบกลับผิดพลาด (HTTP ${res.status}) ระบบจะไม่สร้างบันทึกการประชุมจำลอง`,
          apiKey
        ),
      };
    }

    const data = (await res.json()) as { text?: string };
    const text = typeof data.text === 'string' ? data.text.trim() : '';
    if (!text) {
      return {
        ok: false,
        status: 422,
        code: 'EMPTY_TRANSCRIPTION',
        error: 'ไม่พบข้อความเสียงพูดในไฟล์ที่อัปโหลด ระบบจะไม่สร้างบันทึกการประชุมจำลอง',
      };
    }
    return { ok: true, transcript: text, provider };
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_NETWORK_ERROR',
      error: 'เชื่อมต่อเซิร์ฟเวอร์ถอดเสียงไม่สำเร็จหรือหมดเวลา กรุณาลองใหม่อีกครั้ง',
    };
  }
}

export async function runServerAudioTranscription(
  input: AudioTranscribeInput
): Promise<AudioTranscribeResult> {
  const timeoutMs = input.timeoutMs ?? 50_000;

  // 1. BYOK caller key
  if (input.byokKey?.trim()) {
    const key = input.byokKey.trim();
    if (key.startsWith('AIza')) {
      return transcribeWithGemini(key, input.buffer, input.filename, input.mimeType, timeoutMs);
    }
    const upstream = resolveTrustedUpstreamUrl(input.byokBaseUrl, {
      usingServerEnvKey: false,
    });
    if (!upstream.ok) {
      return {
        ok: false,
        status: upstream.status,
        code: upstream.code,
        error: upstream.error,
      };
    }
    return transcribeWithWhisper(
      key,
      upstream.baseUrl,
      'byok',
      input.buffer,
      input.filename,
      input.mimeType,
      timeoutMs
    );
  }

  if (!input.useServerKeys) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'กรุณาเข้าสู่ระบบเพื่อใช้งานบริการถอดเสียงจริงบนเซิร์ฟเวอร์',
    };
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const kieKey = process.env.KIE_API_KEY?.trim();

  let lastErr: AudioTranscribeResult | null = null;

  if (geminiKey) {
    const res = await transcribeWithGemini(
      geminiKey,
      input.buffer,
      input.filename,
      input.mimeType,
      timeoutMs
    );
    if (res.ok) return res;
    lastErr = res;
  }

  if (openaiKey) {
    const res = await transcribeWithWhisper(
      openaiKey,
      'https://api.openai.com/v1',
      'openai',
      input.buffer,
      input.filename,
      input.mimeType,
      timeoutMs
    );
    if (res.ok) return res;
    lastErr = res;
  }

  if (kieKey) {
    const upstream = resolveTrustedUpstreamUrl(process.env.KIE_BASE_URL, {
      usingServerEnvKey: true,
      expectedServerHost: 'api.kie.ai',
    });
    if (upstream.ok) {
      const res = await transcribeWithWhisper(
        kieKey,
        upstream.baseUrl,
        'kie',
        input.buffer,
        input.filename,
        input.mimeType,
        timeoutMs
      );
      if (res.ok) return res;
      lastErr = res;
    }
  }

  return (
    lastErr ?? {
      ok: false,
      status: 422,
      code: 'NO_TRANSCRIPTION_API_KEY',
      error:
        'ยังไม่ได้ตั้งค่า API Key สำหรับถอดเสียงบนเซิร์ฟเวอร์ ระบบจะไม่สร้างบันทึกการประชุมจำลอง กรุณาวางข้อความในแท็บวางข้อความแทน',
    }
  );
}
