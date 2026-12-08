import {
  EMPTY_KNOWLEDGE_BASE,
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
  type PersistedWorkspaceV2,
} from './migrations';
import {
  SCHEMA_VERSION,
  type BackupSummary,
  type BackupValidationResult,
  type BusinessPersona,
  type CoachingPlan,
  type CrmDraft,
  type Deal,
  type DealOutcome,
  type KnowledgeBase,
  type MeetingRecord,
  type OnboardingConfig,
  type PackageTier,
  type RoleplayRecord,
  type WorkspaceBackupV1,
} from './types';

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024; // 5 MB

export const SECRET_KEY_PATTERN =
  /api.?key|authorization|bearer|token|secret/i;

export interface WorkspaceSnapshotInput {
  persona: BusinessPersona;
  deals: Deal[];
  packageTier: PackageTier;
  coachingChecks: Record<string, boolean>;
  roleplayHistory: RoleplayRecord[];
  onboarding?: OnboardingConfig | null;
  knowledge?: KnowledgeBase;
  meetingRecords?: MeetingRecord[];
  crmDrafts?: CrmDraft[];
  outcomes?: DealOutcome[];
  coachingPlans?: CoachingPlan[];
  actionedInsightIds?: string[];
}

export interface BackupDiffPreview {
  newDeals: number;
  updatedDeals: number;
  newMeetings: number;
  newCaseStudies: number;
  newProductFiles: number;
  newOutcomes: number;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return Buffer.byteLength(str, 'utf8');
}

export function stripSecrets<T>(input: T, seen = new WeakSet<object>()): T {
  if (input === null || input === undefined || typeof input !== 'object') {
    return input;
  }

  if (seen.has(input as object)) {
    return undefined as unknown as T;
  }
  seen.add(input as object);

  if (Array.isArray(input)) {
    return input.map((item) => stripSecrets(item, seen)) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (SECRET_KEY_PATTERN.test(key)) {
      continue;
    }
    out[key] = stripSecrets(value, seen);
  }
  return out as T;
}

export function formatBackupFilename(now: Date = new Date()): string {
  const safeDate =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const yyyy = safeDate.getFullYear();
  const mm = String(safeDate.getMonth() + 1).padStart(2, '0');
  const dd = String(safeDate.getDate()).padStart(2, '0');
  return `crystal-sales-os-backup-${yyyy}${mm}${dd}.json`;
}

export function buildWorkspaceBackup(
  state: WorkspaceSnapshotInput,
  now: Date = new Date()
): WorkspaceBackupV1 {
  const safeDate =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();

  // Strict field whitelist (never spreads full store context or kieSettings)
  const rawWhitelisted: WorkspaceBackupV1['data'] = {
    persona: state.persona,
    deals: state.deals,
    packageTier: state.packageTier,
    coachingChecks: state.coachingChecks,
    roleplayHistory: state.roleplayHistory,
    ...(state.onboarding !== undefined ? { onboarding: state.onboarding } : {}),
    ...(state.knowledge !== undefined ? { knowledge: state.knowledge } : {}),
    ...(state.meetingRecords !== undefined
      ? { meetingRecords: state.meetingRecords }
      : {}),
    ...(state.crmDrafts !== undefined ? { crmDrafts: state.crmDrafts } : {}),
    ...(state.outcomes !== undefined ? { outcomes: state.outcomes } : {}),
    ...(state.coachingPlans !== undefined
      ? { coachingPlans: state.coachingPlans }
      : {}),
    ...(state.actionedInsightIds !== undefined
      ? { actionedInsightIds: state.actionedInsightIds }
      : {}),
  };

  const whitelistedData = stripSecrets(rawWhitelisted);

  return {
    app: 'crystal-sales-os',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: safeDate.toISOString(),
    data: whitelistedData,
  };
}

