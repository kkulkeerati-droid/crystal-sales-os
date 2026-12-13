import 'server-only';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { clientIp, hasValidSecret, rateLimit } from '@/lib/v4/apiGuard';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getSupabaseServerClient } from '@/lib/supabase/server';

export interface GuardOptions {
  route: string;
  limit?: number;
  windowSec?: number;
  /** When true, unauthenticated callers who pass their own BYOK key header are permitted (never using server env keys). */
  allowByok?: boolean;
}

export type GuardSuccess =
  | {
      ok: true;
      kind: 'session';
      userId: string;
      tenantId: string;
      role: 'owner' | 'manager' | 'rep';
      email: string;
      useServerKeys: true;
    }
  | {
      ok: true;
      kind: 'secret';
      userId: null;
      tenantId: null;
      role: 'service';
      email: null;
      useServerKeys: true;
    }
  | {
      ok: true;
      kind: 'byok';
      userId: null;
      tenantId: null;
      role: 'guest';
      email: null;
      useServerKeys: false;
      byokKey: string;
    };

export type GuardFailure = {
  ok: false;
  response: NextResponse;
};

export type GuardResult = GuardSuccess | GuardFailure;

function isSameOriginAllowed(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    const reqOrigin = req.nextUrl.origin;
    if (origin === reqOrigin) return true;
    // Allow explicit trusted origin override for custom reverse proxies if configured
    const extra = process.env.ALLOWED_ORIGIN?.trim();
    if (extra && origin === extra) return true;
    return false;
  } catch {
    return false;
  }
}

async function checkDistributedQuota(
  tenantId: string,
  route: string,
  limit: number,
  windowSec: number,
  fallbackIp: string
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const admin = getSupabaseAdminClient();
  if (admin) {
    try {
      const { data, error } = await admin.rpc('consume_quota', {
        p_tenant_id: tenantId,
        p_route: route,
        p_limit: limit,
        p_window_sec: windowSec,
      });
      if (!error && Array.isArray(data) && data[0]) {
        const row = data[0] as { allowed?: boolean; retry_after_sec?: number };
        return {
          allowed: Boolean(row.allowed),
          retryAfterSec: Number(row.retry_after_sec) || windowSec,
        };
      }
    } catch {
      // Fallback to in-memory limiter if RPC is not yet provisioned
    }
  }
  const ok = rateLimit(`${route}:${tenantId}`, fallbackIp, limit, windowSec * 1000);
  return { allowed: ok, retryAfterSec: windowSec };
}

