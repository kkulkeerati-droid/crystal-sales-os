import { INITIAL_DEALS, INITIAL_ROLEPLAY_HISTORY } from './mock-data';
import { localTodayIsoDate } from './formatters';
import {
  buildInitialCoachingPlans,
  buildInitialCrmDrafts,
  buildInitialDealOutcomes,
  buildInitialMeetingRecords,
} from './seedMeetings';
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
  type AiProvider,
  type BantFlags,
  type BusinessPersona,
  type CaseStudy,
  type CoachingPlan,
  type ConfidenceLevel,
  type CrmDraft,
  type CrmDraftFieldChange,
  type CrmDraftStatus,
  type CrmName,
  type Deal,
  type DealActivity,
  type DealOutcome,
  type DealStage,
  type KieSettings,
  type KieSettingsPublic,
  type KieTier,
  type KnowledgeBase,
  type LeadTemp,
  type LossReason,
  type MeetingObjection,
  type MeetingRecord,
  type MeetingSkillKey,
  type MeetingStage,
  type ObjectionCategory,
  type OnboardingConfig,
  type PackageTier,
  type PrepBrief,
  type PrepBriefItem,
  type PrepSourceType,
  type ProductFile,
  type RoleplayRecord,
  type StuckQuestion,
} from './types';

export const MAX_DEAL_ACTIVITIES = 50;
export const MAX_ROLEPLAY_PER_BUCKET = 15;
export const MAX_PRODUCT_FILE_BYTES = 200 * 1024; // 200 KB text cap
export const MAX_TRANSCRIPT_BYTES = 100 * 1024; // 100 KB text cap

export const EMPTY_KNOWLEDGE_BASE: KnowledgeBase = {
  websiteUrl: '',
  fanpageUrl: '',
  productFiles: [],
  caseStudies: [],
};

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
  provider: 'kie',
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

const VALID_AI_PROVIDERS: readonly AiProvider[] = [
  'gemini',
  'kie',
  'openai',
] as const;

function inferAiProvider(
  rawProvider: unknown,
  apiKey?: string,
  baseUrl?: string
): AiProvider {
  if (apiKey?.trim().startsWith('AIza')) return 'gemini';
  if (
    typeof rawProvider === 'string' &&
    (VALID_AI_PROVIDERS as readonly string[]).includes(rawProvider)
  ) {
    return rawProvider as AiProvider;
  }
  if (baseUrl?.includes('openai.com')) return 'openai';
  return 'kie';
}

const VALID_CRM_NAMES: readonly CrmName[] = [
  'hubspot',
  'salesforce',
  'pipedrive',
  'zoho',
  'gsheet',
  'excel',
  'other',
] as const;

const VALID_MEETING_STAGES: readonly MeetingStage[] = [
  'first',
  'proposal',
] as const;

const VALID_OBJECTION_CATEGORIES: readonly ObjectionCategory[] = [
  'price',
  'product',
  'competitor',
  'timing',
  'trust',
  'other',
] as const;

const VALID_SKILL_KEYS: readonly MeetingSkillKey[] = [
  'discovery',
  'objection',
  'closing',
  'rapport',
] as const;

const VALID_DRAFT_STATUSES: readonly CrmDraftStatus[] = [
  'draft',
  'applied',
  'dismissed',
] as const;

const VALID_PREP_SOURCES: readonly PrepSourceType[] = [
  'url',
  'pasted',
  'hypothesis',
] as const;

const VALID_CONFIDENCE_LEVELS: readonly ConfidenceLevel[] = [
  'low',
  'medium',
  'high',
] as const;

export interface PersistedWorkspaceV2 {
  schemaVersion: typeof SCHEMA_VERSION;
  persona: BusinessPersona;
  deals: Deal[];
  packageTier: PackageTier;
  coachingChecks: Record<string, boolean>;
  roleplayHistory: RoleplayRecord[];
  onboarding: OnboardingConfig | null;
  knowledge: KnowledgeBase;
  meetingRecords: MeetingRecord[];
  crmDrafts: CrmDraft[];
  outcomes: DealOutcome[];
  coachingPlans: CoachingPlan[];
  actionedInsightIds: string[];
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

export function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.byteLength(str, 'utf8');
  }
  return str.length * 2;
}