export function validateBackup(raw: unknown): BackupValidationResult {
  if (raw === null || raw === undefined) {
    return { ok: false, error: 'ไม่พบข้อมูลไฟล์สำรอง กรุณาเลือกไฟล์ .json' };
  }

  let parsed: unknown;
  if (typeof raw === 'string') {
    if (utf8ByteLength(raw) > MAX_BACKUP_BYTES) {
      return {
        ok: false,
        error: 'ไฟล์สำรองมีขนาดเกิน 5 MB กรุณาเลือกไฟล์สำรองที่ถูกต้อง',
      };
    }
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        error: 'รูปแบบไฟล์ JSON ไม่ถูกต้องหรือไฟล์เสียหาย ไม่สามารถนำเข้าได้',
      };
    }
  } else if (isPlainObject(raw)) {
    let serialized = '';
    try {
      serialized = JSON.stringify(raw);
    } catch {
      return {
        ok: false,
        error: 'โครงสร้างข้อมูลในไฟล์สำรองไม่ถูกต้อง',
      };
    }
    if (utf8ByteLength(serialized) > MAX_BACKUP_BYTES) {
      return {
        ok: false,
        error: 'ไฟล์สำรองมีขนาดเกิน 5 MB กรุณาเลือกไฟล์สำรองที่ถูกต้อง',
      };
    }
    parsed = raw;
  } else {
    return {
      ok: false,
      error: 'รูปแบบไฟล์สำรองไม่ถูกต้อง กรุณาใช้ไฟล์ .json จาก Crystal Sales OS',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: 'โครงสร้างไฟล์สำรองไม่ถูกต้อง (ต้องเป็น JSON Object)',
    };
  }

  if (parsed.app !== 'crystal-sales-os') {
    return {
      ok: false,
      error: 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Crystal Sales OS',
    };
  }

  if (
    typeof parsed.schemaVersion !== 'number' ||
    !Number.isInteger(parsed.schemaVersion) ||
    parsed.schemaVersion < 1
  ) {
    return {
      ok: false,
      error: 'ไม่พบหมายเลขเวอร์ชันข้อมูล (schemaVersion) ที่ถูกต้องในไฟล์สำรอง',
    };
  }

  if (parsed.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `ไฟล์สำรองเป็นเวอร์ชันใหม่กว่า (${parsed.schemaVersion}) ระบบปัจจุบันรองรับถึงเวอร์ชัน ${SCHEMA_VERSION} กรุณาอัปเดตแอปก่อนนำเข้า`,
    };
  }

  if (!isPlainObject(parsed.data)) {
    return {
      ok: false,
      error: 'ไม่พบบล็อกข้อมูลหลัก (data) ในไฟล์สำรอง',
    };
  }

  const rawData = parsed.data;

  if (
    rawData.persona !== undefined &&
    rawData.persona !== null &&
    !isPlainObject(rawData.persona)
  ) {
    return {
      ok: false,
      error: 'รูปแบบข้อมูลโปรไฟล์ธุรกิจ (persona) ในไฟล์สำรองไม่ถูกต้อง',
    };
  }

  if (!Array.isArray(rawData.deals)) {
    return {
      ok: false,
      error: 'รูปแบบรายการดีล (deals) ในไฟล์สำรองไม่ถูกต้อง (ต้องเป็นรายการ Array)',
    };
  }

  for (let i = 0; i < rawData.deals.length; i += 1) {
    const item = rawData.deals[i];
    if (
      !isPlainObject(item) ||
      typeof item.company !== 'string' ||
      item.company.trim().length === 0
    ) {
      return {
        ok: false,
        error: `ข้อมูลดีลลำดับที่ ${i + 1} ในไฟล์สำรองไม่ถูกต้อง (ต้องระบุชื่อบริษัท)`,
      };
    }
    if (
      item.value !== undefined &&
      (typeof item.value !== 'number' || !Number.isFinite(item.value))
    ) {
      return {
        ok: false,
        error: `มูลค่าดีลลำดับที่ ${i + 1} ในไฟล์สำรองไม่ใช่ตัวเลขที่ถูกต้อง`,
      };
    }
  }

  if (
    rawData.packageTier !== undefined &&
    rawData.packageTier !== 'core' &&
    rawData.packageTier !== 'full'
  ) {
    return {
      ok: false,
      error: 'ข้อมูลระดับแพ็กเกจ (packageTier) ในไฟล์สำรองไม่ถูกต้อง',
    };
  }

  if (
    rawData.coachingChecks !== undefined &&
    rawData.coachingChecks !== null &&
    !isPlainObject(rawData.coachingChecks)
  ) {
    return {
      ok: false,
      error: 'ข้อมูลเช็กลิสต์การโค้ช (coachingChecks) ในไฟล์สำรองไม่ถูกต้อง',
    };
  }

  if (rawData.roleplayHistory !== undefined) {
    if (!Array.isArray(rawData.roleplayHistory)) {
      return {
        ok: false,
        error: 'ข้อมูลประวัติการฝึกซ้อม (roleplayHistory) ในไฟล์สำรองไม่ถูกต้อง',
      };
    }
    for (let i = 0; i < rawData.roleplayHistory.length; i += 1) {
      const rec = rawData.roleplayHistory[i];
      if (
        !isPlainObject(rec) ||
        typeof rec.userId !== 'string' ||
        !rec.userId.trim() ||
        typeof rec.industryId !== 'string' ||
        !rec.industryId.trim() ||
        typeof rec.score !== 'number' ||
        !Number.isFinite(rec.score)
      ) {
        return {
          ok: false,
          error: `ข้อมูลประวัติ Role-Play ลำดับที่ ${i + 1} ในไฟล์สำรองไม่ถูกต้อง`,
        };
      }
    }
  }

  if (
    rawData.onboarding !== undefined &&
    rawData.onboarding !== null &&
    !isPlainObject(rawData.onboarding)
  ) {
    return {
      ok: false,
      error: 'ข้อมูลการตั้งค่าเริ่มต้น (onboarding) ในไฟล์สำรองไม่ถูกต้อง',
    };
  }

  if (
    rawData.knowledge !== undefined &&
    rawData.knowledge !== null &&
    !isPlainObject(rawData.knowledge)
  ) {
    return {
      ok: false,
      error: 'ข้อมูลคลังความรู้ (knowledge) ในไฟล์สำรองไม่ถูกต้อง',
    };
  }

  if (rawData.meetingRecords !== undefined) {
    if (!Array.isArray(rawData.meetingRecords)) {
      return {
        ok: false,
        error: 'ข้อมูลบันทึกการประชุม (meetingRecords) ในไฟล์สำรองไม่ถูกต้อง',
      };
    }
    for (let i = 0; i < rawData.meetingRecords.length; i += 1) {
      const rec = rawData.meetingRecords[i];
      if (
        !isPlainObject(rec) ||
        typeof rec.id !== 'string' ||
        !rec.id.trim() ||
        !isPlainObject(rec.mom)
      ) {
        return {
          ok: false,
          error: `ข้อมูลบันทึกการประชุมลำดับที่ ${i + 1} ในไฟล์สำรองไม่ถูกต้อง`,
        };
      }
    }
  }

  if (rawData.crmDrafts !== undefined) {
    if (!Array.isArray(rawData.crmDrafts)) {
      return {
        ok: false,
        error: 'ข้อมูลร่างอัปเดต CRM (crmDrafts) ในไฟล์สำรองไม่ถูกต้อง',
      };
    }
    for (let i = 0; i < rawData.crmDrafts.length; i += 1) {
      const draft = rawData.crmDrafts[i];
      if (
        !isPlainObject(draft) ||
        typeof draft.id !== 'string' ||
        !draft.id.trim() ||
        typeof draft.dealId !== 'string'
      ) {
        return {
          ok: false,
          error: `ข้อมูลร่างอัปเดต CRM ลำดับที่ ${i + 1} ในไฟล์สำรองไม่ถูกต้อง`,
        };
      }
    }
  }

  if (rawData.outcomes !== undefined) {
    if (!Array.isArray(rawData.outcomes)) {
      return {
        ok: false,
        error: 'ข้อมูลผลลัพธ์ดีล (outcomes) ในไฟล์สำรองไม่ถูกต้อง',
      };
    }
    for (let i = 0; i < rawData.outcomes.length; i += 1) {
      const out = rawData.outcomes[i];
      if (
        !isPlainObject(out) ||
        typeof out.dealId !== 'string' ||
        !out.dealId.trim() ||
        (out.result !== 'won' && out.result !== 'lost')
      ) {
        return {
          ok: false,
          error: `ข้อมูลผลลัพธ์ดีลลำดับที่ ${i + 1} ในไฟล์สำรองไม่ถูกต้อง`,
        };
      }
    }
  }

  if (rawData.coachingPlans !== undefined) {
    if (!Array.isArray(rawData.coachingPlans)) {
      return {
        ok: false,
        error: 'ข้อมูลแผนโค้ชทีมขาย (coachingPlans) ในไฟล์สำรองไม่ถูกต้อง',
      };
    }
    for (let i = 0; i < rawData.coachingPlans.length; i += 1) {
      const plan = rawData.coachingPlans[i];
      if (
        !isPlainObject(plan) ||
        typeof plan.repId !== 'string' ||
        !plan.repId.trim()
      ) {
        return {
          ok: false,
          error: `ข้อมูลแผนโค้ชทีมขายลำดับที่ ${i + 1} ในไฟล์สำรองไม่ถูกต้อง`,
        };
      }
    }
  }

  if (rawData.actionedInsightIds !== undefined) {
    if (
      !Array.isArray(rawData.actionedInsightIds) ||
      rawData.actionedInsightIds.some((id) => typeof id !== 'string')
    ) {
      return {
        ok: false,
        error: 'ข้อมูลสถานะ Insight (actionedInsightIds) ในไฟล์สำรองไม่ถูกต้อง',
      };
    }
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' &&
    !Number.isNaN(Date.parse(parsed.exportedAt))
      ? parsed.exportedAt
      : new Date().toISOString();

  // Strip secrets across all nested objects and keep strictly whitelisted fields
  const strippedRaw = stripSecrets({
    persona: rawData.persona ?? {},
    deals: rawData.deals,
    packageTier: rawData.packageTier ?? 'full',
    coachingChecks: rawData.coachingChecks ?? {},
    roleplayHistory: rawData.roleplayHistory ?? [],
    ...(rawData.onboarding !== undefined
      ? { onboarding: rawData.onboarding }
      : {}),
    ...(rawData.knowledge !== undefined ? { knowledge: rawData.knowledge } : {}),
    ...(rawData.meetingRecords !== undefined
      ? { meetingRecords: rawData.meetingRecords }
      : {}),
    ...(rawData.crmDrafts !== undefined ? { crmDrafts: rawData.crmDrafts } : {}),
    ...(rawData.outcomes !== undefined ? { outcomes: rawData.outcomes } : {}),
    ...(rawData.coachingPlans !== undefined
      ? { coachingPlans: rawData.coachingPlans }
      : {}),
    ...(rawData.actionedInsightIds !== undefined
      ? { actionedInsightIds: rawData.actionedInsightIds }
      : {}),
  });

  const normalizedPersona = migratePersona(strippedRaw.persona);
  const normalizedDeals = migrateDeals(strippedRaw.deals, exportedAt);
  const normalizedTier: PackageTier =
    strippedRaw.packageTier === 'core' ? 'core' : 'full';
  const normalizedChecks = migrateCoachingChecks(strippedRaw.coachingChecks);
  const normalizedRoleplay = migrateRoleplayHistory(
    strippedRaw.roleplayHistory,
    exportedAt
  );
  const normalizedOnboarding =
    'onboarding' in strippedRaw
      ? migrateOnboarding(strippedRaw.onboarding)
      : undefined;
  const normalizedKnowledge =
    'knowledge' in strippedRaw
      ? migrateKnowledgeBase(strippedRaw.knowledge, exportedAt)
      : undefined;
  const normalizedMeetings =
    'meetingRecords' in strippedRaw
      ? migrateMeetingRecords(strippedRaw.meetingRecords, exportedAt)
      : undefined;
  const normalizedDrafts =
    'crmDrafts' in strippedRaw
      ? migrateCrmDrafts(strippedRaw.crmDrafts, exportedAt)
      : undefined;
  const normalizedOutcomes =
    'outcomes' in strippedRaw
      ? migrateDealOutcomes(strippedRaw.outcomes, exportedAt)
      : undefined;
  const normalizedPlans =
    'coachingPlans' in strippedRaw
      ? migrateCoachingPlans(strippedRaw.coachingPlans, exportedAt)
      : undefined;
  const normalizedActioned =
    'actionedInsightIds' in strippedRaw
      ? migrateActionedInsightIds(strippedRaw.actionedInsightIds)
      : undefined;

  const sanitizedBackup: WorkspaceBackupV1 = {
    app: 'crystal-sales-os',
    schemaVersion: parsed.schemaVersion,
    exportedAt,
    data: {
      persona: normalizedPersona,
      deals: normalizedDeals,
      packageTier: normalizedTier,
      coachingChecks: normalizedChecks,
      roleplayHistory: normalizedRoleplay,
      ...(normalizedOnboarding !== undefined
        ? { onboarding: normalizedOnboarding }
        : {}),
      ...(normalizedKnowledge !== undefined
        ? { knowledge: normalizedKnowledge }
        : {}),
      ...(normalizedMeetings !== undefined
        ? { meetingRecords: normalizedMeetings }
        : {}),
      ...(normalizedDrafts !== undefined ? { crmDrafts: normalizedDrafts } : {}),
      ...(normalizedOutcomes !== undefined
        ? { outcomes: normalizedOutcomes }
        : {}),
      ...(normalizedPlans !== undefined
        ? { coachingPlans: normalizedPlans }
        : {}),
      ...(normalizedActioned !== undefined
        ? { actionedInsightIds: normalizedActioned }
        : {}),
    },
  };

  const companyName = normalizedPersona.companyName.trim();
  const summary: BackupSummary = {
    schemaVersion: parsed.schemaVersion,
    exportedAt,
    dealCount: normalizedDeals.length,
    roleplayCount: normalizedRoleplay.length,
    sessionCount: normalizedRoleplay.length,
    meetingRecordCount: normalizedMeetings?.length ?? 0,
    caseStudyCount: normalizedKnowledge?.caseStudies.length ?? 0,
    productFileCount: normalizedKnowledge?.productFiles.length ?? 0,
    outcomeCount: normalizedOutcomes?.length ?? 0,
    crmDraftCount: normalizedDrafts?.length ?? 0,
    packageTier: normalizedTier,
    hasPersona: companyName.length > 0,
    companyName,
  };

  return {
    ok: true,
    backup: sanitizedBackup,
    summary,
  };
}

