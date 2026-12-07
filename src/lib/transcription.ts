import { CSO_STORAGE_KEYS, safeGet } from './storage';
import type { TranscriptionMode } from './types';

export function isStaticExportBuild(): boolean {
  return process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';
}

export function hasBrowserSpeechRecognition(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function canTranscribeUploadedAudio(mode: TranscriptionMode): boolean {
  return mode === 'server-whisper';
}

export interface ResolveTranscriptionOptions {
  hasClientApiKey?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export async function resolveTranscriptionMode(
  options?: ResolveTranscriptionOptions
): Promise<TranscriptionMode> {
  const browserFallback: TranscriptionMode = hasBrowserSpeechRecognition()
    ? 'live-speech'
    : 'text-only';

  // Static export builds NEVER have server /api/* routes — never probe /api/health
  if (isStaticExportBuild()) {
    return browserFallback;
  }

  const fetcher =
    options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher || (typeof window === 'undefined' && !options?.fetchImpl)) {
    return 'text-only';
  }

  const hasClientKey =
    options?.hasClientApiKey !== undefined
      ? options.hasClientApiKey
      : Boolean(safeGet('session', CSO_STORAGE_KEYS.kieSessionKey)?.trim());

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = options?.timeoutMs ?? 3500;
  const timer = controller
    ? setTimeout(() => {
        controller.abort();
      }, timeoutMs)
    : null;

  try {
    const res = await fetcher('/api/health', {
      method: 'GET',
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (timer) clearTimeout(timer);

    const contentType = res.headers?.get?.('content-type') || '';
    if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
      return browserFallback;
    }

    const payload = (await res.json()) as {
      ok?: boolean;
      kieEnvConfigured?: boolean;
      whisperConfigured?: boolean;
    };

    if (
      payload &&
      payload.ok === true &&
      (Boolean(payload.kieEnvConfigured) ||
        Boolean(payload.whisperConfigured) ||
        hasClientKey)
    ) {
      return 'server-whisper';
    }

    return browserFallback;
  } catch {
    if (timer) clearTimeout(timer);
    return browserFallback;
  }
}