export function truncateUtf8Bytes(str: string, maxBytes: number): string {
  if (utf8ByteLength(str) <= maxBytes) return str;
  let low = 0;
  let high = str.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (utf8ByteLength(str.slice(0, mid)) <= maxBytes) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return str.slice(0, low);
}

export function normalizeHttpsUrl(raw: unknown): {
  value: string;
  valid: boolean;
} {
  if (typeof raw !== 'string') return { value: '', valid: true };
  const trimmed = raw.trim();
  if (!trimmed) return { value: '', valid: true };

  // Block dangerous schemes
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { value: trimmed, valid: false };
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { value: trimmed, valid: false };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { value: trimmed, valid: false };
    }
    return { value: parsed.toString(), valid: true };
  } catch {
    return { value: trimmed, valid: false };
  }
}

function clampScore(val: unknown, fallback = 70): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function sanitizeStringArray(raw: unknown, maxItems = 50): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, maxItems);
}

export function migratePrepBrief(
  raw: unknown,
  fallbackNowIso: string = new Date().toISOString()
): PrepBrief | undefined {
  if (!isPlainObject(raw)) return undefined;
  const company = typeof raw.company === 'string' ? raw.company.trim() : '';
  if (!company) return undefined;

  const parseItems = (arr: unknown): PrepBriefItem[] => {
    if (!Array.isArray(arr)) return [];
    const items: PrepBriefItem[] = [];
    for (const entry of arr) {
      if (!isPlainObject(entry) || !isNonEmptyString(entry.text)) continue;
      const source: PrepSourceType =
        typeof entry.source === 'string' &&
        (VALID_PREP_SOURCES as readonly string[]).includes(entry.source)
          ? (entry.source as PrepSourceType)
          : 'hypothesis';
      const confidence: ConfidenceLevel =
        typeof entry.confidence === 'string' &&
        (VALID_CONFIDENCE_LEVELS as readonly string[]).includes(entry.confidence)
          ? (entry.confidence as ConfidenceLevel)
          : 'medium';
      items.push({
        text: entry.text.trim(),
        source,
        confidence,
        ...(entry.needsVerification !== undefined
          ? { needsVerification: Boolean(entry.needsVerification) }
          : {}),
      });
    }
    return items.slice(0, 20);
  };

  const urlNorm = normalizeHttpsUrl(raw.url);

  return {
    id: isNonEmptyString(raw.id) ? raw.id.trim() : `brief-${Date.now()}`,
    company,
    ...(urlNorm.valid && urlNorm.value ? { url: urlNorm.value } : {}),
    generatedAt: isValidIsoTimestamp(raw.generatedAt)
      ? raw.generatedAt
      : fallbackNowIso,
    ...(isNonEmptyString(raw.dealId) ? { dealId: raw.dealId.trim() } : {}),
    snapshot: parseItems(raw.snapshot),
    likelyPains: parseItems(raw.likelyPains),
    talkingPoints: parseItems(raw.talkingPoints),
    questionsToAsk: parseItems(raw.questionsToAsk),
    suggestedProductNames: sanitizeStringArray(raw.suggestedProductNames, 20),
    suggestedCaseStudyIds: sanitizeStringArray(raw.suggestedCaseStudyIds, 20),
  };
}

export function migrateOnboarding(raw: unknown): OnboardingConfig | null {
  if (!isPlainObject(raw)) return null;
  const rawTeam = Number(raw.teamSize);
  const teamSize = Number.isFinite(rawTeam)
    ? Math.max(1, Math.min(500, Math.round(rawTeam)))
    : 5;
  const hasExistingCrm = Boolean(raw.hasExistingCrm);
  const crmName: CrmName | undefined =
    hasExistingCrm &&
    typeof raw.crmName === 'string' &&
    (VALID_CRM_NAMES as readonly string[]).includes(raw.crmName)
      ? (raw.crmName as CrmName)
      : hasExistingCrm
      ? 'other'
      : undefined;

  return {
    ...(isValidIsoTimestamp(raw.completedAt)
      ? { completedAt: raw.completedAt }
      : {}),
    ...(isValidIsoTimestamp(raw.skippedAt) ? { skippedAt: raw.skippedAt } : {}),
    industryPreset: isNonEmptyString(raw.industryPreset)
      ? raw.industryPreset.trim()
      : 'b2b-saas',
    teamSize,
    hasExistingCrm,
    ...(crmName ? { crmName } : {}),
    wantsApiSync: Boolean(hasExistingCrm && raw.wantsApiSync),
  };
}

