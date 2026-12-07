import { INITIAL_DEALS, INITIAL_ROLEPLAY_HISTORY } from './mock-data';
import { localTodayIsoDate } from './formatters';
import {
  CSO_STORAGE_KEYS,
  LEGACY_STORAGE_KEYS,
  safeGet,
  safeRemove,
  safeSet,
} from './storage';
import {
  LOSS_REASON_LABELS,
  SCHEMA_VERSION,
  type ActivityKind,
  type BantFlags,
  type BusinessPersona,
  type Deal,
  type DealActivity,
  type DealStage,
  type KieSettings,
  type KieSettingsPublic,
  type KieTier,
  type LeadTemp,
  type LossReason,
  type PackageTier,
  type RoleplayRecord,
} from './types';

export const MAX_DEAL_ACTIVITIES = 50;
export const MAX_ROLEPLAY_PER_BUCKET = 15;

export const EMPTY_PERSONA: BusinessPersona = {
  presetId: '',
  companyName: '',
  industry: '',
  productService: '',
  targetCustomer: '',
  priceRange: '',
  uniqueValue: '',
  commonObjections: '',
  salesTone: '',
};

export const DEFAULT_KIE_SETTINGS: KieSettings = {
  apiKey: '',
  model: 'gpt-4o-mini',
  baseUrl: 'https://api.kie.ai/v1',
  tier: 'demo',
  rememberKey: false,
};

const VALID_STAGES: readonly DealStage[] = [
  'new',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

const VALID_TEMPS: readonly LeadTemp[] = ['hot', 'warm', 'cold'] as const;

const VALID_ACTIVITY_KINDS: readonly ActivityKind[] = [
  'note',
  'stage_change',
  'followup',
  'revival_copied',
] as const;

const VALID_LOSS_REASONS: readonly LossReason[] = [
  'price',
  'timing',
  'competitor',
  'no_budget',
  'no_authority',
  'no_response',
  'other',
] as const;

const VALID_KIE_TIERS: readonly KieTier[] = [
  'demo',
  'byok',
  'enterprise',
] as const;

export interface PersistedWorkspaceV2 {
  schemaVersion: typeof SCHEMA_VERSION;
  persona: BusinessPersona;
  deals: Deal[];
  packageTier: PackageTier;
  coachingChecks: Record<string, boolean>;
  roleplayHistory: RoleplayRecord[];
}

export interface MigrationBootResult {
  workspace: PersistedWorkspaceV2;
  kieSettings: KieSettings;
  kieVerified: boolean;
  corruptKeysSaved: string[];
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isValidIsoTimestamp(val: unknown): val is string {
  if (!isNonEmptyString(val)) return false;
  return !Number.isNaN(Date.parse(val));
}

const CORRUPT_SECRET_JSON_RE =
  /("?(?:api.?key|authorization|bearer|token|secret)"?\s*:\s*)"[^"]*"/gi;
const CORRUPT_SECRET_TOKEN_RE = /\b(sk-[a-zA-Z0-9_-]{8,}|kie_[a-zA-Z0-9_-]{8,})/g;

function redactCorruptPayload(rawPayload: string): string {
  return rawPayload
    .replace(CORRUPT_SECRET_JSON_RE, '$1"[REDACTED]"')
    .replace(CORRUPT_SECRET_TOKEN_RE, '[REDACTED]');
}

function saveCorruptSnapshot(
  rawPayload: string,
  nowMs: number,
  suffix = ''
): string {
  const key = `${CSO_STORAGE_KEYS.corruptPrefix}${nowMs}${
    suffix ? `.${suffix}` : ''
  }`;
  safeSet('local', key, redactCorruptPayload(rawPayload));
  return key;
}

export function migrateBant(raw: unknown): BantFlags {
  if (!isPlainObject(raw)) {
    return { budget: false, authority: false, need: false, timeline: false };
  }
  return {
    budget: Boolean(raw.budget),
    authority: Boolean(raw.authority),
    need: Boolean(raw.need),
    timeline: Boolean(raw.timeline),
  };
}

export function migrateActivities(
  raw: unknown,
  fallbackNowIso: string
): DealActivity[] {
  if (!Array.isArray(raw)) return [];
  const list: DealActivity[] = [];

  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!isPlainObject(item)) continue;
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!text) continue;
    const kind: ActivityKind =
      typeof item.kind === 'string' &&
      (VALID_ACTIVITY_KINDS as readonly string[]).includes(item.kind)
        ? (item.kind as ActivityKind)
        : 'note';
    const at = isValidIsoTimestamp(item.at) ? item.at : fallbackNowIso;
    const id = isNonEmptyString(item.id)
      ? item.id.trim()
      : `act-mig-${i + 1}`;

    list.push({ id, at, kind, text });
  }

  return list.slice(0, MAX_DEAL_ACTIVITIES);
}

