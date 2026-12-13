'use client';

import type { PersistedWorkspaceV2 } from '@/lib/migrations';
import { safeGet, safeRemove, safeSet } from '@/lib/storage';
import { getSupabaseBrowserClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

export const GUEST_SANDBOX_KEY = 'cso.v4.guest_sandbox';

export interface CloudWorkspaceSession {
  userId: string;
  email: string;
  fullName: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  role: 'owner' | 'manager' | 'rep';
  lockedIndustry: 'B2B' | 'B2C';
  crmMode: 'companion' | 'native';
  planTier: string;
}

export function isGuestSandboxEnabled(): boolean {
  return safeGet('local', GUEST_SANDBOX_KEY) === '1';
}

export function setGuestSandboxEnabled(enabled: boolean): void {
  if (enabled) {
    safeSet('local', GUEST_SANDBOX_KEY, '1');
  } else {
    safeRemove('local', GUEST_SANDBOX_KEY);
  }
}

export async function bootstrapAuthenticatedWorkspace(opts?: {
  fullName?: string;
  workspaceName?: string;
}): Promise<CloudWorkspaceSession | null> {
  if (!isSupabaseClientConfigured()) return null;
  try {
    const res = await fetch('/api/auth/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: opts?.fullName,
        workspaceName: opts?.workspaceName,
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      ok?: boolean;
      workspace?: CloudWorkspaceSession;
    };
    if (json.ok && json.workspace?.tenantId) {
      return json.workspace;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadCloudWorkspace(
  tenantId: string
): Promise<{ workspace: PersistedWorkspaceV2 | null; version: number; updatedAt: string | null }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !tenantId) {
    return { workspace: null, version: 0, updatedAt: null };
  }

  const { data, error } = await supabase
    .from('workspace_state')
    .select('value, version, updated_at')
    .eq('tenant_id', tenantId)
    .eq('key', 'workspace_v2')
    .maybeSingle();

  if (error || !data || !data.value || typeof data.value !== 'object') {
    return { workspace: null, version: 0, updatedAt: null };
  }

  return {
    workspace: data.value as PersistedWorkspaceV2,
    version: typeof data.version === 'number' ? data.version : 1,
    updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
  };
}

function mapStageToDb(stage: string): string {
  switch (stage) {
    case 'new':
      return 'lead';
    case 'discovery':
      return 'meeting';
    case 'proposal':
      return 'proposal';
    case 'negotiation':
      return 'negotiation';
    case 'won':
      return 'won';
    case 'lost':
      return 'lost';
    default:
      return 'lead';
  }
}

export async function saveCloudWorkspace(
  session: CloudWorkspaceSession,
  workspace: PersistedWorkspaceV2,
  prevVersion = 0
): Promise<{ ok: boolean; version: number; error?: string }> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !session.tenantId) {
    return { ok: false, version: prevVersion, error: 'Supabase ไม่พร้อมใช้งาน' };
  }

  const nextVersion = Math.max(1, prevVersion + 1);

  const { error } = await supabase.from('workspace_state').upsert(
    {
      tenant_id: session.tenantId,
      key: 'workspace_v2',
      value: workspace,
      version: nextVersion,
      updated_by: session.userId,
    },
    { onConflict: 'tenant_id,key' }
  );

  if (error) {
    return { ok: false, version: prevVersion, error: error.message };
  }

  // Mirror structured deals into normalized `deals` table best-effort (non-blocking)
  if (Array.isArray(workspace.deals) && workspace.deals.length > 0) {
    const { data: existingDeals } = await supabase
      .from('deals')
      .select('id, external_ref')
      .eq('tenant_id', session.tenantId)
      .limit(500);

    const existingMap = new Map<string, string>();
    for (const row of existingDeals ?? []) {
      if (row.external_ref) existingMap.set(String(row.external_ref), String(row.id));
    }

    const toInsert = [];
    for (const d of workspace.deals.slice(0, 100)) {
      if (existingMap.has(d.id)) {
        await supabase
          .from('deals')
          .update({
            company: d.company,
            contact_name: d.contactName || null,
            stage: mapStageToDb(d.stage),
            temp: d.temp,
            value_thb: Number(d.value) || 0,
            next_follow_up_date: /^\d{4}-\d{2}-\d{2}$/.test(d.nextFollowUpDate || '')
              ? d.nextFollowUpDate
              : null,
            pain_points: Array.isArray(d.painPoints) ? d.painPoints.slice(0, 10) : [],
            notes: d.notes || null,
          })
          .eq('id', existingMap.get(d.id)!)
          .eq('tenant_id', session.tenantId);
      } else {
        toInsert.push({
          tenant_id: session.tenantId,
          owner_id: session.userId,
          company: d.company,
          contact_name: d.contactName || null,
          stage: mapStageToDb(d.stage),
          temp: d.temp,
          value_thb: Number(d.value) || 0,
          next_follow_up_date: /^\d{4}-\d{2}-\d{2}$/.test(d.nextFollowUpDate || '')
            ? d.nextFollowUpDate
            : null,
          pain_points: Array.isArray(d.painPoints) ? d.painPoints.slice(0, 10) : [],
          notes: d.notes || null,
          external_ref: d.id,
        });
      }
    }

    if (toInsert.length > 0) {
      await supabase.from('deals').insert(toInsert);
    }
  }

  return { ok: true, version: nextVersion };
}

export async function signOutCloudSession(): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  if (supabase) {
    await supabase.auth.signOut().catch(() => undefined);
  }
}