export function migrateKnowledgeBase(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): KnowledgeBase {
  if (!isPlainObject(raw)) {
    return {
      websiteUrl: '',
      fanpageUrl: '',
      productFiles: [],
      caseStudies: [],
    };
  }

  const webNorm = normalizeHttpsUrl(raw.websiteUrl);
  const fbNorm = normalizeHttpsUrl(raw.fanpageUrl);

  const productFiles: ProductFile[] = [];
  if (Array.isArray(raw.productFiles)) {
    raw.productFiles.forEach((item, idx) => {
      if (!isPlainObject(item)) return;
      const name = isNonEmptyString(item.name) ? item.name.trim() : '';
      const rawText = typeof item.text === 'string' ? item.text : '';
      if (!name || !rawText.trim()) return;
      productFiles.push({
        id: isNonEmptyString(item.id) ? item.id.trim() : `pf-mig-${idx + 1}`,
        name,
        text: truncateUtf8Bytes(rawText, MAX_PRODUCT_FILE_BYTES),
        addedAt: isValidIsoTimestamp(item.addedAt) ? item.addedAt : nowIso,
      });
    });
  }

  const caseStudies: CaseStudy[] = [];
  if (Array.isArray(raw.caseStudies)) {
    raw.caseStudies.forEach((item, idx) => {
      if (!isPlainObject(item)) return;
      const customer = isNonEmptyString(item.customer)
        ? item.customer.trim()
        : '';
      const problem = isNonEmptyString(item.problem) ? item.problem.trim() : '';
      const solution = isNonEmptyString(item.solution)
        ? item.solution.trim()
        : '';
      const result = isNonEmptyString(item.result) ? item.result.trim() : '';
      if (!customer || (!problem && !solution && !result)) return;
      const productIds = sanitizeStringArray(item.productIds, 20);
      caseStudies.push({
        id: isNonEmptyString(item.id) ? item.id.trim() : `cs-mig-${idx + 1}`,
        customer,
        ...(isNonEmptyString(item.industry)
          ? { industry: item.industry.trim() }
          : {}),
        problem,
        solution,
        result,
        ...(productIds.length > 0 ? { productIds } : {}),
      });
    });
  }

  return {
    websiteUrl: webNorm.valid ? webNorm.value : '',
    fanpageUrl: fbNorm.valid ? fbNorm.value : '',
    productFiles: productFiles.slice(0, 30),
    caseStudies: caseStudies.slice(0, 50),
  };
}

