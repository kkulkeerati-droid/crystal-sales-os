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
  prepareBackupImport,
  validateBackup as validateWorkspaceBackup,
} from './backup';
import { STAGE_LABELS, localTodayIsoDate } from './formatters';
import {
  INDUSTRY_PRESETS,
  buildDealsFromPreset,
  resolveActivePreset,
} from './industryPresets';
import { resolveAiMode } from './kieClient';
import { allocateQuoteNumber, formatQuoteNo } from './pricing';
import {
  DEFAULT_KIE_SETTINGS,
  EMPTY_PERSONA,
  MAX_DEAL_ACTIVITIES,
  appendRoleplayRecordCapped,
  applyDealActivityLog,
  applyDealStageMove,
  migrateCoachingChecks,
  migrateDeals,
  runMigrations,
  type PersistedWorkspaceV2,
} from './migrations';
import { INITIAL_DEALS, INITIAL_ROLEPLAY_HISTORY } from './mock-data';
import {
  CSO_STORAGE_KEYS,
  LEGACY_STORAGE_KEYS,
  clearKeysWithPrefix,
  isStorageUnavailable,
  onStorageAvailabilityChange,
  probeStorage,
  safeGet,
  safeRemove,
  safeSet,
} from './storage';
import {
  SCHEMA_VERSION,
  type ActivityKind,
  type AiMode,
  type BackupValidationResult,
  type BusinessPersona,
  type Deal,
  type DealStage,
  type DrawerType,
  type IndustryPreset,
  type KieSettings,
  type KieSettingsPublic,
  type LeadTemp,
  type LossReason,
  type PackageTier,
  type RolePlayRematch,
  type RoleplayRecord,
  type WorkspaceBackupV1,
} from './types';

export { DEFAULT_KIE_SETTINGS, EMPTY_PERSONA };

function sanitizeDealPatchForLossGuard<T extends Partial<Deal>>(
  existing: Deal,
  patch: T
): T {
  const sanitized = { ...patch };
  // Prevent bypassing mandatory lossReason when moving to lost
  if (
    sanitized.stage === 'lost' &&
    !sanitized.lossReason &&
    !existing.lossReason
  ) {
    delete sanitized.stage;
  }
  return sanitized;
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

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

export interface SalesOSContextValue {
  hydrated: boolean;
  storageBlocked: boolean;
  storageUnavailable: boolean;
  aiMode: AiMode;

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
  importBackup: (backup: WorkspaceBackupV1) => void;

  openDrawer: DrawerType;
  setOpenDrawer: React.Dispatch<React.SetStateAction<DrawerType>>;

  packageTier: PackageTier;
  setPackageTier: React.Dispatch<React.SetStateAction<PackageTier>>;
}

const SalesOSContext = createContext<SalesOSContextValue | null>(null);

export function SalesOSProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [storageBlocked, setStorageBlocked] = useState(false);
  const [persona, setPersona] = useState<BusinessPersona>(EMPTY_PERSONA);
  const [deals, setDealsState] = useState<Deal[]>(INITIAL_DEALS);
  const dealsRef = useRef<Deal[]>(INITIAL_DEALS);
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
  const [kieVerified, setKieVerified] = useState<boolean>(false);
  const [openDrawer, setOpenDrawer] = useState<DrawerType>('none');
  const [packageTier, setPackageTier] = useState<PackageTier>('full');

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
  const pendingQuoteNosRef = useRef<Map<string, string>>(new Map());

  // Client-only hydration & V1 -> V2 migration
  useEffect(() => {
    const unsubscribe = onStorageAvailabilityChange((unavailable) => {
      setStorageBlocked(unavailable);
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
      setKieSettingsState(boot.kieSettings);
      setKieVerified(boot.kieVerified);
    } catch {
      // Keep clean defaults if unexpected boot failure occurs
    } finally {
      setStorageBlocked(isStorageUnavailable());
      setHydrated(true);
    }

    return unsubscribe;
  }, [setDeals]);

  // Persist workspace (NEVER includes kieSettings or apiKey)
  useEffect(() => {
    if (!hydrated) return;
    const payload: PersistedWorkspaceV2 = {
      schemaVersion: SCHEMA_VERSION,
      persona,
      deals,
      packageTier,
      coachingChecks,
      roleplayHistory,
    };
    safeSet('local', CSO_STORAGE_KEYS.workspace, JSON.stringify(payload));
    safeSet(
      'local',
      LEGACY_STORAGE_KEYS.coachingChecks,
      JSON.stringify(coachingChecks)
    );
  }, [
    hydrated,
    persona,
    deals,
    packageTier,
    coachingChecks,
    roleplayHistory,
  ]);

  // Persist KieSettings strictly separating public metadata from session/persisted apiKey
  useEffect(() => {
    if (!hydrated) return;
    const trimmedKey = kieSettings.apiKey.trim();
    const shouldRemember = Boolean(kieSettings.rememberKey && trimmedKey);

    const publicMeta: KieSettingsPublic = {
      baseUrl: kieSettings.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
      model: kieSettings.model || DEFAULT_KIE_SETTINGS.model,
      tier: kieSettings.tier || 'demo',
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
      const publicMeta: KieSettingsPublic = {
        baseUrl: prev.baseUrl || DEFAULT_KIE_SETTINGS.baseUrl,
        model: prev.model || DEFAULT_KIE_SETTINGS.model,
        tier: 'demo',
        rememberKey: false,
      };
      safeSet('local', CSO_STORAGE_KEYS.kiePublic, JSON.stringify(publicMeta));
      return {
        ...prev,
        apiKey: '',
        tier: 'demo',
        rememberKey: false,
      };
    });
  }, []);

  const aiMode = useMemo<AiMode>(
    () => resolveAiMode(kieSettings, kieVerified),
    [kieSettings, kieVerified]
  );

  const activePreset = useMemo(() => resolveActivePreset(persona), [persona]);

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

  const assignDealQuoteNo = useCallback(
    (dealId: string, now: Date = new Date()): string => {
      const safeDate =
        now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
      if (!dealId) return formatQuoteNo(safeDate, 1);

      const current = dealsRef.current.find((d) => d.id === dealId);
      if (current?.quoteNo) {
        return current.quoteNo;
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
      const exists = dealsRef.current.some((d) => d.id === id);
      if (!exists) {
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
      return true;
    },
    [setDeals]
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
      },
      new Date()
    );
  }, [persona, deals, packageTier, coachingChecks, roleplayHistory]);

  const validateBackup = useCallback(
    (raw: unknown): BackupValidationResult => validateWorkspaceBackup(raw),
    []
  );

  const importBackup = useCallback(
    (backup: WorkspaceBackupV1) => {
      // Re-validate before mutating state; NEVER touches kieSettings or kieVerified
      const validation = validateWorkspaceBackup(backup);
      if (!validation.ok) return;

      const imported = prepareBackupImport(
        validation.backup,
        new Date().toISOString()
      );
      pendingQuoteNosRef.current.clear();
      setPersona(imported.persona);
      setDeals(imported.deals);
      setPackageTier(imported.packageTier);
      setCoachingChecks(imported.coachingChecks);
      setRoleplayHistory(imported.roleplayHistory);
    },
    [setDeals]
  );

  const value = useMemo<SalesOSContextValue>(
    () => ({
      hydrated,
      storageBlocked,
      storageUnavailable: storageBlocked,
      aiMode,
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
      openDrawer,
      setOpenDrawer,
      packageTier,
      setPackageTier,
    }),
    [
      hydrated,
      storageBlocked,
      aiMode,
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
      openDrawer,
      packageTier,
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
