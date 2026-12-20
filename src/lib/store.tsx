'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildWorkspaceBackup,
  mergeWorkspaceSnapshots,
  prepareBackupImport,
  validateBackup as validateWorkspaceBackup,
} from './backup';
import { STAGE_LABELS, escapeCsvCell, localTodayIsoDate } from './formatters';
import {
  INDUSTRY_PRESETS,
  buildDealsFromPreset,
  resolveActivePreset,
} from './industryPresets';
import { detectAiProvider, fetchServerHealth, resolveAiMode } from './kieClient';
import {
  bootstrapAuthenticatedWorkspace,
  loadCloudWorkspace,
  saveCloudWorkspace,
  signOutCloudSession,
  type CloudWorkspaceSession,
} from './cloud/supabaseSync';
import {
  getSupabaseBrowserClient,
  isSupabaseClientConfigured,
} from './supabase/client';
import { allocateQuoteNumber, formatQuoteNo } from './pricing';
import {
  DEFAULT_KIE_SETTINGS,
  EMPTY_KNOWLEDGE_BASE,
  EMPTY_PERSONA,
  MAX_DEAL_ACTIVITIES,
  MAX_PRODUCT_FILE_BYTES,
  MAX_TRANSCRIPT_BYTES,
  appendRoleplayRecordCapped,
  applyDealActivityLog,
  applyDealStageMove,
  buildDefaultWorkspace,
  migrateActionedInsightIds,
  migrateCoachingChecks,
  migrateCoachingPlans,
  migrateCrmDrafts,
  migrateDealOutcomes,
  migrateDeals,
  migrateKnowledgeBase,
  migrateMeetingRecords,
  migrateOnboarding,
  migratePersona,
  migrateRoleplayHistory,
  runMigrations,
  sanitizeDealPatchForLossGuard,
  truncateUtf8Bytes,
  utf8ByteLength,
  type PersistedWorkspaceV2,
} from './migrations';
import { INITIAL_DEALS, INITIAL_ROLEPLAY_HISTORY } from './mock-data';
import {
  cloneDefaultTemplates,
  sanitizeTemplates,
  type A7Templates,
  type Industry,
} from './v3/a7Template';
import { translate, type Locale } from './v3/i18n';
import {
  INITIAL_COACHING_PLANS,
  INITIAL_CRM_DRAFTS,
  INITIAL_DEAL_OUTCOMES,
  INITIAL_MEETING_RECORDS,
  buildCrmDraftFromRecord,
  buildDefaultCoachingPlan,
} from './seedMeetings';
import {
  CSO_STORAGE_KEYS,
  LEGACY_STORAGE_KEYS,
  STORAGE_QUOTA_LIMIT_BYTES,
  clearKeysWithPrefix,
  clearLastStorageError,
  getStorageUsageBytes,
  isStorageUnavailable,
  onStorageAvailabilityChange,
  onStorageError,
  probeStorage,
  safeGet,
  safeRemove,
  safeSet,
  safeSetDetailed,
} from './storage';
import {
  LOSS_REASON_LABELS,
  SCHEMA_VERSION,
  type ActivityKind,
  type AiMode,
  type BackupImportMode,
  type BackupValidationResult,
  type BusinessPersona,
  type CaseStudy,
  type CoachingPlan,
  type CrmDraft,
  type Deal,
  type DealOutcome,
  type DealStage,
  type DrawerType,
  type IndustryPreset,
  type KieSettings,
  type KieSettingsPublic,
  type KnowledgeBase,
  type LeadTemp,
  type LossReason,
  type MeetingRecord,
  type OnboardingConfig,
  type PackageTier,
  type ProductFile,
  type RolePlayRematch,
  type RoleplayRecord,
  type WorkspaceBackupV1,
} from './types';

export { DEFAULT_KIE_SETTINGS, EMPTY_KNOWLEDGE_BASE, EMPTY_PERSONA };

export type CrmMode = 'companion' | 'native';

/** UI preferences for Sale AITeamMate v3 (kept out of workspace backups on purpose). */
export const V3_PREFS_KEY = 'cso.v3.prefs';

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface UpsertDealInput extends Partial<Deal> {
  company: string;
}

export type SetKieSettingsAction = (
  patchOrUpdater:
    | Partial<KieSettings>
    | ((prev: KieSettings) => Partial<KieSettings> | KieSettings)
) => void;

export type AddProductFileResult =
  | { ok: true; file: ProductFile }
  | { ok: false; error: string };

export interface AddMeetingRecordResult {
  record: MeetingRecord;
  draft: CrmDraft;
  coachingPlan: CoachingPlan;
}

export interface SalesOSContextValue {
  hydrated: boolean;
  storageBlocked: boolean;
  storageUnavailable: boolean;
  storageBytesUsed: number;
  storageQuotaWarning: string | null;
  aiMode: AiMode;

  onboarding: OnboardingConfig | null;
  setOnboarding: React.Dispatch<React.SetStateAction<OnboardingConfig | null>>;

  knowledge: KnowledgeBase;
  setKnowledge: React.Dispatch<React.SetStateAction<KnowledgeBase>>;
  addProductFile: (input: {
    name: string;
    text: string;
  }) => AddProductFileResult;
  removeProductFile: (id: string) => void;
  addCaseStudy: (input: Omit<CaseStudy, 'id'>) => CaseStudy;
  removeCaseStudy: (id: string) => void;

  meetingRecords: MeetingRecord[];
  addMeetingRecord: (
    input: Omit<MeetingRecord, 'id' | 'recordedAt'> & {
      id?: string;
      recordedAt?: string;
    }
  ) => AddMeetingRecordResult;
  updateMeetingRecord: (id: string, patch: Partial<MeetingRecord>) => void;

  crmDrafts: CrmDraft[];
  applyCrmDraft: (draftId: string) => boolean;
  dismissCrmDraft: (draftId: string) => void;

  outcomes: DealOutcome[];
  recordDealOutcome: (
    input: Omit<DealOutcome, 'closedAt'> & { closedAt?: string }
  ) => DealOutcome;

  coachingPlans: CoachingPlan[];

  actionedInsightIds: string[];
  toggleInsightActioned: (insightId: string) => void;

  persona: BusinessPersona;
  activePreset: IndustryPreset;
  setPersona: React.Dispatch<React.SetStateAction<BusinessPersona>>;
  updatePersonaField: (field: keyof BusinessPersona, value: string) => void;
  applyPreset: (presetId: string, syncSampleDeals?: boolean) => void;
  loadPresetDeals: (presetId?: string) => void;
  clearPersona: () => void;
  completenessPct: number;

  deals: Deal[];
  upsertDeal: (input: UpsertDealInput) => Deal;
  updateDeal: (id: string, patch: Partial<Deal>) => void;
  deleteDeal: (id: string) => void;
  assignDealQuoteNo: (dealId: string, now?: Date) => string;
  moveDealStage: (
    id: string,
    stage: DealStage,
    loss?: { reason: LossReason; note?: string }
  ) => boolean;
  logActivity: (id: string, kind: ActivityKind, text: string) => void;
  markDealContacted: (dealId: string) => void;
  importCsvDeals: (csvText: string) => { added: number; errors: number };
  exportMktAudienceCsv: (tempFilter?: LeadTemp | 'all') => string;

  rematchContext: RolePlayRematch | null;
  setRematchContext: React.Dispatch<
    React.SetStateAction<RolePlayRematch | null>
  >;

  roleplayHistory: RoleplayRecord[];
  addRoleplayRecord: (r: Omit<RoleplayRecord, 'id' | 'at'>) => RoleplayRecord;

  coachingChecks: Record<string, boolean>;
  setCoachingChecks: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;

  kieSettings: KieSettings;
  setKieSettings: SetKieSettingsAction;
  kieVerified: boolean;
  setKieVerified: React.Dispatch<React.SetStateAction<boolean>>;
  clearApiKey: () => void;

  exportBackup: () => WorkspaceBackupV1;
  validateBackup: (raw: unknown) => BackupValidationResult;
  importBackup: (backup: WorkspaceBackupV1, mode?: BackupImportMode) => void;
  resetAllWorkspaceData: () => void;