export function migrateMeetingRecords(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): MeetingRecord[] {
  if (!Array.isArray(raw)) return [];
  const list: MeetingRecord[] = [];

  raw.forEach((item, idx) => {
    if (!isPlainObject(item)) return;
    const rawMom = isPlainObject(item.mom) ? item.mom : {};
    const summary = isNonEmptyString(rawMom.summary)
      ? rawMom.summary.trim()
      : '';
    if (!summary) return;

    const stage: MeetingStage =
      typeof item.stage === 'string' &&
      (VALID_MEETING_STAGES as readonly string[]).includes(item.stage)
        ? (item.stage as MeetingStage)
        : 'first';

    const objections: MeetingObjection[] = [];
    if (Array.isArray(item.objections)) {
      for (const obj of item.objections) {
        if (!isPlainObject(obj) || !isNonEmptyString(obj.text)) continue;
        const category: ObjectionCategory =
          typeof obj.category === 'string' &&
          (VALID_OBJECTION_CATEGORIES as readonly string[]).includes(
            obj.category
          )
            ? (obj.category as ObjectionCategory)
            : 'other';
        objections.push({
          text: obj.text.trim(),
          category,
          ...(isNonEmptyString(obj.productId)
            ? { productId: obj.productId.trim() }
            : {}),
        });
      }
    }

    const stuckQuestions: StuckQuestion[] = [];
    if (Array.isArray(item.stuckQuestions)) {
      for (const sq of item.stuckQuestions) {
        if (!isPlainObject(sq) || !isNonEmptyString(sq.question)) continue;
        stuckQuestions.push({
          question: sq.question.trim(),
          answered: Boolean(sq.answered),
          ...(isNonEmptyString(sq.productId)
            ? { productId: sq.productId.trim() }
            : {}),
        });
      }
    }

    const rawSkills = isPlainObject(item.skills) ? item.skills : {};
    const transcript =
      typeof item.transcript === 'string' && item.transcript.trim().length > 0
        ? truncateUtf8Bytes(item.transcript, MAX_TRANSCRIPT_BYTES)
        : undefined;

    const durationMin =
      typeof item.durationMin === 'number' &&
      Number.isFinite(item.durationMin) &&
      item.durationMin >= 0
        ? Math.round(item.durationMin)
        : undefined;

    list.push({
      id: isNonEmptyString(item.id) ? item.id.trim() : `rec-mig-${idx + 1}`,
      dealId: isNonEmptyString(item.dealId)
        ? item.dealId.trim()
        : 'unassigned',
      repId: isNonEmptyString(item.repId) ? item.repId.trim() : 'rep-nat',
      stage,
      recordedAt: isValidIsoTimestamp(item.recordedAt)
        ? item.recordedAt
        : nowIso,
      ...(durationMin !== undefined ? { durationMin } : {}),
      mom: {
        summary,
        painPoints: sanitizeStringArray(rawMom.painPoints, 20),
        ...(isNonEmptyString(rawMom.budget)
          ? { budget: rawMom.budget.trim() }
          : {}),
        decisionMakers: sanitizeStringArray(rawMom.decisionMakers, 15),
        nextSteps: sanitizeStringArray(rawMom.nextSteps, 15),
      },
      objections: objections.slice(0, 20),
      stuckQuestions: stuckQuestions.slice(0, 20),
      skills: {
        discovery: clampScore(rawSkills.discovery, 70),
        objection: clampScore(rawSkills.objection, 70),
        closing: clampScore(rawSkills.closing, 70),
        rapport: clampScore(rawSkills.rapport, 70),
      },
      ...(transcript ? { transcript } : {}),
    });
  });

  return list.slice(0, 200);
}