export function migrateDeal(
  raw: unknown,
  nowIso: string = new Date().toISOString(),
  index = 0
): Deal | null {
  if (!isPlainObject(raw)) return null;

  const company = typeof raw.company === 'string' ? raw.company.trim() : '';
  if (!company) return null;

  const todayDate = localTodayIsoDate(0, new Date(nowIso));
  const id = isNonEmptyString(raw.id) ? raw.id.trim() : `deal-mig-${index + 1}`;

  let stage: DealStage = 'new';
  let migratedStageNote = '';
  if (
    typeof raw.stage === 'string' &&
    (VALID_STAGES as readonly string[]).includes(raw.stage)
  ) {
    stage = raw.stage as DealStage;
  } else if (isNonEmptyString(raw.stage)) {
    stage = 'new';
    migratedStageNote = `[ขั้นเดิมก่อนอัปเกรด: ${raw.stage.trim()}]`;
  }

  const existingNotes = typeof raw.notes === 'string' ? raw.notes.trim() : '';
  let mergedNotes: string | undefined = existingNotes || undefined;
  if (migratedStageNote) {
    if (!existingNotes) {
      mergedNotes = migratedStageNote;
    } else if (!existingNotes.includes(migratedStageNote)) {
      mergedNotes = `${existingNotes}\n${migratedStageNote}`;
    }
  }

  const temp: LeadTemp =
    typeof raw.temp === 'string' &&
    (VALID_TEMPS as readonly string[]).includes(raw.temp)
      ? (raw.temp as LeadTemp)
      : 'warm';

  const value =
    typeof raw.value === 'number' &&
    Number.isFinite(raw.value) &&
    raw.value >= 0
      ? raw.value
      : 0;

  const createdAt = isValidIsoTimestamp(raw.createdAt) ? raw.createdAt : nowIso;
  const updatedAt = isValidIsoTimestamp(raw.updatedAt)
    ? raw.updatedAt
    : createdAt;

  const rawActions = isPlainObject(raw.nextBestActions)
    ? raw.nextBestActions
    : {};

  const painPoints = Array.isArray(raw.painPoints)
    ? raw.painPoints
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map((p) => p.trim())
    : [];

  const parsedLossReason =
    typeof raw.lossReason === 'string' &&
    (VALID_LOSS_REASONS as readonly string[]).includes(raw.lossReason)
      ? (raw.lossReason as LossReason)
      : undefined;
  const lossReason: LossReason | undefined =
    stage === 'lost' ? (parsedLossReason ?? 'other') : parsedLossReason;

  const quoteNo = isNonEmptyString(raw.quoteNo)
    ? raw.quoteNo.trim()
    : undefined;

  const lossNote = isNonEmptyString(raw.lossNote)
    ? raw.lossNote.trim()
    : undefined;

  const discountPct =
    typeof raw.discountPct === 'number' && Number.isFinite(raw.discountPct)
      ? Math.min(100, Math.max(0, raw.discountPct))
      : undefined;

  const floorValue =
    typeof raw.floorValue === 'number' &&
    Number.isFinite(raw.floorValue) &&
    raw.floorValue >= 0
      ? raw.floorValue
      : undefined;

  return {
    id,
    company,
    contactName: isNonEmptyString(raw.contactName)
      ? raw.contactName.trim()
      : 'ผู้ติดต่อหลัก',
    contactRole: isNonEmptyString(raw.contactRole)
      ? raw.contactRole.trim()
      : 'Decision Maker',
    phone: isNonEmptyString(raw.phone) ? raw.phone.trim() : '-',
    email: isNonEmptyString(raw.email) ? raw.email.trim() : '-',
    temp,
    stage,
    value,
    owner: isNonEmptyString(raw.owner) ? raw.owner.trim() : 'ทีมขาย',
    lastContactDate: isNonEmptyString(raw.lastContactDate)
      ? raw.lastContactDate.trim()
      : todayDate,
    nextFollowUpDate: isNonEmptyString(raw.nextFollowUpDate)
      ? raw.nextFollowUpDate.trim()
      : todayDate,
    isOverdue: Boolean(raw.isOverdue),
    source: isNonEmptyString(raw.source) ? raw.source.trim() : 'Direct',
    painPoints,
    objection: isNonEmptyString(raw.objection) ? raw.objection.trim() : '-',
    preMeetingBrief: isNonEmptyString(raw.preMeetingBrief)
      ? raw.preMeetingBrief.trim()
      : '',
    nextBestActions: {
      formal:
        typeof rawActions.formal === 'string' ? rawActions.formal : '',
      friendly:
        typeof rawActions.friendly === 'string' ? rawActions.friendly : '',
      direct:
        typeof rawActions.direct === 'string' ? rawActions.direct : '',
    },
    rebuttal: isNonEmptyString(raw.rebuttal) ? raw.rebuttal.trim() : '',
    ...(mergedNotes !== undefined ? { notes: mergedNotes } : {}),
    bant: migrateBant(raw.bant),
    ...(quoteNo !== undefined ? { quoteNo } : {}),
    ...(lossReason !== undefined ? { lossReason } : {}),
    ...(lossNote !== undefined ? { lossNote } : {}),
    ...(discountPct !== undefined ? { discountPct } : {}),
    ...(floorValue !== undefined ? { floorValue } : {}),
    createdAt,
    updatedAt,
    activities: migrateActivities(raw.activities, createdAt),
  };
}

