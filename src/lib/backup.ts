import {
  migrateCoachingChecks,
  migrateDeals,
  migratePersona,
  migrateRoleplayHistory,
} from './migrations';
import {
  SCHEMA_VERSION,
  type BackupSummary,
  type BackupValidationResult,
  type BusinessPersona,
  type Deal,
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

  // Strict 5-field whitelist (never spreads full store context or kieSettings)
  const whitelistedData = stripSecrets({
    persona: state.persona,
    deals: state.deals,
    packageTier: state.packageTier,
    coachingChecks: state.coachingChecks,
    roleplayHistory: state.roleplayHistory,
  });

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

  const exportedAt =
    typeof parsed.exportedAt === 'string' &&
    !Number.isNaN(Date.parse(parsed.exportedAt))
      ? parsed.exportedAt
      : new Date().toISOString();

  // Strip secrets across all nested objects and keep strictly the 5 whitelisted fields
  const strippedRaw = stripSecrets({
    persona: rawData.persona ?? {},
    deals: rawData.deals,
    packageTier: rawData.packageTier ?? 'full',
    coachingChecks: rawData.coachingChecks ?? {},
    roleplayHistory: rawData.roleplayHistory ?? [],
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
    },
  };

  const companyName = normalizedPersona.companyName.trim();
  const summary: BackupSummary = {
    schemaVersion: parsed.schemaVersion,
    exportedAt,
    dealCount: normalizedDeals.length,
    roleplayCount: normalizedRoleplay.length,
    sessionCount: normalizedRoleplay.length,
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
  };
}
