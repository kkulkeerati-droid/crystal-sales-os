export const DEFAULT_UPSTREAM_BASE_URL = 'https://api.kie.ai/v1';

export const ALLOWED_UPSTREAM_HOSTS: ReadonlySet<string> = new Set([
  'api.kie.ai',
  'api.openai.com',
]);

export type TrustedUpstreamResult =
  | { ok: true; baseUrl: string }
  | { ok: false; status: 400; code: 'INVALID_UPSTREAM_URL'; error: string };

/**
 * Validates upstream AI base URLs against a strict HTTPS allowlist and prevents
 * caller-supplied URLs from redirecting server-held API keys to untrusted hosts.
 */
export function resolveTrustedUpstreamUrl(
  rawUrl: string | null | undefined,
  options: {
    usingServerEnvKey: boolean;
    expectedServerHost?: 'api.kie.ai' | 'api.openai.com';
  }
): TrustedUpstreamResult {
  const pinnedHost = options.expectedServerHost ?? 'api.kie.ai';
  const defaultUrl =
    pinnedHost === 'api.openai.com'
      ? 'https://api.openai.com/v1'
      : DEFAULT_UPSTREAM_BASE_URL;
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return { ok: true, baseUrl: defaultUrl };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_UPSTREAM_URL',
      error: 'รูปแบบ Upstream Base URL ไม่ถูกต้อง (ต้องเป็น URL HTTPS ที่รองรับ)',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_UPSTREAM_URL',
      error: 'อนุญาตเฉพาะการเชื่อมต่อ Upstream ผ่าน HTTPS เท่านั้น',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_UPSTREAM_URL',
      error: 'ไม่อนุญาตให้ฝังข้อมูลรับรอง (Credentials) ใน Upstream Base URL',
    };
  }

  if (parsed.port && parsed.port !== '443') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_UPSTREAM_URL',
      error: 'ไม่อนุญาตให้กำหนดพอร์ตที่ไม่ใช่ 443 บน Upstream URL',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_UPSTREAM_HOSTS.has(hostname)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_UPSTREAM_URL',
      error: `ไม่อนุญาตให้ส่งคำขอไปยังโฮสต์ภายนอก (${hostname})`,
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  const normalizedPath = cleanPath === '/' ? '' : cleanPath;

  if (
    options.usingServerEnvKey &&
    (hostname !== pinnedHost ||
      (normalizedPath !== '' && normalizedPath !== '/v1'))
  ) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_UPSTREAM_URL',
      error: 'ไม่อนุญาตให้กำหนด Upstream URL อื่นร่วมกับคีย์ของเซิร์ฟเวอร์',
    };
  }

  const finalPath = normalizedPath || '/v1';
  return { ok: true, baseUrl: `${parsed.origin}${finalPath}` };
}