export function migrateDeals(
  rawDeals: unknown,
  nowIso: string = new Date().toISOString()
): Deal[] {
  if (!Array.isArray(rawDeals)) return [];
  const migrated: Deal[] = [];
  rawDeals.forEach((item, idx) => {
    const deal = migrateDeal(item, nowIso, idx);
    if (deal) migrated.push(deal);
  });
  return migrated;
}

export function migratePersona(raw: unknown): BusinessPersona {
  if (!isPlainObject(raw)) return { ...EMPTY_PERSONA };
  return {
    presetId: typeof raw.presetId === 'string' ? raw.presetId : '',
    companyName: typeof raw.companyName === 'string' ? raw.companyName : '',
    industry: typeof raw.industry === 'string' ? raw.industry : '',
    productService:
      typeof raw.productService === 'string' ? raw.productService : '',
    targetCustomer:
      typeof raw.targetCustomer === 'string' ? raw.targetCustomer : '',
    priceRange: typeof raw.priceRange === 'string' ? raw.priceRange : '',
    uniqueValue: typeof raw.uniqueValue === 'string' ? raw.uniqueValue : '',
    commonObjections:
      typeof raw.commonObjections === 'string' ? raw.commonObjections : '',
    salesTone: typeof raw.salesTone === 'string' ? raw.salesTone : '',
  };
}

export function migrateCoachingChecks(raw: unknown): Record<string, boolean> {
  if (!isPlainObject(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'boolean') {
      out[key] = val;
    }
  }
  return out;
}