export function prepareBackupImport(
  backup: WorkspaceBackupV1,
  nowIso: string = new Date().toISOString()
): WorkspaceSnapshotInput {
  const cleanData: unknown = stripSecrets(backup?.data ?? {});
  const rawObj: Record<string, unknown> = isPlainObject(cleanData)
    ? cleanData
    : {};
  const anchorIso =
    typeof backup?.exportedAt === 'string' &&
    !Number.isNaN(Date.parse(backup.exportedAt))
      ? backup.exportedAt
      : nowIso;

  return {
    persona: migratePersona(rawObj.persona),
    deals: migrateDeals(rawObj.deals, anchorIso),
    packageTier: rawObj.packageTier === 'core' ? 'core' : 'full',
    coachingChecks: migrateCoachingChecks(rawObj.coachingChecks),
    roleplayHistory: migrateRoleplayHistory(rawObj.roleplayHistory, anchorIso),
    ...(rawObj.onboarding !== undefined
      ? { onboarding: migrateOnboarding(rawObj.onboarding) }
      : {}),
    ...(rawObj.knowledge !== undefined
      ? { knowledge: migrateKnowledgeBase(rawObj.knowledge, anchorIso) }
      : {}),
    ...(rawObj.meetingRecords !== undefined
      ? { meetingRecords: migrateMeetingRecords(rawObj.meetingRecords, anchorIso) }
      : {}),
    ...(rawObj.crmDrafts !== undefined
      ? { crmDrafts: migrateCrmDrafts(rawObj.crmDrafts, anchorIso) }
      : {}),
    ...(rawObj.outcomes !== undefined
      ? { outcomes: migrateDealOutcomes(rawObj.outcomes, anchorIso) }
      : {}),
    ...(rawObj.coachingPlans !== undefined
      ? { coachingPlans: migrateCoachingPlans(rawObj.coachingPlans, anchorIso) }
      : {}),
    ...(rawObj.actionedInsightIds !== undefined
      ? { actionedInsightIds: migrateActionedInsightIds(rawObj.actionedInsightIds) }
      : {}),
  };
}