export function migrateCrmDrafts(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): CrmDraft[] {
  if (!Array.isArray(raw)) return [];
  const list: CrmDraft[] = [];

  raw.forEach((item, idx) => {
    if (!isPlainObject(item)) return;
    const recordId = isNonEmptyString(item.recordId)
      ? item.recordId.trim()
      : '';
    const dealId = isNonEmptyString(item.dealId) ? item.dealId.trim() : '';
    if (!recordId || !dealId) return;

    const status: CrmDraftStatus =
      typeof item.status === 'string' &&
      (VALID_DRAFT_STATUSES as readonly string[]).includes(item.status)
        ? (item.status as CrmDraftStatus)
        : 'draft';

    const changes: CrmDraftFieldChange[] = [];
    if (Array.isArray(item.changes)) {
      for (const ch of item.changes) {
        if (!isPlainObject(ch) || !isNonEmptyString(ch.field)) continue;
        changes.push({
          field: ch.field.trim(),
          label: isNonEmptyString(ch.label) ? ch.label.trim() : ch.field.trim(),
          before: typeof ch.before === 'string' ? ch.before : '-',
          after: typeof ch.after === 'string' ? ch.after : '-',
        });
      }
    }

    const suggestedStage =
      typeof item.suggestedStage === 'string' &&
      (VALID_STAGES as readonly string[]).includes(item.suggestedStage)
        ? (item.suggestedStage as DealStage)
        : undefined;

    const suggestedTemp =
      typeof item.suggestedTemp === 'string' &&
      (VALID_TEMPS as readonly string[]).includes(item.suggestedTemp)
        ? (item.suggestedTemp as LeadTemp)
        : undefined;

    const rawBant = isPlainObject(item.suggestedBant)
      ? item.suggestedBant
      : undefined;
    const suggestedBant: Partial<BantFlags> | undefined = rawBant
      ? {
          ...(rawBant.budget !== undefined
            ? { budget: Boolean(rawBant.budget) }
            : {}),
          ...(rawBant.authority !== undefined
            ? { authority: Boolean(rawBant.authority) }
            : {}),
          ...(rawBant.need !== undefined ? { need: Boolean(rawBant.need) } : {}),
          ...(rawBant.timeline !== undefined
            ? { timeline: Boolean(rawBant.timeline) }
            : {}),
        }
      : undefined;

    list.push({
      id: isNonEmptyString(item.id) ? item.id.trim() : `draft-mig-${idx + 1}`,
      recordId,
      dealId,
      createdAt: isValidIsoTimestamp(item.createdAt) ? item.createdAt : nowIso,
      status,
      ...(isValidIsoTimestamp(item.appliedAt)
        ? { appliedAt: item.appliedAt }
        : {}),
      summary: isNonEmptyString(item.summary)
        ? item.summary.trim()
        : 'ร่างอัปเดต CRM จากบันทึกประชุม A4',
      ...(suggestedStage ? { suggestedStage } : {}),
      ...(suggestedTemp ? { suggestedTemp } : {}),
      ...(isNonEmptyString(item.suggestedNextFollowUpDate)
        ? { suggestedNextFollowUpDate: item.suggestedNextFollowUpDate.trim() }
        : {}),
      ...(Array.isArray(item.suggestedPainPoints)
        ? { suggestedPainPoints: sanitizeStringArray(item.suggestedPainPoints, 20) }
        : {}),
      ...(isNonEmptyString(item.suggestedObjection)
        ? { suggestedObjection: item.suggestedObjection.trim() }
        : {}),
      ...(isNonEmptyString(item.suggestedNotes)
        ? { suggestedNotes: item.suggestedNotes.trim() }
        : {}),
      ...(suggestedBant ? { suggestedBant } : {}),
      changes,
    });
  });

  return list.slice(0, 200);
}

export function migrateDealOutcomes(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): DealOutcome[] {
  if (!Array.isArray(raw)) return [];
  const list: DealOutcome[] = [];

  for (const item of raw) {
    if (!isPlainObject(item) || !isNonEmptyString(item.dealId)) continue;
    const result =
      item.result === 'won' || item.result === 'lost' ? item.result : null;
    if (!result) continue;

    list.push({
      dealId: item.dealId.trim(),
      result,
      closedAt: isValidIsoTimestamp(item.closedAt) ? item.closedAt : nowIso,
      reasons: sanitizeStringArray(item.reasons, 10),
      evidenceRecordIds: sanitizeStringArray(item.evidenceRecordIds, 20),
      ...(isNonEmptyString(item.note) ? { note: item.note.trim() } : {}),
    });
  }

  return list.slice(0, 200);
}

export function migrateCoachingPlans(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): CoachingPlan[] {
  if (!Array.isArray(raw)) return [];
  const list: CoachingPlan[] = [];

  for (const item of raw) {
    if (!isPlainObject(item) || !isNonEmptyString(item.repId)) continue;
    const focusSkills = Array.isArray(item.focusSkills)
      ? item.focusSkills.filter(
          (k): k is MeetingSkillKey =>
            typeof k === 'string' &&
            (VALID_SKILL_KEYS as readonly string[]).includes(k)
        )
      : [];

    list.push({
      repId: item.repId.trim(),
      focusSkills: focusSkills.length > 0 ? focusSkills : ['objection', 'closing'],
      d30: sanitizeStringArray(item.d30, 10),
      d60: sanitizeStringArray(item.d60, 10),
      d90: sanitizeStringArray(item.d90, 10),
      basedOnRecordIds: sanitizeStringArray(item.basedOnRecordIds, 50),
      updatedAt: isValidIsoTimestamp(item.updatedAt) ? item.updatedAt : nowIso,
    });
  }

  return list.slice(0, 100);
}

