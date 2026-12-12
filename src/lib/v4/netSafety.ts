/**
 * Server-side network safety helpers (SSRF guard + spreadsheet formula neutralizer).
 * Pure functions only, so they can be unit-tested without a server.
 */

function parseIPv4(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((n) => n >= 0 && n <= 255) ? parts : null;
}

export function isPrivateIPv4(parts: number[]): boolean {
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local + cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224 // multicast + reserved
  );
}

export function isPrivateIPv6(addr: string): boolean {
  const h = addr.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === '::' || h === '::1') return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (mapped) {
    const v4 = parseIPv4(mapped[1]);
    return v4 ? isPrivateIPv4(v4) : true;
  }
  if (h.startsWith('::ffff:')) return true; // hex-form mapped, be conservative
  // NAT64 (64:ff9b::/96 and 64:ff9b:1::/48) and 6to4 (2002::/16) can embed private IPv4 targets
  if (h.startsWith('64:ff9b:') || h.startsWith('2002:')) return true;
  return (
    h.startsWith('fc') ||
    h.startsWith('fd') || // unique local
    /^fe[89ab]/.test(h) || // link-local
    h.startsWith('ff') // multicast
  );
}

/** True when an IP literal or well-known internal hostname must never be fetched. */
export function isBlockedAddress(hostOrIp: string): boolean {
  const h = hostOrIp.toLowerCase().replace(/\.$/, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  const v4 = parseIPv4(h);
  if (v4) return isPrivateIPv4(v4);
  if (h.includes(':') || h.startsWith('[')) return isPrivateIPv6(h);
  // Decimal / hex / octal IPv4 encodings such as 2130706433 or 0x7f000001
  if (/^(0x[0-9a-f]+|\d+)$/.test(h)) return true;
  return false;
}

export type UrlCheck = { ok: true; url: URL } | { ok: false; error: string };

/** Syntactic validation: HTTPS only, no credentials, standard port, public-looking host. */
export function validatePublicHttpsUrl(raw: string | null | undefined): UrlCheck {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { ok: false, error: 'URL is required' };
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false, error: 'Invalid URL' };
  }
  if (url.protocol !== 'https:') return { ok: false, error: 'Only HTTPS URLs are allowed' };
  if (url.username || url.password) return { ok: false, error: 'Credentials in URL are not allowed' };
  if (url.port && url.port !== '443') return { ok: false, error: 'Only the default HTTPS port is allowed' };
  if (isBlockedAddress(url.hostname)) {
    return { ok: false, error: 'Private, loopback and metadata addresses are blocked' };
  }
  return { ok: true, url };
}

/** Allow only Google Apps Script web-app endpoints. */
export function validateAppsScriptUrl(raw: string | null | undefined): UrlCheck {
  const base = validatePublicHttpsUrl(raw);
  if (!base.ok) return base;
  const host = base.url.hostname.toLowerCase();
  const okHost = host === 'script.google.com' || host === 'script.googleusercontent.com';
  if (!okHost || !base.url.pathname.startsWith('/')) {
    return { ok: false, error: 'URL must be a Google Apps Script web app (script.google.com)' };
  }
  if (host === 'script.google.com' && !/^\/(macros|a)\//.test(base.url.pathname)) {
    return { ok: false, error: 'URL must be a Google Apps Script /macros/ endpoint' };
  }
  return base;
}

/** Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) on a string cell. */
export function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** Deep-sanitize a JSON payload: formula-neutralize strings, cap depth, size and key count. */
export function sanitizePayload(value: unknown, depth = 0): unknown {
  if (depth > 6) return null;
  if (typeof value === 'string') return neutralizeFormula(value.slice(0, 5000));
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean' || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 500).map((v) => sanitizePayload(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 100)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[neutralizeFormula(k.slice(0, 100))] = sanitizePayload(v, depth + 1);
    }
    return out;
  }
  return null;
}