function mergeByKey<T>(
  existing: T[],
  incoming: T[],
  getKey: (item: T) => string
): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(getKey(item), item);
  }
  for (const item of incoming) {
    map.set(getKey(item), item);
  }
  return Array.from(map.values());
}

export function computeBackupDiff(
  current: Pick<
    PersistedWorkspaceV2,
    'deals' | 'meetingRecords' | 'knowledge' | 'outcomes'
  >,
  incoming: WorkspaceSnapshotInput
): BackupDiffPreview {
  const existingDealIds = new Set(current.deals.map((d) => d.id));
  let newDeals = 0;
  let updatedDeals = 0;
  for (const d of incoming.deals) {
    if (existingDealIds.has(d.id)) updatedDeals += 1;
    else newDeals += 1;
  }

  const existingMeetingIds = new Set(current.meetingRecords.map((m) => m.id));
  const newMeetings = (incoming.meetingRecords ?? []).filter(
    (m) => !existingMeetingIds.has(m.id)
  ).length;

  const existingCaseIds = new Set(
    current.knowledge.caseStudies.map((c) => c.id)
  );
  const newCaseStudies = (incoming.knowledge?.caseStudies ?? []).filter(
    (c) => !existingCaseIds.has(c.id)
  ).length;

  const existingFileIds = new Set(
    current.knowledge.productFiles.map((f) => f.id)
  );
  const newProductFiles = (incoming.knowledge?.productFiles ?? []).filter(
    (f) => !existingFileIds.has(f.id)
  ).length;

  const existingOutcomeIds = new Set(current.outcomes.map((o) => o.dealId));
  const newOutcomes = (incoming.outcomes ?? []).filter(
    (o) => !existingOutcomeIds.has(o.dealId)
  ).length;

  return {
    newDeals,
    updatedDeals,
    newMeetings,
    newCaseStudies,
    newProductFiles,
    newOutcomes,
  };
}

