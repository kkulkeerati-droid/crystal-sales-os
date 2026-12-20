import { fetchServerHealth } from './kieClient';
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
  return mode === 'server-whisper' || mode === 'client-gemini';
}

export async function resolveTranscriptionMode(opts: {
  hasClientApiKey: boolean;
  isAuthenticatedCloud?: boolean;
  isGeminiKey?: boolean;
}): Promise<TranscriptionMode> {
  const hasLiveSpeech = hasBrowserSpeechRecognition();

  if (isStaticExportBuild()) {
    if (opts.hasClientApiKey && opts.isGeminiKey) {
      return 'client-gemini';
    }
    return hasLiveSpeech ? 'live-speech' : 'text-only';
  }

  const health = await fetchServerHealth();
  const hasServer = Boolean(health?.ok);
  const serverReady = Boolean(health?.whisperConfigured || health?.aiConfigured);

  if (hasServer && (opts.hasClientApiKey || (serverReady && opts.isAuthenticatedCloud !== false))) {
    return 'server-whisper';
  }

  if (opts.hasClientApiKey && opts.isGeminiKey) {
    return 'client-gemini';
  }

  return hasLiveSpeech ? 'live-speech' : 'text-only';
}