export function migrateActionedInsightIds(raw: unknown): string[] {
  return Array.from(new Set(sanitizeStringArray(raw, 200)));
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

  const prepBrief = migratePrepBrief(raw.prepBrief, updatedAt);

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
    ...(prepBrief !== undefined ? { prepBrief } : {}),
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
    provider: DEFAULT_KIE_SETTINGS.provider,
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
        const parsedBaseUrl = isNonEmptyString(parsed.baseUrl)
          ? parsed.baseUrl.trim()
          : DEFAULT_KIE_SETTINGS.baseUrl;
        publicMeta = {
          baseUrl: parsedBaseUrl,
          model: isNonEmptyString(parsed.model)
            ? parsed.model.trim()
            : DEFAULT_KIE_SETTINGS.model,
          tier:
            typeof parsed.tier === 'string' &&
            (VALID_KIE_TIERS as readonly string[]).includes(parsed.tier)
              ? (parsed.tier as KieTier)
              : DEFAULT_KIE_SETTINGS.tier,
          provider: inferAiProvider(parsed.provider, undefined, parsedBaseUrl),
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
        if (
          typeof parsedLegacy.provider === 'string' &&
          (VALID_AI_PROVIDERS as readonly string[]).includes(parsedLegacy.provider)
        ) {
          publicMeta.provider = parsedLegacy.provider as AiProvider;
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

  const effectiveProvider = inferAiProvider(
    publicMeta.provider,
    resolvedApiKey,
    publicMeta.baseUrl
  );

  const cleanPublic: KieSettingsPublic = {
    baseUrl: publicMeta.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
    model: publicMeta.model || DEFAULT_KIE_SETTINGS.model,
    tier: effectiveTier,
    provider: effectiveProvider,
    rememberKey: Boolean(publicMeta.rememberKey && resolvedApiKey),
  };

  safeSet('local', CSO_STORAGE_KEYS.kiePublic, JSON.stringify(cleanPublic));

  return {
    kieSettings: {
      apiKey: resolvedApiKey,
      model: cleanPublic.model || DEFAULT_KIE_SETTINGS.model,
      baseUrl: cleanPublic.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
      tier: effectiveTier,
      provider: effectiveProvider,
      rememberKey: cleanPublic.rememberKey,
    },
    kieVerified: false,
  };
}

export function buildDefaultWorkspace(
  now: Date = new Date()
): PersistedWorkspaceV2 {
  const safeNow =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const nowIso = safeNow.toISOString();
  const deals = migrateDeals(INITIAL_DEALS, nowIso);
  const meetingRecords = buildInitialMeetingRecords(safeNow);
  return {
    schemaVersion: SCHEMA_VERSION,
    persona: { ...EMPTY_PERSONA },
    deals,
    packageTier: 'full',
    coachingChecks: {},
    roleplayHistory: migrateRoleplayHistory(INITIAL_ROLEPLAY_HISTORY, nowIso),
    onboarding: null,
    knowledge: {
      websiteUrl: '',
      fanpageUrl: '',
      productFiles: [],
      caseStudies: [],
    },
    meetingRecords,
    crmDrafts: buildInitialCrmDrafts(meetingRecords, deals, nowIso),
    outcomes: buildInitialDealOutcomes(safeNow),
    coachingPlans: buildInitialCoachingPlans(meetingRecords, nowIso),
    actionedInsightIds: [],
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

  // 2. Check V2 cso.workspace first (and fallback to legacy crystal-sales-os:v2 key)
  const rawPrimaryWorkspace = safeGet('local', CSO_STORAGE_KEYS.workspace);
  const rawAltWorkspace =
    rawPrimaryWorkspace === null
      ? safeGet('local', LEGACY_STORAGE_KEYS.workspaceV2Alt)
      : null;
  const rawWorkspace = rawPrimaryWorkspace ?? rawAltWorkspace;
  const cameFromAltKey = rawPrimaryWorkspace === null && rawAltWorkspace !== null;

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

      const hasMeetingRecords = Array.isArray(parsed.meetingRecords);
      const meetingRecords = hasMeetingRecords
        ? migrateMeetingRecords(parsed.meetingRecords, nowIso)
        : buildInitialMeetingRecords(safeNow);

      const hasCrmDrafts = Array.isArray(parsed.crmDrafts);
      const crmDrafts = hasCrmDrafts
        ? migrateCrmDrafts(parsed.crmDrafts, nowIso)
        : buildInitialCrmDrafts(meetingRecords, migratedDeals, nowIso);

      const hasOutcomes = Array.isArray(parsed.outcomes);
      const outcomes = hasOutcomes
        ? migrateDealOutcomes(parsed.outcomes, nowIso)
        : buildInitialDealOutcomes(safeNow);

      const hasCoachingPlans = Array.isArray(parsed.coachingPlans);
      const coachingPlans = hasCoachingPlans
        ? migrateCoachingPlans(parsed.coachingPlans, nowIso)
        : buildInitialCoachingPlans(meetingRecords, nowIso);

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
        onboarding:
          parsed.onboarding !== undefined
            ? migrateOnboarding(parsed.onboarding)
            : null,
        knowledge: migrateKnowledgeBase(parsed.knowledge, nowIso),
        meetingRecords,
        crmDrafts,
        outcomes,
        coachingPlans,
        actionedInsightIds: migrateActionedInsightIds(parsed.actionedInsightIds),
      };

      // Write back if upgraded from v1, migrated from alt key, missing new hub slices, or had secret keys
      if (
        cameFromAltKey ||
        parsed.schemaVersion !== SCHEMA_VERSION ||
        'kieSettings' in parsed ||
        'apiKey' in parsed ||
        !hasMeetingRecords ||
        !hasCrmDrafts ||
        !hasOutcomes ||
        !hasCoachingPlans ||
        parsed.knowledge === undefined ||
        parsed.onboarding === undefined
      ) {
        safeSet('local', CSO_STORAGE_KEYS.workspace, JSON.stringify(workspace));
      }

      if (cameFromAltKey) {
        safeRemove('local', LEGACY_STORAGE_KEYS.workspaceV2Alt);
      }

      // Clean up legacy non-coaching keys if any lingered
      safeRemove('local', LEGACY_STORAGE_KEYS.persona);
      safeRemove('local', LEGACY_STORAGE_KEYS.deals);
      safeRemove('local', LEGACY_STORAGE_KEYS.tier);

      return { workspace, kieSettings, kieVerified, corruptKeysSaved };
    } catch {
      corruptKeysSaved.push(saveCorruptSnapshot(rawWorkspace, nowMs));
      safeRemove('local', CSO_STORAGE_KEYS.workspace);
      if (cameFromAltKey) {
        safeRemove('local', LEGACY_STORAGE_KEYS.workspaceV2Alt);
      }
      const cleanDefault = buildDefaultWorkspace(safeNow);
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

  const meetingRecords = buildInitialMeetingRecords(safeNow);

  const workspace: PersistedWorkspaceV2 = {
    schemaVersion: SCHEMA_VERSION,
    persona,
    deals,
    packageTier,
    coachingChecks,
    roleplayHistory: migrateRoleplayHistory(INITIAL_ROLEPLAY_HISTORY, nowIso),
    onboarding: null,
    knowledge: {
      websiteUrl: '',
      fanpageUrl: '',
      productFiles: [],
      caseStudies: [],
    },
    meetingRecords,
    crmDrafts: buildInitialCrmDrafts(meetingRecords, deals, nowIso),
    outcomes: buildInitialDealOutcomes(safeNow),
    coachingPlans: buildInitialCoachingPlans(meetingRecords, nowIso),
    actionedInsightIds: [],
  };

  safeSet('local', CSO_STORAGE_KEYS.workspace, JSON.stringify(workspace));
  if (safeGet('local', CSO_STORAGE_KEYS.workspace) !== null) {
    safeRemove('local', LEGACY_STORAGE_KEYS.persona);
    safeRemove('local', LEGACY_STORAGE_KEYS.deals);
    safeRemove('local', LEGACY_STORAGE_KEYS.tier);
  }

  return { workspace, kieSettings, kieVerified, corruptKeysSaved };
}