export function mergeWorkspaceSnapshots(
  current: PersistedWorkspaceV2,
  incoming: WorkspaceSnapshotInput,
  nowIso: string = new Date().toISOString()
): PersistedWorkspaceV2 {
  const mergedPersona: BusinessPersona = {
    presetId: incoming.persona.presetId || current.persona.presetId,
    companyName: incoming.persona.companyName || current.persona.companyName,
    industry: incoming.persona.industry || current.persona.industry,
    productService:
      incoming.persona.productService || current.persona.productService,
    targetCustomer:
      incoming.persona.targetCustomer || current.persona.targetCustomer,
    priceRange: incoming.persona.priceRange || current.persona.priceRange,
    uniqueValue: incoming.persona.uniqueValue || current.persona.uniqueValue,
    commonObjections:
      incoming.persona.commonObjections || current.persona.commonObjections,
    salesTone: incoming.persona.salesTone || current.persona.salesTone,
  };

  const incomingKb = incoming.knowledge ?? EMPTY_KNOWLEDGE_BASE;
  const mergedKnowledge: KnowledgeBase = {
    websiteUrl: incomingKb.websiteUrl || current.knowledge.websiteUrl || '',
    fanpageUrl: incomingKb.fanpageUrl || current.knowledge.fanpageUrl || '',
    productFiles: mergeByKey(
      current.knowledge.productFiles,
      incomingKb.productFiles,
      (f) => f.id
    ),
    caseStudies: mergeByKey(
      current.knowledge.caseStudies,
      incomingKb.caseStudies,
      (c) => c.id
    ),
  };

  const mergedRoleplay = migrateRoleplayHistory(
    mergeByKey(current.roleplayHistory, incoming.roleplayHistory, (r) => r.id),
    nowIso
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    persona: mergedPersona,
    deals: mergeByKey(current.deals, incoming.deals, (d) => d.id),
    packageTier: incoming.packageTier ?? current.packageTier,
    coachingChecks: {
      ...current.coachingChecks,
      ...incoming.coachingChecks,
    },
    roleplayHistory: mergedRoleplay,
    onboarding:
      incoming.onboarding !== undefined
        ? incoming.onboarding ?? current.onboarding
        : current.onboarding,
    knowledge: mergedKnowledge,
    meetingRecords: mergeByKey(
      current.meetingRecords,
      incoming.meetingRecords ?? [],
      (m) => m.id
    ),
    crmDrafts: mergeByKey(
      current.crmDrafts,
      incoming.crmDrafts ?? [],
      (d) => d.id
    ),
    outcomes: mergeByKey(
      current.outcomes,
      incoming.outcomes ?? [],
      (o) => o.dealId
    ),
    coachingPlans: mergeByKey(
      current.coachingPlans,
      incoming.coachingPlans ?? [],
      (p) => p.repId
    ),
    actionedInsightIds: Array.from(
      new Set([
        ...current.actionedInsightIds,
        ...(incoming.actionedInsightIds ?? []),
      ])
    ),
  };
}