  openDrawer: DrawerType;
  setOpenDrawer: React.Dispatch<React.SetStateAction<DrawerType>>;

  packageTier: PackageTier;
  setPackageTier: React.Dispatch<React.SetStateAction<PackageTier>>;

  /** v3: i18n, tenant industry (admin-locked), CRM mode, A7 template. */
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  tenantIndustry: Industry;
  /** True only when the URL contains ?admin=1. */
  adminUnlocked: boolean;
  /** No-op unless adminUnlocked. */
  setTenantIndustry: (next: Industry) => void;
  crmMode: CrmMode;
  setCrmMode: (next: CrmMode) => void;
  a7Templates: A7Templates;
  setA7Templates: (next: A7Templates) => void;

  /** v4.2 Production Cloud Auth & Supabase Sync */
  supabaseConfigured: boolean;
  serverAiAvailable: boolean;
  cloudSession: CloudWorkspaceSession | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  uploadLocalToCloud: () => Promise<{ ok: boolean; summary: string }>;
  signOutCloud: () => Promise<void>;
}

const SalesOSContext = createContext<SalesOSContextValue | null>(null);

const PERSIST_DEBOUNCE_MS = 200;

export function SalesOSProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const [storageBytesUsed, setStorageBytesUsed] = useState(0);
  const [storageQuotaWarning, setStorageQuotaWarning] = useState<string | null>(
    null
  );

  const [persona, setPersona] = useState<BusinessPersona>(EMPTY_PERSONA);
  const [deals, setDealsState] = useState<Deal[]>(INITIAL_DEALS);
  const dealsRef = useRef<Deal[]>(INITIAL_DEALS);

  const [onboarding, setOnboarding] = useState<OnboardingConfig | null>(null);
  const [knowledge, setKnowledge] = useState<KnowledgeBase>(
    EMPTY_KNOWLEDGE_BASE
  );
  const [meetingRecords, setMeetingRecordsState] = useState<MeetingRecord[]>(
    INITIAL_MEETING_RECORDS
  );
  const meetingRecordsRef = useRef<MeetingRecord[]>(INITIAL_MEETING_RECORDS);

  const [crmDrafts, setCrmDraftsState] = useState<CrmDraft[]>(
    INITIAL_CRM_DRAFTS
  );
  const crmDraftsRef = useRef<CrmDraft[]>(INITIAL_CRM_DRAFTS);

  const [outcomes, setOutcomes] = useState<DealOutcome[]>(
    INITIAL_DEAL_OUTCOMES
  );
  const [coachingPlans, setCoachingPlans] = useState<CoachingPlan[]>(
    INITIAL_COACHING_PLANS
  );
  const [actionedInsightIds, setActionedInsightIds] = useState<string[]>([]);

  const [rematchContext, setRematchContext] = useState<RolePlayRematch | null>(
    null
  );
  const [roleplayHistory, setRoleplayHistory] = useState<RoleplayRecord[]>(
    INITIAL_ROLEPLAY_HISTORY
  );
  const [coachingChecks, setCoachingChecks] = useState<Record<string, boolean>>(
    {}
  );
  const [kieSettings, setKieSettingsState] = useState<KieSettings>(
    DEFAULT_KIE_SETTINGS
  );
  const supabaseConfigured = isSupabaseClientConfigured();
  const [serverAiAvailable, setServerAiAvailable] = useState(false);
  const [cloudSession, setCloudSession] = useState<CloudWorkspaceSession | null>(
    null
  );
  const cloudSessionRef = useRef<CloudWorkspaceSession | null>(null);
  const cloudVersionRef = useRef<number>(0);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle');
  const [kieVerified, setKieVerified] = useState<boolean>(false);
  const [openDrawer, setOpenDrawer] = useState<DrawerType>('none');
  const [packageTier, setPackageTier] = useState<PackageTier>('full');
  const [locale, setLocaleState] = useState<Locale>('th');
  const [tenantIndustry, setTenantIndustryState] = useState<Industry>('B2B');
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [crmMode, setCrmModeState] = useState<CrmMode>('companion');
  const [a7Templates, setA7TemplatesState] = useState<A7Templates>(() =>
    cloneDefaultTemplates()
  );
  const prefsLoadedRef = useRef(false);

  // v3 prefs: load once on mount (client only, avoids SSR mismatch)
  useEffect(() => {
    try {
      const raw = safeGet('local', V3_PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Record<string, unknown>;
        if (p.locale === 'th' || p.locale === 'en') setLocaleState(p.locale);
        if (p.tenantIndustry === 'B2B' || p.tenantIndustry === 'B2C') {
          setTenantIndustryState(p.tenantIndustry);
        }
        if (p.crmMode === 'companion' || p.crmMode === 'native') {
          setCrmModeState(p.crmMode);
        }
        if (p.a7Templates) setA7TemplatesState(sanitizeTemplates(p.a7Templates));
      }
    } catch {
      // Corrupt prefs: keep defaults
    }
    try {
      setAdminUnlocked(new URLSearchParams(window.location.search).get('admin') === '1');
    } catch {
      setAdminUnlocked(false);
    }
    prefsLoadedRef.current = true;
  }, []);

  useEffect(() => {
    if (!prefsLoadedRef.current) return;
    safeSet(
      'local',
      V3_PREFS_KEY,
      JSON.stringify({ locale, tenantIndustry, crmMode, a7Templates })
    );
    document.documentElement.lang = locale;
  }, [locale, tenantIndustry, crmMode, a7Templates]);

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);
  const setCrmMode = useCallback((next: CrmMode) => setCrmModeState(next), []);
  const setA7Templates = useCallback(
    (next: A7Templates) => setA7TemplatesState(next),
    []
  );
  const setTenantIndustry = useCallback(
    (next: Industry) => {
      if (adminUnlocked) setTenantIndustryState(next);
    },
    [adminUnlocked]
  );
  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) =>
      translate(locale, key, vars),
    [locale]
  );

  const setDeals = useCallback(
    (updater: Deal[] | ((prev: Deal[]) => Deal[])) => {
      setDealsState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        dealsRef.current = next;
        return next;
      });
    },
    []
  );

  const setMeetingRecords = useCallback(
    (
      updater: MeetingRecord[] | ((prev: MeetingRecord[]) => MeetingRecord[])
    ) => {
      setMeetingRecordsState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        meetingRecordsRef.current = next;
        return next;
      });
    },
    []
  );

  const setCrmDrafts = useCallback(
    (updater: CrmDraft[] | ((prev: CrmDraft[]) => CrmDraft[])) => {
      setCrmDraftsState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        crmDraftsRef.current = next;
        return next;
      });
    },
    []
  );

  const pendingQuoteNosRef = useRef<Map<string, string>>(new Map());
  const latestWorkspaceRef = useRef<PersistedWorkspaceV2 | null>(null);
  const isDirtyRef = useRef(false);
  const skipNextPersistRef = useRef(false);

  const refreshStorageStats = useCallback((quotaError?: string | null) => {
    const bytes = getStorageUsageBytes('local');
    setStorageBytesUsed(bytes);
    if (quotaError) {
      setStorageQuotaWarning(quotaError);
    } else if (bytes >= STORAGE_QUOTA_LIMIT_BYTES * 0.85) {
      const pct = Math.min(
        100,
        Math.round((bytes / STORAGE_QUOTA_LIMIT_BYTES) * 100)
      );
      setStorageQuotaWarning(
        `พื้นที่จัดเก็บในเบราว์เซอร์ใช้งานแล้ว ${pct}% แนะนำให้ส่งออกไฟล์สำรอง .json เพื่อป้องกันข้อมูลเต็ม`
      );
    } else {
      setStorageQuotaWarning(null);
    }
  }, []);

  const flushWorkspaceToStorage = useCallback(() => {
    const payload = latestWorkspaceRef.current;
    if (!payload) return;
    isDirtyRef.current = false;
    const res = safeSetDetailed(
      'local',
      CSO_STORAGE_KEYS.workspace,
      JSON.stringify(payload)
    );
    safeSet(
      'local',
      LEGACY_STORAGE_KEYS.coachingChecks,
      JSON.stringify(payload.coachingChecks)
    );
    refreshStorageStats(res.quotaExceeded ? res.error ?? null : null);

    const activeCloud = cloudSessionRef.current;
    if (activeCloud) {
      setCloudSyncStatus('syncing');
      saveCloudWorkspace(activeCloud, payload, cloudVersionRef.current)
        .then((saved) => {
          if (saved.ok) {
            cloudVersionRef.current = saved.version;
            setCloudSyncStatus('synced');
          } else {
            setCloudSyncStatus('error');
          }
        })
        .catch(() => {
          setCloudSyncStatus('error');
        });
    }
  }, [refreshStorageStats]);

  // Probe server /api/health and hydrate authenticated Supabase Cloud Workspace
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    fetchServerHealth().then((health) => {
      if (!cancelled && health) {
        setServerAiAvailable(Boolean(health.aiConfigured));
      }
    });

    if (!supabaseConfigured) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const hydrateCloudSession = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      if (cancelled) return;
      if (!user) {
        cloudSessionRef.current = null;
        setCloudSession(null);
        setCloudSyncStatus('idle');
        return;
      }

      const ws = await bootstrapAuthenticatedWorkspace();
      if (cancelled || !ws) return;
      cloudSessionRef.current = ws;
      setCloudSession(ws);

      const loaded = await loadCloudWorkspace(ws.tenantId);
      if (cancelled) return;
      if (loaded.workspace) {
        cloudVersionRef.current = loaded.version;
        const w = loaded.workspace;
        skipNextPersistRef.current = true;
        setPersona(migratePersona(w.persona));
        setDeals(migrateDeals(w.deals));
        setPackageTier(w.packageTier === 'core' ? 'core' : 'full');
        setCoachingChecks(migrateCoachingChecks(w.coachingChecks));
        setRoleplayHistory(migrateRoleplayHistory(w.roleplayHistory));
        setOnboarding(migrateOnboarding(w.onboarding));
        setKnowledge(migrateKnowledgeBase(w.knowledge));
        setMeetingRecords(migrateMeetingRecords(w.meetingRecords));
        setCrmDrafts(migrateCrmDrafts(w.crmDrafts));
        setOutcomes(migrateDealOutcomes(w.outcomes));
        setCoachingPlans(migrateCoachingPlans(w.coachingPlans));
        setActionedInsightIds(migrateActionedInsightIds(w.actionedInsightIds));
        setCloudSyncStatus('synced');
      } else {
        setCloudSyncStatus('idle');
      }
    };

    hydrateCloudSession();

    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        hydrateCloudSession();
      } else if (event === 'SIGNED_OUT') {
        cloudSessionRef.current = null;
        cloudVersionRef.current = 0;
        setCloudSession(null);
        setCloudSyncStatus('idle');
      }
    });

    return () => {
      cancelled = true;
      authSub.subscription.unsubscribe();
    };
  }, [hydrated, supabaseConfigured, setCrmDrafts, setDeals, setMeetingRecords]);

  const uploadLocalToCloud = useCallback(async (): Promise<{
    ok: boolean;
    summary: string;
  }> => {
    const activeCloud = cloudSessionRef.current;
    const payload = latestWorkspaceRef.current;
    if (!activeCloud) {
      return {
        ok: false,
        summary: 'กรุณาเข้าสู่ระบบก่อนอัปโหลดข้อมูลขึ้น Cloud Workspace',
      };
    }
    if (!payload) {
      return { ok: false, summary: 'ไม่พบข้อมูลในเครื่องสำหรับอัปโหลด' };
    }
    setCloudSyncStatus('syncing');
    const res = await saveCloudWorkspace(
      activeCloud,
      payload,
      cloudVersionRef.current
    );
    if (res.ok) {
      cloudVersionRef.current = res.version;
      setCloudSyncStatus('synced');
      return {
        ok: true,
        summary: `อัปโหลดข้อมูลขึ้น Cloud (${activeCloud.tenantName}) สำเร็จ: ${payload.deals.length} ดีล · ${payload.meetingRecords.length} บันทึกประชุม`,
      };
    }
    setCloudSyncStatus('error');
    return {
      ok: false,
      summary: `อัปโหลดขึ้น Cloud ไม่สำเร็จ: ${res.error || 'กรุณาลองใหม่'}`,
    };
  }, []);

  const signOutCloud = useCallback(async () => {
    await signOutCloudSession();
    cloudSessionRef.current = null;
    cloudVersionRef.current = 0;
    setCloudSession(null);
    setCloudSyncStatus('idle');
  }, []);

  // Client-only hydration & V1 -> V2 migration
  useEffect(() => {
    const unsubscribeAvail = onStorageAvailabilityChange((unavailable) => {
      setStorageBlocked(unavailable);
    });
    const unsubscribeErr = onStorageError((err) => {
      if (err?.quotaExceeded) {
        setStorageQuotaWarning(err.message);
      }
    });

    const localOk = probeStorage('local');
    const sessionOk = probeStorage('session');
    if (!localOk || !sessionOk || isStorageUnavailable()) {
      setStorageBlocked(true);
    }

    try {
      const boot = runMigrations(new Date());
      setPersona(boot.workspace.persona);
      setDeals(boot.workspace.deals);
      setPackageTier(boot.workspace.packageTier);
      setCoachingChecks(boot.workspace.coachingChecks);
      setRoleplayHistory(boot.workspace.roleplayHistory);
      setOnboarding(boot.workspace.onboarding);
      setKnowledge(boot.workspace.knowledge);
      setMeetingRecords(boot.workspace.meetingRecords);
      setCrmDrafts(boot.workspace.crmDrafts);
      setOutcomes(boot.workspace.outcomes);
      setCoachingPlans(boot.workspace.coachingPlans);
      setActionedInsightIds(boot.workspace.actionedInsightIds);
      setKieSettingsState(boot.kieSettings);
      setKieVerified(boot.kieVerified);
      latestWorkspaceRef.current = boot.workspace;
    } catch {
      // Keep clean defaults if unexpected boot failure occurs
    } finally {
      setStorageBlocked(isStorageUnavailable());
      refreshStorageStats();
      setHydrated(true);
    }

    return () => {
      unsubscribeAvail();
      unsubscribeErr();
    };
  }, [refreshStorageStats, setCrmDrafts, setDeals, setMeetingRecords]);

  // Multi-tab sync via storage event
  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key !== CSO_STORAGE_KEYS.workspace || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return;
        }
        const nowIso = new Date().toISOString();
        skipNextPersistRef.current = true;
        setPersona(migratePersona(parsed.persona));
        if (Array.isArray(parsed.deals)) {
          setDeals(migrateDeals(parsed.deals, nowIso));
        }
        if (parsed.packageTier === 'core' || parsed.packageTier === 'full') {
          setPackageTier(parsed.packageTier);
        }
        if (parsed.coachingChecks) {
          setCoachingChecks(migrateCoachingChecks(parsed.coachingChecks));
        }
        if (Array.isArray(parsed.roleplayHistory)) {
          setRoleplayHistory(
            migrateRoleplayHistory(parsed.roleplayHistory, nowIso)
          );
        }
        if (parsed.onboarding !== undefined) {
          setOnboarding(migrateOnboarding(parsed.onboarding));
        }
        if (parsed.knowledge !== undefined) {
          setKnowledge(migrateKnowledgeBase(parsed.knowledge, nowIso));
        }
        if (Array.isArray(parsed.meetingRecords)) {
          setMeetingRecords(
            migrateMeetingRecords(parsed.meetingRecords, nowIso)
          );
        }
        if (Array.isArray(parsed.crmDrafts)) {
          setCrmDrafts(migrateCrmDrafts(parsed.crmDrafts, nowIso));
        }
        if (Array.isArray(parsed.outcomes)) {
          setOutcomes(migrateDealOutcomes(parsed.outcomes, nowIso));
        }
        if (Array.isArray(parsed.coachingPlans)) {
          setCoachingPlans(migrateCoachingPlans(parsed.coachingPlans, nowIso));
        }
        if (Array.isArray(parsed.actionedInsightIds)) {
          setActionedInsightIds(
            migrateActionedInsightIds(parsed.actionedInsightIds)
          );
        }
        refreshStorageStats();
      } catch {
        // Ignore malformed cross-tab payload
      }
    };

    window.addEventListener('storage', handleStorageEvent);
    return () => window.removeEventListener('storage', handleStorageEvent);
  }, [hydrated, refreshStorageStats, setCrmDrafts, setDeals, setMeetingRecords]);

  // Debounced workspace persistence (NEVER includes kieSettings or apiKey) + pagehide flush
  useEffect(() => {
    if (!hydrated) return;
    const payload: PersistedWorkspaceV2 = {
      schemaVersion: SCHEMA_VERSION,
      persona,
      deals,
      packageTier,
      coachingChecks,
      roleplayHistory,
      onboarding,
      knowledge,
      meetingRecords,
      crmDrafts,
      outcomes,
      coachingPlans,
      actionedInsightIds,
    };
    latestWorkspaceRef.current = payload;

    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }

    isDirtyRef.current = true;
    const timer = window.setTimeout(() => {
      flushWorkspaceToStorage();
    }, PERSIST_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    hydrated,
    persona,
    deals,
    packageTier,
    coachingChecks,
    roleplayHistory,
    onboarding,
    knowledge,
    meetingRecords,
    crmDrafts,
    outcomes,
    coachingPlans,
    actionedInsightIds,
    flushWorkspaceToStorage,
  ]);

  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    const handleFlush = () => {
      if (isDirtyRef.current) {
        flushWorkspaceToStorage();
      }
    };
    window.addEventListener('pagehide', handleFlush);
    window.addEventListener('beforeunload', handleFlush);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      window.removeEventListener('beforeunload', handleFlush);
    };
  }, [hydrated, flushWorkspaceToStorage]);

  // Persist KieSettings strictly separating public metadata from session/persisted apiKey
  useEffect(() => {
    if (!hydrated) return;
    const trimmedKey = kieSettings.apiKey.trim();
    const shouldRemember = Boolean(kieSettings.rememberKey && trimmedKey);

    const publicMeta: KieSettingsPublic = {
      baseUrl: kieSettings.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
      model: kieSettings.model || DEFAULT_KIE_SETTINGS.model,
      tier: kieSettings.tier || 'demo',
      provider: detectAiProvider(kieSettings),
      rememberKey: shouldRemember,
    };

    safeSet('local', CSO_STORAGE_KEYS.kiePublic, JSON.stringify(publicMeta));
    safeRemove('local', LEGACY_STORAGE_KEYS.kie);
    safeRemove('local', LEGACY_STORAGE_KEYS.kieVerified);

    if (trimmedKey) {
      safeSet('session', CSO_STORAGE_KEYS.kieSessionKey, trimmedKey);
      if (shouldRemember) {
        safeSet('local', CSO_STORAGE_KEYS.kiePersistKey, trimmedKey);
      } else {
        safeRemove('local', CSO_STORAGE_KEYS.kiePersistKey);
      }
    } else {
      safeRemove('session', CSO_STORAGE_KEYS.kieSessionKey);
      safeRemove('local', CSO_STORAGE_KEYS.kiePersistKey);
    }
  }, [hydrated, kieSettings]);

  const setKieSettings: SetKieSettingsAction = useCallback((patchOrUpdater) => {
    setKieSettingsState((prev) => {
      const patch =
        typeof patchOrUpdater === 'function'
          ? patchOrUpdater(prev)
          : patchOrUpdater;
      return {
        ...prev,
        ...patch,
        rememberKey:
          patch.rememberKey !== undefined
            ? Boolean(patch.rememberKey)
            : prev.rememberKey,
      };
    });
  }, []);

  const clearApiKey = useCallback(() => {
    safeRemove('session', CSO_STORAGE_KEYS.kieSessionKey);
    safeRemove('local', CSO_STORAGE_KEYS.kiePersistKey);
    safeRemove('local', LEGACY_STORAGE_KEYS.kie);
    safeRemove('local', LEGACY_STORAGE_KEYS.kieVerified);
    clearKeysWithPrefix('local', CSO_STORAGE_KEYS.corruptPrefix);

    setKieVerified(false);
    setKieSettingsState((prev) => {
      const nextProvider =
        prev.provider ??
        (prev.baseUrl?.includes('openai.com') ? 'openai' : 'kie');
      const publicMeta: KieSettingsPublic = {
        baseUrl: prev.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
        model: prev.model || DEFAULT_KIE_SETTINGS.model,
        tier: 'demo',
        provider: nextProvider,
        rememberKey: false,
      };
      safeSet('local', CSO_STORAGE_KEYS.kiePublic, JSON.stringify(publicMeta));
      return {
        ...prev,
        apiKey: '',
        tier: 'demo',
        provider: nextProvider,
        rememberKey: false,
      };
    });
  }, []);

  const aiMode = useMemo<AiMode>(
    () =>
      resolveAiMode(
        kieSettings,
        kieVerified,
        Boolean(cloudSession && serverAiAvailable)
      ),
    [kieSettings, kieVerified, cloudSession, serverAiAvailable]
  );

  const activePreset = useMemo(() => resolveActivePreset(persona), [persona]);

  // Knowledge Base actions
  const addProductFile = useCallback(
    (input: { name: string; text: string }): AddProductFileResult => {
      const name = input.name.trim();
      const text = input.text.trim();
      if (!name) {
        return { ok: false, error: 'กรุณาระบุชื่อไฟล์หรือชื่อเอกสารสินค้า' };
      }
      if (!text) {
        return { ok: false, error: 'กรุณากรอกหรืออัปโหลดข้อความสเปกสินค้า' };
      }
      if (utf8ByteLength(text) > MAX_PRODUCT_FILE_BYTES) {
        return {
          ok: false,
          error: 'ขนาดข้อความเกิน 200 KB ต่อไฟล์ กรุณาย่อเนื้อหาหรือแบ่งเป็นไฟล์ย่อย',
        };
      }
      const file: ProductFile = {
        id: `pf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        text,
        addedAt: new Date().toISOString(),
      };
      setKnowledge((prev) => ({
        ...prev,
        productFiles: [file, ...prev.productFiles].slice(0, 30),
      }));
      return { ok: true, file };
    },
    []
  );

  const removeProductFile = useCallback((id: string) => {
    setKnowledge((prev) => ({
      ...prev,
      productFiles: prev.productFiles.filter((f) => f.id !== id),
    }));
  }, []);

  const addCaseStudy = useCallback(
    (input: Omit<CaseStudy, 'id'>): CaseStudy => {
      const entry: CaseStudy = {
        id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        customer: input.customer.trim(),
        ...(input.industry?.trim() ? { industry: input.industry.trim() } : {}),
        problem: input.problem.trim(),
        solution: input.solution.trim(),
        result: input.result.trim(),
        ...(input.productIds?.length ? { productIds: input.productIds } : {}),
      };
      setKnowledge((prev) => ({
        ...prev,
        caseStudies: [entry, ...prev.caseStudies].slice(0, 50),
      }));
      return entry;
    },
    []
  );

  const removeCaseStudy = useCallback((id: string) => {
    setKnowledge((prev) => ({
      ...prev,
      caseStudies: prev.caseStudies.filter((c) => c.id !== id),
    }));
  }, []);

  // A4 Hub: MeetingRecord write + A5 Draft auto-gen + A7 CoachingPlan auto-update
  const addMeetingRecord = useCallback(
    (
      input: Omit<MeetingRecord, 'id' | 'recordedAt'> & {
        id?: string;
        recordedAt?: string;
      }
    ): AddMeetingRecordResult => {
      const nowIso = new Date().toISOString();
      const record: MeetingRecord = {
        id:
          input.id?.trim() ||
          `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dealId: input.dealId.trim() || 'unassigned',
        repId: input.repId.trim() || 'rep-nat',
        stage: input.stage,
        recordedAt: input.recordedAt || nowIso,
        ...(input.durationMin !== undefined
          ? { durationMin: Math.max(0, Math.round(input.durationMin)) }
          : {}),
        mom: {
          summary: input.mom.summary.trim(),
          painPoints: input.mom.painPoints
            .map((p) => p.trim())
            .filter(Boolean),
          ...(input.mom.budget?.trim()
            ? { budget: input.mom.budget.trim() }
            : {}),
          decisionMakers: input.mom.decisionMakers
            .map((d) => d.trim())
            .filter(Boolean),
          nextSteps: input.mom.nextSteps.map((n) => n.trim()).filter(Boolean),
        },
        objections: input.objections,
        stuckQuestions: input.stuckQuestions,
        skills: {
          discovery: Math.max(
            0,
            Math.min(100, Math.round(input.skills.discovery))
          ),
          objection: Math.max(
            0,
            Math.min(100, Math.round(input.skills.objection))
          ),
          closing: Math.max(0, Math.min(100, Math.round(input.skills.closing))),
          rapport: Math.max(0, Math.min(100, Math.round(input.skills.rapport))),
        },
        ...(input.transcript?.trim()
          ? {
              transcript: truncateUtf8Bytes(
                input.transcript.trim(),
                MAX_TRANSCRIPT_BYTES
              ),
            }
          : {}),
      };

      const nextRecords = [record, ...meetingRecordsRef.current].slice(0, 200);
      setMeetingRecords(nextRecords);

      const targetDeal = dealsRef.current.find((d) => d.id === record.dealId);
      const draft = buildCrmDraftFromRecord(record, targetDeal, nowIso);
      setCrmDrafts((prev) =>
        [draft, ...prev.filter((d) => d.id !== draft.id)].slice(0, 200)
      );

      const coachingPlan = buildDefaultCoachingPlan(
        record.repId,
        nextRecords,
        nowIso
      );
      setCoachingPlans((prev) => {
        const idx = prev.findIndex((p) => p.repId === coachingPlan.repId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = coachingPlan;
          return copy;
        }
        return [coachingPlan, ...prev];
      });

      return { record, draft, coachingPlan };
    },
    [setCrmDrafts, setMeetingRecords]
  );

  const updateMeetingRecord = useCallback(
    (id: string, patch: Partial<MeetingRecord>) => {
      if (!id) return;
      const nowIso = new Date().toISOString();
      let affectedRepId: string | null = null;
      const nextRecords = meetingRecordsRef.current.map((rec) => {
        if (rec.id !== id) return rec;
        affectedRepId = patch.repId ?? rec.repId;
        return {
          ...rec,
          ...patch,
          id: rec.id,
          ...(patch.transcript !== undefined
            ? {
                transcript: patch.transcript
                  ? truncateUtf8Bytes(patch.transcript, MAX_TRANSCRIPT_BYTES)
                  : undefined,
              }
            : {}),
        };
      });
      setMeetingRecords(nextRecords);

      if (affectedRepId) {
        const repIdToUpdate = affectedRepId;
        const plan = buildDefaultCoachingPlan(repIdToUpdate, nextRecords, nowIso);
        setCoachingPlans((prev) => {
          const idx = prev.findIndex((p) => p.repId === repIdToUpdate);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = plan;
            return copy;
          }
          return [plan, ...prev];
        });
      }
    },
    [setMeetingRecords]
  );

  // A5 Auto-CRM Draft apply / dismiss
  const applyCrmDraft = useCallback(
    (draftId: string): boolean => {
      const targetDraft = crmDraftsRef.current.find((d) => d.id === draftId);
      if (!targetDraft || targetDraft.status !== 'draft') return false;

      const targetDeal = dealsRef.current.find(
        (d) => d.id === targetDraft.dealId
      );
      if (!targetDeal) {
        // Orphan deal safeguard: dismiss draft gracefully instead of crashing
        setCrmDrafts((prev) =>
          prev.map((d) =>
            d.id === draftId ? { ...d, status: 'dismissed' as const } : d
          )
        );
        return false;
      }

      const nowIso = new Date().toISOString();
      const today = localTodayIsoDate(0);

      setDeals((prev) =>
        prev.map((deal) => {
          if (deal.id !== targetDraft.dealId) return deal;
          const patch: Partial<Deal> = {
            lastContactDate: today,
            isOverdue: false,
            ...(targetDraft.suggestedStage
              ? { stage: targetDraft.suggestedStage }
              : {}),
            ...(targetDraft.suggestedTemp
              ? { temp: targetDraft.suggestedTemp }
              : {}),
            ...(targetDraft.suggestedNextFollowUpDate
              ? { nextFollowUpDate: targetDraft.suggestedNextFollowUpDate }
              : {}),
            ...(targetDraft.suggestedPainPoints?.length
              ? { painPoints: targetDraft.suggestedPainPoints }
              : {}),
            ...(targetDraft.suggestedObjection
              ? { objection: targetDraft.suggestedObjection }
              : {}),
            ...(targetDraft.suggestedNotes
              ? {
                  notes: deal.notes
                    ? `${deal.notes}\n${targetDraft.suggestedNotes}`
                    : targetDraft.suggestedNotes,
                }
              : {}),
            ...(targetDraft.suggestedBant
              ? {
                  bant: {
                    budget:
                      targetDraft.suggestedBant.budget ??
                      deal.bant?.budget ??
                      false,
                    authority:
                      targetDraft.suggestedBant.authority ??
                      deal.bant?.authority ??
                      false,
                    need:
                      targetDraft.suggestedBant.need ??
                      deal.bant?.need ??
                      false,
                    timeline:
                      targetDraft.suggestedBant.timeline ??
                      deal.bant?.timeline ??
                      false,
                  },
                }
              : {}),
          };

          const sanitizedPatch = sanitizeDealPatchForLossGuard(deal, patch);
          const prevActivities = Array.isArray(deal.activities)
            ? deal.activities
            : [];
          const activityEntry = {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            at: nowIso,
            kind: 'note' as const,
            text: `A5 Auto-CRM อัปเดตจากบันทึกประชุม (${targetDraft.recordId}): ${targetDraft.summary}`,
          };

          return {
            ...deal,
            ...sanitizedPatch,
            id: deal.id,
            updatedAt: nowIso,
            activities: [activityEntry, ...prevActivities].slice(
              0,
              MAX_DEAL_ACTIVITIES
            ),
          };
        })
      );

      setCrmDrafts((prev) =>
        prev.map((d) =>
          d.id === draftId
            ? { ...d, status: 'applied' as const, appliedAt: nowIso }
            : d
        )
      );

      return true;
    },
    [setCrmDrafts, setDeals]
  );

  const dismissCrmDraft = useCallback(
    (draftId: string) => {
      setCrmDrafts((prev) =>
        prev.map((d) =>
          d.id === draftId ? { ...d, status: 'dismissed' as const } : d
        )
      );
    },
    [setCrmDrafts]
  );

  // A6 Deal Outcome recording
  const recordDealOutcome = useCallback(
    (
      input: Omit<DealOutcome, 'closedAt'> & { closedAt?: string }
    ): DealOutcome => {
      const nowIso = new Date().toISOString();
      const linkedEvidence =
        input.evidenceRecordIds.length > 0
          ? input.evidenceRecordIds
          : meetingRecordsRef.current
              .filter((r) => r.dealId === input.dealId)
              .map((r) => r.id);

      const entry: DealOutcome = {
        dealId: input.dealId,
        result: input.result,
        closedAt: input.closedAt || nowIso,
        reasons: input.reasons.map((r) => r.trim()).filter(Boolean),
        evidenceRecordIds: Array.from(new Set(linkedEvidence)),
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      };

      setOutcomes((prev) => {
        const filtered = prev.filter((o) => o.dealId !== entry.dealId);
        return [entry, ...filtered].slice(0, 200);
      });

      return entry;
    },
    []
  );

  // A8 Actioned Insights toggle
  const toggleInsightActioned = useCallback((insightId: string) => {
    if (!insightId) return;
    setActionedInsightIds((prev) =>
      prev.includes(insightId)
        ? prev.filter((id) => id !== insightId)
        : [...prev, insightId]
    );
  }, []);

  const updatePersonaField = useCallback(
    (field: keyof BusinessPersona, value: string) => {
      setPersona((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const applyPreset = useCallback(
    (presetId: string, syncSampleDeals = true) => {
      const found = INDUSTRY_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      setPersona({ ...found.persona, presetId: found.id });
      if (syncSampleDeals) {
        const nowIso = new Date().toISOString();
        const nextSeedDeals = migrateDeals(buildDealsFromPreset(found), nowIso);
        setDeals((prev) => {
          const customDeals = prev.filter(
            (d) => !d.id.startsWith('deal-0') && !d.id.startsWith('preset-')
          );
          return [...customDeals, ...nextSeedDeals];
        });
      }
    },
    [setDeals]
  );

  const loadPresetDeals = useCallback(
    (presetId?: string) => {
      const target = presetId
        ? INDUSTRY_PRESETS.find((p) => p.id === presetId) ?? activePreset
        : activePreset;
      const nowIso = new Date().toISOString();
      const nextSeedDeals = migrateDeals(buildDealsFromPreset(target), nowIso);
      setDeals((prev) => {
        const customDeals = prev.filter(
          (d) => !d.id.startsWith('deal-0') && !d.id.startsWith('preset-')
        );
        return [...customDeals, ...nextSeedDeals];
      });
    },
    [activePreset, setDeals]
  );

  const clearPersona = useCallback(() => {
    setPersona({ ...EMPTY_PERSONA });
  }, []);

  const completenessPct = useMemo(() => {
    const fields = [
      persona.companyName,
      persona.industry,
      persona.productService,
      persona.targetCustomer,
      persona.priceRange,
      persona.uniqueValue,
      persona.commonObjections,
      persona.salesTone,
    ];
    const filled = fields.filter((val) => val.trim().length > 0).length;
    return Math.round((filled / fields.length) * 100);
  }, [persona]);

  const upsertDeal = useCallback(
    (input: UpsertDealInput): Deal => {
      const nowIso = new Date().toISOString();
      const today = localTodayIsoDate(0);
      const nextDate = localTodayIsoDate(3);
      const brandLabel =
        persona.companyName.trim() || activePreset.persona.companyName;
      const requestedStage = input.stage ?? 'discovery';
      const safeNewStage: DealStage =
        requestedStage === 'lost' && !input.lossReason
          ? 'discovery'
          : requestedStage;

      const normalized: Deal = {
        id: input.id ?? `deal-${Date.now()}`,
        company: input.company.trim(),
        contactName: input.contactName?.trim() || 'ผู้ติดต่อหลัก',
        contactRole: input.contactRole?.trim() || 'Decision Maker',
        phone: input.phone?.trim() || '-',
        email: input.email?.trim() || '-',
        temp: input.temp ?? 'warm',
        stage: safeNewStage,
        value:
          typeof input.value === 'number' && !Number.isNaN(input.value)
            ? input.value
            : activePreset.defaultDealValue,
        owner: input.owner?.trim() || 'ทีมขาย',
        lastContactDate: input.lastContactDate ?? today,
        nextFollowUpDate: input.nextFollowUpDate ?? nextDate,
        isOverdue: input.isOverdue ?? false,
        source: input.source?.trim() || 'Voice MoM',
        painPoints: input.painPoints?.length
          ? input.painPoints
          : [activePreset.coldEmail.hookPainFallback],
        objection:
          input.objection?.trim() || activePreset.roleplay.sampleObjection,
        preMeetingBrief:
          input.preMeetingBrief?.trim() ||
          `สรุปจากระบบ ${brandLabel} แนะนำเน้น ${activePreset.persona.uniqueValue}`,
        nextBestActions: input.nextBestActions ?? {
          formal: `เรียน${input.contactName?.trim() || 'ผู้บริหาร'} ขอส่งสรุปการประชุมและข้อเสนอของ ${brandLabel} เพื่อพิจารณาครับ`,
          friendly: `สวัสดีครับ${input.contactName?.trim() || ''} ส่งสรุปการคุยวันนี้พร้อมรายละเอียดจาก ${brandLabel} มาให้ตรวจสอบนะครับ`,
          direct: `ขออนุญาตยืนยันนัด Follow-up รอบถัดไปในวันที่ ${input.nextFollowUpDate ?? nextDate} นะครับ`,
        },
        rebuttal:
          input.rebuttal?.trim() || activePreset.roleplay.quickReplies[0],
        notes: input.notes,
        bant: input.bant ?? {
          budget: false,
          authority: false,
          need: false,
          timeline: false,
        },
        ...(input.quoteNo ? { quoteNo: input.quoteNo } : {}),
        ...(input.lossReason ? { lossReason: input.lossReason } : {}),
        ...(input.lossNote ? { lossNote: input.lossNote } : {}),
        ...(input.discountPct !== undefined
          ? { discountPct: input.discountPct }
          : {}),
        ...(input.floorValue !== undefined
          ? { floorValue: input.floorValue }
          : {}),
        ...(input.prepBrief ? { prepBrief: input.prepBrief } : {}),
        createdAt: input.createdAt ?? nowIso,
        updatedAt: nowIso,
        activities: (input.activities ?? []).slice(0, MAX_DEAL_ACTIVITIES),
      };

      setDeals((prev) => {
        const idx = prev.findIndex((d) => d.id === normalized.id);
        if (idx >= 0) {
          const existing = prev[idx];
          const sanitized = sanitizeDealPatchForLossGuard(existing, input);
          const next = [...prev];
          next[idx] = {
            ...existing,
            ...sanitized,
            id: normalized.id,
            updatedAt: nowIso,
          };
          return next;
        }
        return [normalized, ...prev];
      });

      return normalized;
    },
    [activePreset, persona.companyName, setDeals]
  );

  const updateDeal = useCallback(
    (id: string, patch: Partial<Deal>) => {
      if (!id) return;
      const nowIso = new Date().toISOString();
      setDeals((prev) =>
        prev.map((d) => {
          if (d.id !== id) return d;
          const sanitizedPatch = sanitizeDealPatchForLossGuard(d, patch);
          return {
            ...d,
            ...sanitizedPatch,
            id: d.id,
            updatedAt: nowIso,
          };
        })
      );
    },
    [setDeals]
  );

  const deleteDeal = useCallback(
    (id: string) => {
      if (!id) return;
      setDeals((prev) => prev.filter((d) => d.id !== id));
      // Cascade orphan protection cleanly in one place
      setMeetingRecords((prev) =>
        prev.map((rec) =>
          rec.dealId === id ? { ...rec, dealId: 'unassigned' } : rec
        )
      );
      setCrmDrafts((prev) =>
        prev.map((draft) =>
          draft.dealId === id && draft.status === 'draft'
            ? { ...draft, status: 'dismissed' as const }
            : draft
        )
      );
    },
    [setCrmDrafts, setDeals, setMeetingRecords]
  );

  const assignDealQuoteNo = useCallback(
    (dealId: string, now: Date = new Date()): string => {
      const safeDate =
        now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
      if (!dealId) return formatQuoteNo(safeDate, 1);

      const current = dealsRef.current.find((d) => d.id === dealId);
      if (current?.quoteNo) {
        return current.quoteNo;
      }
      if (!current) {
        return formatQuoteNo(safeDate, 1);
      }

      const existingPending = pendingQuoteNosRef.current.get(dealId);
      if (existingPending) {
        return existingPending;
      }

      const year = safeDate.getFullYear();
      const seqKey = `${CSO_STORAGE_KEYS.quoteSeqPrefix}${year}`;
      const rawStored = safeGet('local', seqKey);
      const persistedSeq = rawStored ? Number.parseInt(rawStored, 10) : 0;

      const { quoteNo, seq } = allocateQuoteNumber(
        [
          ...dealsRef.current.map((d) => d.quoteNo),
          ...Array.from(pendingQuoteNosRef.current.values()),
        ],
        safeDate,
        persistedSeq
      );

      pendingQuoteNosRef.current.set(dealId, quoteNo);
      safeSet('local', seqKey, String(seq));

      if (current) {
        const nowIso = new Date().toISOString();
        setDeals((prev) =>
          prev.map((d) =>
            d.id === dealId && !d.quoteNo
              ? { ...d, quoteNo, updatedAt: nowIso }
              : d
          )
        );
      }

      return quoteNo;
    },
    [setDeals]
  );

  const moveDealStage = useCallback(
    (
      id: string,
      stage: DealStage,
      loss?: { reason: LossReason; note?: string }
    ): boolean => {
      if (stage === 'lost' && (!loss || !loss.reason)) {
        return false;
      }
      const targetDeal = dealsRef.current.find((d) => d.id === id);
      if (!targetDeal) {
        return false;
      }
      const nowIso = new Date().toISOString();
      setDeals((prev) => {
        const res = applyDealStageMove(
          prev,
          id,
          stage,
          loss,
          nowIso,
          STAGE_LABELS
        );
        return res.ok ? res.nextDeals : prev;
      });

      if (stage === 'won' || stage === 'lost') {
        const evidenceRecordIds = meetingRecordsRef.current
          .filter((r) => r.dealId === id)
          .map((r) => r.id);
        const reasons =
          stage === 'lost' && loss
            ? [
                LOSS_REASON_LABELS[loss.reason],
                ...(loss.note?.trim() ? [loss.note.trim()] : []),
              ]
            : ['ปิดการขายสำเร็จจาก Pipeline CRM'];
        recordDealOutcome({
          dealId: id,
          result: stage,
          closedAt: nowIso,
          reasons,
          evidenceRecordIds,
          ...(loss?.note?.trim() ? { note: loss.note.trim() } : {}),
        });
      }

      return true;
    },
    [recordDealOutcome, setDeals]
  );

  const logActivity = useCallback(
    (id: string, kind: ActivityKind, text: string) => {
      if (!id || !text.trim()) return;
      const nowIso = new Date().toISOString();
      setDeals((prev) => applyDealActivityLog(prev, id, kind, text, nowIso));
    },
    [setDeals]
  );

  const markDealContacted = useCallback(
    (dealId: string) => {
      const nowIso = new Date().toISOString();
      const today = localTodayIsoDate(0);
      const nextDate = localTodayIsoDate(3);
      setDeals((prev) =>
        prev.map((d) => {
          if (d.id !== dealId) return d;
          const prevActivities = Array.isArray(d.activities) ? d.activities : [];
          return {
            ...d,
            lastContactDate: today,
            nextFollowUpDate: nextDate,
            isOverdue: false,
            updatedAt: nowIso,
            activities: [
              {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                at: nowIso,
                kind: 'followup' as const,
                text: `บันทึกการติดต่อลูกค้าและเลื่อนนัดติดตามถัดไปเป็น ${nextDate}`,
              },
              ...prevActivities,
            ].slice(0, MAX_DEAL_ACTIVITIES),
          };
        })
      );
    },
    [setDeals]
  );

  const importCsvDeals = useCallback(
    (csvText: string): { added: number; errors: number } => {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0) return { added: 0, errors: 0 };

      let added = 0;
      let errors = 0;
      const newDeals: Deal[] = [];
      const nowIso = new Date().toISOString();

      lines.forEach((line, idx) => {
        const cols = parseCsvLine(line);
        if (
          idx === 0 &&
          (cols[0]?.toLowerCase().includes('company') ||
            cols[0]?.includes('บริษัท'))
        ) {
          return;
        }

        const company = cols[0];
        if (!company) {
          errors += 1;
          return;
        }

        const rawTemp = (cols[5] || cols[2] || 'warm').toLowerCase();
        const temp: LeadTemp =
          rawTemp === 'hot' || rawTemp === 'warm' || rawTemp === 'cold'
            ? rawTemp
            : 'warm';
        const rawValue = Number(
          (cols[7] || cols[3] || '180000').replace(/[^0-9.]/g, '')
        );

        newDeals.push({
          id: `deal-csv-${Date.now()}-${idx}`,
          company,
          contactName: cols[1] || 'ผู้ติดต่อใหม่',
          contactRole: cols[2] && cols[2] !== temp ? cols[2] : 'Manager',
          phone: cols[3] && cols[3].includes('-') ? cols[3] : '080-000-0000',
          email: cols[4] || '-',
          temp,
          stage: 'new',
          value:
            Number.isFinite(rawValue) && rawValue > 0
              ? rawValue
              : activePreset.defaultDealValue,
          owner: cols[8] || 'ทีมขาย',
          lastContactDate: localTodayIsoDate(0),
          nextFollowUpDate: localTodayIsoDate(2),
          isOverdue: false,
          source: cols[9] || 'CSV Import',
          painPoints: [activePreset.coldEmail.hookPainFallback],
          objection: activePreset.roleplay.sampleObjection,
          preMeetingBrief: `ดีลนำเข้าใหม่ (${activePreset.label}) แนะนำโทร Discovery ภายใน 24 ชั่วโมง`,
          nextBestActions: {
            formal: `เรียนคุณ${cols[1] || 'ลูกค้า'} ขออนุญาตแนะนำ ${persona.productService.trim() || activePreset.persona.productService} จาก ${persona.companyName.trim() || activePreset.persona.companyName} ครับ`,
            friendly: `สวัสดีครับคุณ${cols[1] || ''} ทักทายจากทีมงาน ${persona.companyName.trim() || activePreset.persona.companyName} ครับ`,
            direct: activePreset.coldEmail.ctaLine,
          },
          rebuttal: activePreset.roleplay.quickReplies[0],
          bant: {
            budget: false,
            authority: false,
            need: false,
            timeline: false,
          },
          createdAt: nowIso,
          updatedAt: nowIso,
          activities: [],
        });
        added += 1;
      });

      if (newDeals.length > 0) {
        setDeals((prev) => [...newDeals, ...prev]);
      }

      return { added, errors };
    },
    [activePreset, persona.companyName, persona.productService, setDeals]
  );

  const exportMktAudienceCsv = useCallback(
    (tempFilter: LeadTemp | 'all' = 'all'): string => {
      const targetDeals =
        tempFilter === 'all'
          ? deals
          : deals.filter((d) => d.temp === tempFilter);

      const headers = [
        'Company',
        'ContactName',
        'Role',
        'Phone',
        'Email',
        'LeadTemp',
        'Stage',
        'ValueTHB',
        'Owner',
        'Source',
      ];

      const rows = targetDeals.map((d) =>
        [
          escapeCsvCell(d.company),
          escapeCsvCell(d.contactName),
          escapeCsvCell(d.contactRole),
          escapeCsvCell(d.phone),
          escapeCsvCell(d.email),
          escapeCsvCell(d.temp.toUpperCase()),
          escapeCsvCell(d.stage),
          escapeCsvCell(d.value),
          escapeCsvCell(d.owner),
          escapeCsvCell(d.source),
        ].join(',')
      );

      return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
    },
    [deals]
  );

  const addRoleplayRecord = useCallback(
    (input: Omit<RoleplayRecord, 'id' | 'at'>): RoleplayRecord => {
      const nowIso = new Date().toISOString();
      let createdRecord: RoleplayRecord = {
        id: `rp-${Date.now()}`,
        at: nowIso,
        userId: input.userId.trim() || 'rep-default',
        industryId: input.industryId.trim() || activePreset.id,
        score: Math.max(0, Math.min(100, Math.round(input.score || 0))),
      };

      setRoleplayHistory((prev) => {
        const res = appendRoleplayRecordCapped(
          prev,
          {
            ...input,
            industryId: input.industryId.trim() || activePreset.id,
          },
          nowIso
        );
        createdRecord = res.record;
        return res.nextHistory;
      });

      return createdRecord;
    },
    [activePreset.id]
  );

  const exportBackup = useCallback((): WorkspaceBackupV1 => {
    let latestChecks = coachingChecks;
    const rawLegacyChecks = safeGet('local', LEGACY_STORAGE_KEYS.coachingChecks);
    if (rawLegacyChecks) {
      try {
        latestChecks = {
          ...migrateCoachingChecks(JSON.parse(rawLegacyChecks)),
          ...coachingChecks,
        };
      } catch {
        // Keep current in-memory coachingChecks
      }
    }

    return buildWorkspaceBackup(
      {
        persona,
        deals,
        packageTier,
        coachingChecks: latestChecks,
        roleplayHistory,
        onboarding,
        knowledge,
        meetingRecords,
        crmDrafts,
        outcomes,
        coachingPlans,
        actionedInsightIds,
      },
      new Date()
    );
  }, [
    persona,
    deals,
    packageTier,
    coachingChecks,
    roleplayHistory,
    onboarding,
    knowledge,
    meetingRecords,
    crmDrafts,
    outcomes,
    coachingPlans,
    actionedInsightIds,
  ]);

  const validateBackup = useCallback(
    (raw: unknown): BackupValidationResult => validateWorkspaceBackup(raw),
    []
  );

  const importBackup = useCallback(
    (backup: WorkspaceBackupV1, mode: BackupImportMode = 'replace') => {
      // Re-validate before mutating state; NEVER touches kieSettings or kieVerified
      const validation = validateWorkspaceBackup(backup);
      if (!validation.ok) return;

      const nowIso = new Date().toISOString();
      const imported = prepareBackupImport(validation.backup, nowIso);

      // Save pre-import snapshot to sessionStorage for rollback safety
      if (latestWorkspaceRef.current) {
        safeSet(
          'session',
          CSO_STORAGE_KEYS.preImportSnapshot,
          JSON.stringify(latestWorkspaceRef.current)
        );
      }

      pendingQuoteNosRef.current.clear();

      if (mode === 'merge' && latestWorkspaceRef.current) {
        const merged = mergeWorkspaceSnapshots(
          latestWorkspaceRef.current,
          imported,
          nowIso
        );
        setPersona(merged.persona);
        setDeals(merged.deals);
        setPackageTier(merged.packageTier);
        setCoachingChecks(merged.coachingChecks);
        setRoleplayHistory(merged.roleplayHistory);
        setOnboarding(merged.onboarding);
        setKnowledge(merged.knowledge);
        setMeetingRecords(merged.meetingRecords);
        setCrmDrafts(merged.crmDrafts);
        setOutcomes(merged.outcomes);
        setCoachingPlans(merged.coachingPlans);
        setActionedInsightIds(merged.actionedInsightIds);
        return;
      }

      setPersona(imported.persona);
      setDeals(imported.deals);
      setPackageTier(imported.packageTier);
      setCoachingChecks(imported.coachingChecks);
      setRoleplayHistory(imported.roleplayHistory);
      if (imported.onboarding !== undefined) {
        setOnboarding(imported.onboarding);
      }
      if (imported.knowledge !== undefined) {
        setKnowledge(imported.knowledge);
      }
      if (imported.meetingRecords !== undefined) {
        setMeetingRecords(imported.meetingRecords);
      }
      if (imported.crmDrafts !== undefined) {
        setCrmDrafts(imported.crmDrafts);
      }
      if (imported.outcomes !== undefined) {
        setOutcomes(imported.outcomes);
      }
      if (imported.coachingPlans !== undefined) {
        setCoachingPlans(imported.coachingPlans);
      }
      if (imported.actionedInsightIds !== undefined) {
        setActionedInsightIds(imported.actionedInsightIds);
      }
    },
    [setCrmDrafts, setDeals, setMeetingRecords]
  );

  const resetAllWorkspaceData = useCallback(() => {
    safeRemove('local', CSO_STORAGE_KEYS.workspace);
    safeRemove('local', LEGACY_STORAGE_KEYS.workspaceV2Alt);
    safeRemove('local', LEGACY_STORAGE_KEYS.coachingChecks);
    safeRemove('local', LEGACY_STORAGE_KEYS.persona);
    safeRemove('local', LEGACY_STORAGE_KEYS.deals);
    safeRemove('local', LEGACY_STORAGE_KEYS.tier);
    safeRemove('session', CSO_STORAGE_KEYS.preImportSnapshot);
    clearKeysWithPrefix('local', CSO_STORAGE_KEYS.corruptPrefix);
    clearKeysWithPrefix('local', CSO_STORAGE_KEYS.quoteSeqPrefix);
    clearLastStorageError();
    pendingQuoteNosRef.current.clear();

    const clean = buildDefaultWorkspace(new Date());
    latestWorkspaceRef.current = clean;
    setPersona(clean.persona);
    setDeals(clean.deals);
    setPackageTier(clean.packageTier);
    setCoachingChecks(clean.coachingChecks);
    setRoleplayHistory(clean.roleplayHistory);
    setOnboarding(clean.onboarding);
    setKnowledge(clean.knowledge);
    setMeetingRecords(clean.meetingRecords);
    setCrmDrafts(clean.crmDrafts);
    setOutcomes(clean.outcomes);
    setCoachingPlans(clean.coachingPlans);
    setActionedInsightIds(clean.actionedInsightIds);

    safeSet('local', CSO_STORAGE_KEYS.workspace, JSON.stringify(clean));
    refreshStorageStats();
  }, [refreshStorageStats, setCrmDrafts, setDeals, setMeetingRecords]);

  const value = useMemo<SalesOSContextValue>(
    () => ({
      hydrated,
      storageBlocked,
      storageUnavailable: storageBlocked,
      storageBytesUsed,
      storageQuotaWarning,
      aiMode,
      onboarding,
      setOnboarding,
      knowledge,
      setKnowledge,
      addProductFile,
      removeProductFile,
      addCaseStudy,
      removeCaseStudy,
      meetingRecords,
      addMeetingRecord,
      updateMeetingRecord,
      crmDrafts,
      applyCrmDraft,
      dismissCrmDraft,
      outcomes,
      recordDealOutcome,
      coachingPlans,
      actionedInsightIds,
      toggleInsightActioned,
      persona,
      activePreset,
      setPersona,
      updatePersonaField,
      applyPreset,
      loadPresetDeals,
      clearPersona,
      completenessPct,
      deals,
      upsertDeal,
      updateDeal,
      deleteDeal,
      assignDealQuoteNo,
      moveDealStage,
      logActivity,
      markDealContacted,
      importCsvDeals,
      exportMktAudienceCsv,
      rematchContext,
      setRematchContext,
      roleplayHistory,
      addRoleplayRecord,
      coachingChecks,
      setCoachingChecks,
      kieSettings,
      setKieSettings,
      kieVerified,
      setKieVerified,
      clearApiKey,
      exportBackup,
      validateBackup,
      importBackup,
      resetAllWorkspaceData,
      openDrawer,
      setOpenDrawer,
      packageTier,
      setPackageTier,
      locale,
      setLocale,
      t,
      tenantIndustry,
      adminUnlocked,
      setTenantIndustry,
      crmMode,
      setCrmMode,
      a7Templates,
      setA7Templates,
      supabaseConfigured,
      serverAiAvailable,
      cloudSession,
      cloudSyncStatus,
      uploadLocalToCloud,
      signOutCloud,
    }),
    [
      hydrated,
      storageBlocked,
      storageBytesUsed,
      storageQuotaWarning,
      aiMode,
      onboarding,
      knowledge,
      addProductFile,
      removeProductFile,
      addCaseStudy,
      removeCaseStudy,
      meetingRecords,
      addMeetingRecord,
      updateMeetingRecord,
      crmDrafts,
      applyCrmDraft,
      dismissCrmDraft,
      outcomes,
      recordDealOutcome,
      coachingPlans,
      actionedInsightIds,
      toggleInsightActioned,
      persona,
      activePreset,
      updatePersonaField,
      applyPreset,
      loadPresetDeals,
      clearPersona,
      completenessPct,
      deals,
      upsertDeal,
      updateDeal,
      deleteDeal,
      assignDealQuoteNo,
      moveDealStage,
      logActivity,
      markDealContacted,
      importCsvDeals,
      exportMktAudienceCsv,
      rematchContext,
      roleplayHistory,
      addRoleplayRecord,
      coachingChecks,
      kieSettings,
      setKieSettings,
      kieVerified,
      clearApiKey,
      exportBackup,
      validateBackup,
      importBackup,
      resetAllWorkspaceData,
      openDrawer,
      packageTier,
      locale,
      setLocale,
      t,
      tenantIndustry,
      adminUnlocked,
      setTenantIndustry,
      crmMode,
      setCrmMode,
      a7Templates,
      setA7Templates,
      supabaseConfigured,
      serverAiAvailable,
      cloudSession,
      cloudSyncStatus,
      uploadLocalToCloud,
      signOutCloud,
    ]
  );

  return (
    <SalesOSContext.Provider value={value}>{children}</SalesOSContext.Provider>
  );
}

export function useSalesOS(): SalesOSContextValue {
  const ctx = useContext(SalesOSContext);
  if (!ctx) {
    throw new Error('useSalesOS must be used within a SalesOSProvider');
  }
  return ctx;
}