export function migrateRoleplayHistory(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): RoleplayRecord[] {
  if (!Array.isArray(raw)) return [];
  const valid: RoleplayRecord[] = [];

  raw.forEach((item, idx) => {
    if (!isPlainObject(item)) return;
    if (!isNonEmptyString(item.userId) || !isNonEmptyString(item.industryId)) {
      return;
    }
    const rawScore = Number(item.score);
    if (!Number.isFinite(rawScore)) return;

    const entry: RoleplayRecord = {
      id: isNonEmptyString(item.id) ? item.id.trim() : `rp-mig-${idx + 1}`,
      at: isValidIsoTimestamp(item.at) ? item.at : nowIso,
      userId: item.userId.trim(),
      industryId: item.industryId.trim(),
      score: Math.max(0, Math.min(100, Math.round(rawScore))),
      ...(typeof item.durationSec === 'number' &&
      Number.isFinite(item.durationSec) &&
      item.durationSec >= 0
        ? { durationSec: Math.round(item.durationSec) }
        : {}),
      ...(typeof item.objectionsHandled === 'number' &&
      Number.isFinite(item.objectionsHandled) &&
      item.objectionsHandled >= 0
        ? { objectionsHandled: Math.round(item.objectionsHandled) }
        : {}),
    };
    valid.push(entry);
  });

  // Enforce cap 15 per (userId, industryId) keeping most recent
  const bucketCounts = new Map<string, number>();
  const keptReversed: RoleplayRecord[] = [];
  for (let i = valid.length - 1; i >= 0; i -= 1) {
    const rec = valid[i];
    const bucketKey = `${rec.userId}::${rec.industryId}`;
    const count = bucketCounts.get(bucketKey) ?? 0;
    if (count < MAX_ROLEPLAY_PER_BUCKET) {
      bucketCounts.set(bucketKey, count + 1);
      keptReversed.push(rec);
    }
  }
  return keptReversed.reverse();
}

