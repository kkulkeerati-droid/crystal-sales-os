/**
 * Small server-side guards shared by API routes: in-memory per-IP rate limit
 * and constant-time shared-secret check. Pure Node, no external deps.
 */
import { timingSafeEqual } from 'node:crypto';

const buckets = new Map<string, { count: number; resetAt: number }>();

export function clientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for');
  const first = fwd?.split(',')[0]?.trim();
  return first || headers.get('x-real-ip')?.trim() || 'unknown';
}

/** Returns true when the request is allowed. Fixed window per scope+IP. */
export function rateLimit(scope: string, ip: string, limit = 20, windowMs = 60_000, now = Date.now()): boolean {
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  const key = `${scope}:${ip}`;
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  b.count += 1;
  return b.count <= limit;
}

/** True when AITEAMMATE_API_SECRET is configured and the header matches it. */
export function hasValidSecret(headers: Headers): boolean {
  const secret = process.env.AITEAMMATE_API_SECRET?.trim();
  if (!secret) return false;
  const given = headers.get('x-aiteammate-secret') ?? '';
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