export async function guardApiRequest(
  req: NextRequest,
  opts: GuardOptions
): Promise<GuardResult> {
  const limit = opts.limit ?? 30;
  const windowSec = opts.windowSec ?? 60;
  const ip = clientIp(req.headers);

  // 1. Service-to-service shared secret (constant-time)
  if (hasValidSecret(req.headers)) {
    if (!rateLimit(`secret:${opts.route}`, ip, limit * 2, windowSec * 1000)) {
      const msg = 'มีการเรียกใช้งานเกินอัตราที่กำหนด กรุณารอสักครู่แล้วลองใหม่';
      return {
        ok: false,
        response: NextResponse.json(
          { ok: false, code: 'RATE_LIMITED', error: msg, message: msg },
          { status: 429, headers: { 'Retry-After': String(windowSec) } }
        ),
      };
    }
    return {
      ok: true,
      kind: 'secret',
      userId: null,
      tenantId: null,
      role: 'service',
      email: null,
      useServerKeys: true,
    };
  }

  // 2. Same-origin guard on mutating requests
  if (req.method !== 'GET' && req.method !== 'HEAD' && !isSameOriginAllowed(req)) {
    const msg = 'ไม่อนุญาตให้เรียก API ข้ามโดเมน (Cross-Origin blocked)';
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, code: 'FORBIDDEN_ORIGIN', error: msg, message: msg },
        { status: 403 }
      ),
    };
  }

  // 3. Verified Supabase user session (getUser validates with Auth server)
  const supabase = await getSupabaseServerClient();
  if (supabase) {
    try {
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();

      if (!userErr && user) {
        let tenantId = '';
        let role: 'owner' | 'manager' | 'rep' = 'rep';

        const { data: profile } = await supabase
          .from('profiles')
          .select('tenant_id, role')
          .eq('id', user.id)
          .maybeSingle();

        if (profile && typeof profile.tenant_id === 'string') {
          tenantId = profile.tenant_id;
          if (
            profile.role === 'owner' ||
            profile.role === 'manager' ||
            profile.role === 'rep'
          ) {
            role = profile.role;
          }
        } else {
          // Auto-bootstrap tenant + profile idempotently on first API call
          const admin = getSupabaseAdminClient();
          if (admin) {
            const { data: boot } = await admin.rpc('bootstrap_tenant', {
              p_user_id: user.id,
              p_email: user.email ?? '',
              p_full_name:
                typeof user.user_metadata?.full_name === 'string'
                  ? user.user_metadata.full_name
                  : '',
              p_workspace_name:
                typeof user.user_metadata?.workspace_name === 'string'
                  ? user.user_metadata.workspace_name
                  : '',
            });
            const row = Array.isArray(boot) ? boot[0] : null;
            if (row && typeof row.tenant_id === 'string') {
              tenantId = row.tenant_id;
              role =
                row.profile_role === 'owner' || row.profile_role === 'manager'
                  ? row.profile_role
                  : 'rep';
            }
          }
        }

        if (!tenantId) {
          const msg = 'ไม่พบข้อมูล Workspace ของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
          return {
            ok: false,
            response: NextResponse.json(
              { ok: false, code: 'TENANT_NOT_READY', error: msg, message: msg },
              { status: 403 }
            ),
          };
        }

        const quota = await checkDistributedQuota(
          tenantId,
          opts.route,
          limit,
          windowSec,
          ip
        );
        if (!quota.allowed) {
          const msg = `ใช้งานเกินโควตาชั่วคราว กรุณารอ ${quota.retryAfterSec} วินาทีแล้วลองใหม่`;
          return {
            ok: false,
            response: NextResponse.json(
              { ok: false, code: 'RATE_LIMITED', error: msg, message: msg },
              {
                status: 429,
                headers: { 'Retry-After': String(quota.retryAfterSec) },
              }
            ),
          };
        }

        return {
          ok: true,
          kind: 'session',
          userId: user.id,
          tenantId,
          role,
          email: user.email ?? '',
          useServerKeys: true,
        };
      }
    } catch {
      // Fall through to BYOK / 401
    }
  }

  // 4. Optional BYOK bypass for Guest Sandbox (NEVER uses server env keys)
  const byokKey = (
    req.headers.get('x-kie-api-key') ||
    req.headers.get('x-user-api-key') ||
    ''
  ).trim();
  if (opts.allowByok && byokKey) {
    if (!rateLimit(`byok:${opts.route}`, ip, limit, windowSec * 1000)) {
      const msg = 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่';
      return {
        ok: false,
        response: NextResponse.json(
          { ok: false, code: 'RATE_LIMITED', error: msg, message: msg },
          { status: 429, headers: { 'Retry-After': String(windowSec) } }
        ),
      };
    }
    return {
      ok: true,
      kind: 'byok',
      userId: null,
      tenantId: null,
      role: 'guest',
      email: null,
      useServerKeys: false,
      byokKey,
    };
  }

  const msg =
    'กรุณาเข้าสู่ระบบเพื่อใช้งาน AI และเซิร์ฟเวอร์จริง (หรือกรอก API Key ของคุณเองในหน้าตั้งค่า)';
  return {
    ok: false,
    response: NextResponse.json(
      { ok: false, code: 'UNAUTHORIZED', error: msg, message: msg },
      { status: 401 }
    ),
  };
}