export function appendRoleplayRecordCapped(
  history: RoleplayRecord[],
  input: Omit<RoleplayRecord, 'id' | 'at'>,
  nowIso: string = new Date().toISOString()
): { nextHistory: RoleplayRecord[]; record: RoleplayRecord } {
  const userId = input.userId.trim() || 'rep-default';
  const industryId = input.industryId.trim() || 'b2b-saas';
  const score = Math.max(
    0,
    Math.min(100, Math.round(Number.isFinite(input.score) ? input.score : 0))
  );

  const record: RoleplayRecord = {
    id: `rp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: nowIso,
    userId,
    industryId,
    score,
    ...(typeof input.durationSec === 'number' &&
    Number.isFinite(input.durationSec) &&
    input.durationSec >= 0
      ? { durationSec: Math.round(input.durationSec) }
      : {}),
    ...(typeof input.objectionsHandled === 'number' &&
    Number.isFinite(input.objectionsHandled) &&
    input.objectionsHandled >= 0
      ? { objectionsHandled: Math.round(input.objectionsHandled) }
      : {}),
  };

  const sameBucket: RoleplayRecord[] = [];
  const otherBuckets: RoleplayRecord[] = [];

  for (const existing of history) {
    if (existing.userId === userId && existing.industryId === industryId) {
      sameBucket.push(existing);
    } else {
      otherBuckets.push(existing);
    }
  }

  const trimmedSame = sameBucket.slice(-(MAX_ROLEPLAY_PER_BUCKET - 1));
  const nextHistory = [...otherBuckets, ...trimmedSame, record].sort((a, b) =>
    a.at.localeCompare(b.at)
  );

  return { nextHistory, record };
}

export function applyDealActivityLog(
  deals: Deal[],
  dealId: string,
  kind: ActivityKind,
  text: string,
  nowIso: string = new Date().toISOString()
): Deal[] {
  const trimmed = text.trim();
  if (!trimmed) return deals;

  const entry: DealActivity = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: nowIso,
    kind,
    text: trimmed,
  };

  return deals.map((d) => {
    if (d.id !== dealId) return d;
    const prevActivities = Array.isArray(d.activities) ? d.activities : [];
    return {
      ...d,
      updatedAt: nowIso,
      activities: [entry, ...prevActivities].slice(0, MAX_DEAL_ACTIVITIES),
    };
  });
}

export function applyDealStageMove(
  deals: Deal[],
  dealId: string,
  nextStage: DealStage,
  loss?: { reason: LossReason; note?: string },
  nowIso: string = new Date().toISOString(),
  stageLabels?: Record<DealStage, string>
): { ok: boolean; nextDeals: Deal[] } {
  if (nextStage === 'lost' && (!loss || !loss.reason)) {
    return { ok: false, nextDeals: deals };
  }
  const target = deals.find((d) => d.id === dealId);
  if (!target) {
    return { ok: false, nextDeals: deals };
  }

  const fromLabel = stageLabels ? stageLabels[target.stage] : target.stage;
  const toLabel = stageLabels ? stageLabels[nextStage] : nextStage;
  const lossReasonLabel =
    nextStage === 'lost' && loss?.reason
      ? ` (${LOSS_REASON_LABELS[loss.reason]})`
      : '';
  const lossNoteSuffix =
    nextStage === 'lost' && loss?.note?.trim()
      ? ` - ${loss.note.trim()}`
      : '';

  const activityEntry: DealActivity = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: nowIso,
    kind: 'stage_change',
    text: `ย้ายขั้นจาก ${fromLabel} ไปเป็น ${toLabel}${lossReasonLabel}${lossNoteSuffix}`,
  };

  const nextDeals = deals.map((d) => {
    if (d.id !== dealId) return d;
    const prevActivities = Array.isArray(d.activities) ? d.activities : [];
    const updated: Deal = {
      ...d,
      stage: nextStage,
      updatedAt: nowIso,
      activities: [activityEntry, ...prevActivities].slice(
        0,
        MAX_DEAL_ACTIVITIES
      ),
    };
    if (nextStage === 'lost' && loss) {
      updated.lossReason = loss.reason;
      if (loss.note?.trim()) {
        updated.lossNote = loss.note.trim();
      } else {
        delete updated.lossNote;
      }
    } else {
      delete updated.lossReason;
      delete updated.lossNote;
    }
    return updated;
  });

  return { ok: true, nextDeals };
}

/**
 * Ensures partial updates to a Deal (updateDeal / upsertDeal) cannot move a deal
 * into 'lost' without a lossReason or wipe an existing lossReason on a lost deal.
 */
export function sanitizeDealPatchForLossGuard<T extends Partial<Deal>>(
  existing: Deal,
  patch: T
): T {
  const sanitized = { ...patch };
  const effectiveStage = sanitized.stage ?? existing.stage;

  if (
    effectiveStage === 'lost' &&
    'lossReason' in sanitized &&
    !sanitized.lossReason
  ) {
    delete sanitized.lossReason;
  }

  const nextLossReason = sanitized.lossReason ?? existing.lossReason;
  if (effectiveStage === 'lost' && !nextLossReason) {
    delete sanitized.stage;
  }
  return sanitized;
}

function migrateKieSettingsStorage(): {
  kieSettings: KieSettings;
  kieVerified: boolean;
} {
  let publicMeta: KieSettingsPublic = {
    baseUrl: DEFAULT_KIE_SETTINGS.baseUrl,
    model: DEFAULT_KIE_SETTINGS.model,
    tier: DEFAULT_KIE_SETTINGS.tier,
    rememberKey: false,
  };

  // 1. Read V2 public settings if present
  const rawPublic = safeGet('local', CSO_STORAGE_KEYS.kiePublic);
  if (rawPublic !== null) {
    try {
      const parsed = JSON.parse(rawPublic) as Record<string, unknown>;
      if (isPlainObject(parsed)) {
        // If someone manually injected apiKey into cso.kie.public, migrate it out
        if (isNonEmptyString(parsed.apiKey)) {
          const strayKey = parsed.apiKey.trim();
          safeSet('session', CSO_STORAGE_KEYS.kieSessionKey, strayKey);
        }
        publicMeta = {
          baseUrl: isNonEmptyString(parsed.baseUrl)
            ? parsed.baseUrl.trim()
            : DEFAULT_KIE_SETTINGS.baseUrl,
          model: isNonEmptyString(parsed.model)
            ? parsed.model.trim()
            : DEFAULT_KIE_SETTINGS.model,
          tier:
            typeof parsed.tier === 'string' &&
            (VALID_KIE_TIERS as readonly string[]).includes(parsed.tier)
              ? (parsed.tier as KieTier)
              : DEFAULT_KIE_SETTINGS.tier,
          rememberKey: Boolean(parsed.rememberKey),
        };
      }
    } catch {
      // Never persist potentially sensitive key settings into localStorage corrupt snapshots
      safeRemove('local', CSO_STORAGE_KEYS.kiePublic);
    }
  }

  // 2. Migrate legacy crystal_sales_os_kie_v1 (atomic move apiKey -> sessionStorage BEFORE stripping localStorage)
  const rawLegacyKie = safeGet('local', LEGACY_STORAGE_KEYS.kie);
  let inMemoryFallbackKey = '';

  if (rawLegacyKie !== null) {
    try {
      const parsedLegacy = JSON.parse(rawLegacyKie) as Record<string, unknown>;
      if (isPlainObject(parsedLegacy)) {
        const legacyKey =
          typeof parsedLegacy.apiKey === 'string'
            ? parsedLegacy.apiKey.trim()
            : '';

        if (isNonEmptyString(parsedLegacy.baseUrl)) {
          publicMeta.baseUrl = parsedLegacy.baseUrl.trim();
        }
        if (isNonEmptyString(parsedLegacy.model)) {
          publicMeta.model = parsedLegacy.model.trim();
        }
        if (
          typeof parsedLegacy.tier === 'string' &&
          (VALID_KIE_TIERS as readonly string[]).includes(parsedLegacy.tier)
        ) {
          publicMeta.tier = parsedLegacy.tier as KieTier;
        }

        if (legacyKey) {
          // Step A: write to sessionStorage (or in-memory session fallback inside safeSet)
          safeSet('session', CSO_STORAGE_KEYS.kieSessionKey, legacyKey);
          // Step B: verify read-back before removing from localStorage
          const verifiedSessionKey = safeGet(
            'session',
            CSO_STORAGE_KEYS.kieSessionKey
          );
          if (verifiedSessionKey !== legacyKey) {
            inMemoryFallbackKey = legacyKey;
          }
          // Always strip secret from localStorage even if sessionStorage is restricted
          safeRemove('local', LEGACY_STORAGE_KEYS.kie);
        } else {
          safeRemove('local', LEGACY_STORAGE_KEYS.kie);
        }
      } else {
        safeRemove('local', LEGACY_STORAGE_KEYS.kie);
      }
    } catch {
      // Never persist legacy key payloads into localStorage corrupt snapshots
      safeRemove('local', LEGACY_STORAGE_KEYS.kie);
    }
  }

  // Always remove legacy kieVerified flag from localStorage
  safeRemove('local', LEGACY_STORAGE_KEYS.kieVerified);

  // 3. Resolve active apiKey from sessionStorage (or persisted local key ONLY if rememberKey === true)
  let resolvedApiKey =
    safeGet('session', CSO_STORAGE_KEYS.kieSessionKey)?.trim() ||
    inMemoryFallbackKey;

  if (!resolvedApiKey && publicMeta.rememberKey) {
    const persisted =
      safeGet('local', CSO_STORAGE_KEYS.kiePersistKey)?.trim() || '';
    if (persisted) {
      resolvedApiKey = persisted;
      safeSet('session', CSO_STORAGE_KEYS.kieSessionKey, persisted);
    }
  }

  if (!publicMeta.rememberKey) {
    safeRemove('local', CSO_STORAGE_KEYS.kiePersistKey);
  }

  // If no key exists in this session (e.g. tab reopened with rememberKey: false), reset tier to 'demo'
  const effectiveTier: KieTier = resolvedApiKey
    ? publicMeta.tier && publicMeta.tier !== 'demo'
      ? publicMeta.tier
      : 'byok'
    : 'demo';

  const cleanPublic: KieSettingsPublic = {
    baseUrl: publicMeta.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
    model: publicMeta.model || DEFAULT_KIE_SETTINGS.model,
    tier: effectiveTier,
    rememberKey: Boolean(publicMeta.rememberKey && resolvedApiKey),
  };

  safeSet('local', CSO_STORAGE_KEYS.kiePublic, JSON.stringify(cleanPublic));

  return {
    kieSettings: {
      apiKey: resolvedApiKey,
      model: cleanPublic.model || DEFAULT_KIE_SETTINGS.model,
      baseUrl: cleanPublic.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
      tier: effectiveTier,
      rememberKey: cleanPublic.rememberKey,
    },
    kieVerified: false,
  };
}

function buildDefaultWorkspace(nowIso: string): PersistedWorkspaceV2 {
  return {
    schemaVersion: SCHEMA_VERSION,
    persona: { ...EMPTY_PERSONA },
    deals: migrateDeals(INITIAL_DEALS, nowIso),
    packageTier: 'full',
    coachingChecks: {},
    roleplayHistory: migrateRoleplayHistory(INITIAL_ROLEPLAY_HISTORY, nowIso),
  };
}

export function runMigrations(now: Date = new Date()): MigrationBootResult {
  const safeNow =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const nowIso = safeNow.toISOString();
  const nowMs = safeNow.getTime();
  const corruptKeysSaved: string[] = [];

  // 1. Migrate Kie settings & enforce strict apiKey storage separation first
  const { kieSettings, kieVerified } = migrateKieSettingsStorage();

  // 2. Check V2 cso.workspace first
  const rawWorkspace = safeGet('local', CSO_STORAGE_KEYS.workspace);
  if (rawWorkspace !== null) {
    try {
      const parsed = JSON.parse(rawWorkspace) as Record<string, unknown>;
      if (!isPlainObject(parsed)) {
        throw new Error('Workspace root is not an object');
      }

      // If legacy coachingChecks in localStorage has newer flags from /team, merge cleanly
      let extraChecks: Record<string, boolean> = {};
      const legacyChecksRaw = safeGet('local', LEGACY_STORAGE_KEYS.coachingChecks);
      if (legacyChecksRaw) {
        try {
          extraChecks = migrateCoachingChecks(JSON.parse(legacyChecksRaw));
        } catch {
          // Ignore malformed legacy coachingChecks mirror
        }
      }

      const migratedDeals = Array.isArray(parsed.deals)
        ? migrateDeals(parsed.deals, nowIso)
        : migrateDeals(INITIAL_DEALS, nowIso);

      const workspace: PersistedWorkspaceV2 = {
        schemaVersion: SCHEMA_VERSION,
        persona: migratePersona(parsed.persona),
        deals: migratedDeals,
        packageTier:
          parsed.packageTier === 'core' || parsed.packageTier === 'full'
            ? parsed.packageTier
            : 'full',
        coachingChecks: {
          ...migrateCoachingChecks(parsed.coachingChecks),
          ...extraChecks,
        },
        roleplayHistory: Array.isArray(parsed.roleplayHistory)
          ? migrateRoleplayHistory(parsed.roleplayHistory, nowIso)
          : migrateRoleplayHistory(INITIAL_ROLEPLAY_HISTORY, nowIso),
      };

      // Write back if upgraded from v1 or had legacy keys remaining
      if (
        parsed.schemaVersion !== SCHEMA_VERSION ||
        'kieSettings' in parsed ||
        'apiKey' in parsed
      ) {
        safeSet('local', CSO_STORAGE_KEYS.workspace, JSON.stringify(workspace));
      }

      // Clean up legacy non-coaching keys if any lingered
      safeRemove('local', LEGACY_STORAGE_KEYS.persona);
      safeRemove('local', LEGACY_STORAGE_KEYS.deals);
      safeRemove('local', LEGACY_STORAGE_KEYS.tier);

      return { workspace, kieSettings, kieVerified, corruptKeysSaved };
    } catch {
      corruptKeysSaved.push(saveCorruptSnapshot(rawWorkspace, nowMs));
      safeRemove('local', CSO_STORAGE_KEYS.workspace);
      const cleanDefault = buildDefaultWorkspace(nowIso);
      safeSet('local', CSO_STORAGE_KEYS.workspace, JSON.stringify(cleanDefault));
      return {
        workspace: cleanDefault,
        kieSettings,
        kieVerified,
        corruptKeysSaved,
      };
    }
  }

  // 3. No cso.workspace yet -> inspect legacy v1 keys
  const rawLegacyPersona = safeGet('local', LEGACY_STORAGE_KEYS.persona);
  const rawLegacyDeals = safeGet('local', LEGACY_STORAGE_KEYS.deals);
  const rawLegacyTier = safeGet('local', LEGACY_STORAGE_KEYS.tier);
  const rawLegacyChecks = safeGet('local', LEGACY_STORAGE_KEYS.coachingChecks);

  let persona: BusinessPersona = { ...EMPTY_PERSONA };
  if (rawLegacyPersona !== null) {
    try {
      persona = migratePersona(JSON.parse(rawLegacyPersona));
    } catch {
      corruptKeysSaved.push(
        saveCorruptSnapshot(rawLegacyPersona, nowMs, 'persona')
      );
    }
  }

  let deals: Deal[] = migrateDeals(INITIAL_DEALS, nowIso);
  if (rawLegacyDeals !== null) {
    try {
      const parsedDeals = JSON.parse(rawLegacyDeals);
      if (!Array.isArray(parsedDeals)) {
        throw new Error('Legacy deals is not an array');
      }
      const migrated = migrateDeals(parsedDeals, nowIso);
      if (migrated.length > 0 || parsedDeals.length === 0) {
        deals = migrated.length > 0 ? migrated : deals;
      }
    } catch {
      corruptKeysSaved.push(
        saveCorruptSnapshot(rawLegacyDeals, nowMs, 'deals')
      );
    }
  }

  const packageTier: PackageTier =
    rawLegacyTier === 'core' || rawLegacyTier === 'full'
      ? rawLegacyTier
      : 'full';

  let coachingChecks: Record<string, boolean> = {};
  if (rawLegacyChecks !== null) {
    try {
      coachingChecks = migrateCoachingChecks(JSON.parse(rawLegacyChecks));
    } catch {
      corruptKeysSaved.push(
        saveCorruptSnapshot(rawLegacyChecks, nowMs, 'coachingChecks')
      );
    }
  }

  const workspace: PersistedWorkspaceV2 = {
    schemaVersion: SCHEMA_VERSION,
    persona,
    deals,
    packageTier,
    coachingChecks,
    roleplayHistory: migrateRoleplayHistory(INITIAL_ROLEPLAY_HISTORY, nowIso),
  };

  safeSet('local', CSO_STORAGE_KEYS.workspace, JSON.stringify(workspace));
  if (safeGet('local', CSO_STORAGE_KEYS.workspace) !== null) {
    safeRemove('local', LEGACY_STORAGE_KEYS.persona);
    safeRemove('local', LEGACY_STORAGE_KEYS.deals);
    safeRemove('local', LEGACY_STORAGE_KEYS.tier);
  }

  return { workspace, kieSettings, kieVerified, corruptKeysSaved };
}
