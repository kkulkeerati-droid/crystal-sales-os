'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { INITIAL_DEALS } from './mock-data';
import {
  INDUSTRY_PRESETS,
  buildDealsFromPreset,
  resolveActivePreset,
} from './industryPresets';
import type {
  BusinessPersona,
  Deal,
  DrawerType,
  IndustryPreset,
  KieSettings,
  LeadTemp,
  PackageTier,
  RolePlayRematch,
} from './types';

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
};

const STORAGE_KEYS = {
  persona: 'crystal_sales_os_persona_v1',
  deals: 'crystal_sales_os_deals_v1',
  kie: 'crystal_sales_os_kie_v1',
  kieVerified: 'crystal_sales_os_kie_verified_v1',
  tier: 'crystal_sales_os_package_tier_v1',
} as const;

function todayIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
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

export interface SalesOSContextValue {
  hydrated: boolean;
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
  markDealContacted: (dealId: string) => void;
  importCsvDeals: (csvText: string) => { added: number; errors: number };
  exportMktAudienceCsv: (tempFilter?: LeadTemp | 'all') => string;

  rematchContext: RolePlayRematch | null;
  setRematchContext: React.Dispatch<React.SetStateAction<RolePlayRematch | null>>;

  kieSettings: KieSettings;
  setKieSettings: React.Dispatch<React.SetStateAction<KieSettings>>;
  kieVerified: boolean;
  setKieVerified: React.Dispatch<React.SetStateAction<boolean>>;

  openDrawer: DrawerType;
  setOpenDrawer: React.Dispatch<React.SetStateAction<DrawerType>>;

  packageTier: PackageTier;
  setPackageTier: React.Dispatch<React.SetStateAction<PackageTier>>;
}

const SalesOSContext = createContext<SalesOSContextValue | null>(null);

export function SalesOSProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [persona, setPersona] = useState<BusinessPersona>(EMPTY_PERSONA);
  const [deals, setDeals] = useState<Deal[]>(INITIAL_DEALS);
  const [rematchContext, setRematchContext] = useState<RolePlayRematch | null>(
    null
  );
  const [kieSettings, setKieSettings] =
    useState<KieSettings>(DEFAULT_KIE_SETTINGS);
  const [kieVerified, setKieVerified] = useState<boolean>(false);
  const [openDrawer, setOpenDrawer] = useState<DrawerType>('none');
  const [packageTier, setPackageTier] = useState<PackageTier>('full');

  // Safe client-only hydration from localStorage
  useEffect(() => {
    try {
      const savedPersona = window.localStorage.getItem(STORAGE_KEYS.persona);
      if (savedPersona) {
        const parsed = JSON.parse(savedPersona) as Partial<BusinessPersona>;
        setPersona({ ...EMPTY_PERSONA, ...parsed });
      }

      const savedDeals = window.localStorage.getItem(STORAGE_KEYS.deals);
      if (savedDeals) {
        const parsedDeals = JSON.parse(savedDeals) as Deal[];
        if (Array.isArray(parsedDeals) && parsedDeals.length > 0) {
          setDeals(parsedDeals);
        }
      }

      const savedKie = window.localStorage.getItem(STORAGE_KEYS.kie);
      if (savedKie) {
        const parsedKie = JSON.parse(savedKie) as Partial<KieSettings>;
        setKieSettings({ ...DEFAULT_KIE_SETTINGS, ...parsedKie });
      }

      const savedKieVerified = window.localStorage.getItem(STORAGE_KEYS.kieVerified);
      if (savedKieVerified === 'true') {
        setKieVerified(true);
      }

      const savedTier = window.localStorage.getItem(STORAGE_KEYS.tier);
      if (savedTier === 'core' || savedTier === 'full') {
        setPackageTier(savedTier);
      }
    } catch {
      // Ignore corrupted localStorage entries and keep clean defaults
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.persona, JSON.stringify(persona));
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, persona]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.deals, JSON.stringify(deals));
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, deals]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.kie, JSON.stringify(kieSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, kieSettings]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.kieVerified,
        kieVerified ? 'true' : 'false'
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, kieVerified]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.tier, packageTier);
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, packageTier]);

  const activePreset = useMemo(() => resolveActivePreset(persona), [persona]);

  const updatePersonaField = useCallback(
    (field: keyof BusinessPersona, value: string) => {
      setPersona((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const applyPreset = useCallback((presetId: string, syncSampleDeals = true) => {
    const found = INDUSTRY_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setPersona({ ...found.persona, presetId: found.id });
    if (syncSampleDeals) {
      const nextSeedDeals = buildDealsFromPreset(found);
      setDeals((prev) => {
        const customDeals = prev.filter(
          (d) => !d.id.startsWith('deal-0') && !d.id.startsWith('preset-')
        );
        return [...customDeals, ...nextSeedDeals];
      });
    }
  }, []);

  const loadPresetDeals = useCallback(
    (presetId?: string) => {
      const target = presetId
        ? INDUSTRY_PRESETS.find((p) => p.id === presetId) ?? activePreset
        : activePreset;
      const nextSeedDeals = buildDealsFromPreset(target);
      setDeals((prev) => {
        const customDeals = prev.filter(
          (d) => !d.id.startsWith('deal-0') && !d.id.startsWith('preset-')
        );
        return [...customDeals, ...nextSeedDeals];
      });
    },
    [activePreset]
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
      const today = todayIsoDate(0);
      const nextDate = todayIsoDate(3);
      const brandLabel = persona.companyName.trim() || activePreset.persona.companyName;

      const normalized: Deal = {
        id: input.id ?? `deal-${Date.now()}`,
        company: input.company.trim(),
        contactName: input.contactName?.trim() || 'ผู้ติดต่อหลัก',
        contactRole: input.contactRole?.trim() || 'Decision Maker',
        phone: input.phone?.trim() || '-',
        email: input.email?.trim() || '-',
        temp: input.temp ?? 'warm',
        stage: input.stage ?? 'discovery',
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
        objection: input.objection?.trim() || activePreset.roleplay.sampleObjection,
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
      };

      setDeals((prev) => {
        const idx = prev.findIndex((d) => d.id === normalized.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...prev[idx], ...input, id: normalized.id };
          return next;
        }
        return [normalized, ...prev];
      });

      return normalized;
    },
    [activePreset, persona.companyName]
  );

  const markDealContacted = useCallback((dealId: string) => {
    const today = todayIsoDate(0);
    const nextDate = todayIsoDate(3);
    setDeals((prev) =>
      prev.map((d) =>
        d.id === dealId
          ? {
              ...d,
              lastContactDate: today,
              nextFollowUpDate: nextDate,
              isOverdue: false,
            }
          : d
      )
    );
  }, []);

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

      lines.forEach((line, idx) => {
        const cols = parseCsvLine(line);
        // Skip header row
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
        const rawValue = Number((cols[7] || cols[3] || '180000').replace(/[^0-9.]/g, ''));

        newDeals.push({
          id: `deal-csv-${Date.now()}-${idx}`,
          company,
          contactName: cols[1] || 'ผู้ติดต่อใหม่',
          contactRole: cols[2] && cols[2] !== temp ? cols[2] : 'Manager',
          phone: cols[3] && cols[3].includes('-') ? cols[3] : '080-000-0000',
          email: cols[4] || '-',
          temp,
          stage: 'new',
          value: Number.isFinite(rawValue) && rawValue > 0 ? rawValue : activePreset.defaultDealValue,
          owner: cols[8] || 'ทีมขาย',
          lastContactDate: todayIsoDate(0),
          nextFollowUpDate: todayIsoDate(2),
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
        });
        added += 1;
      });

      if (newDeals.length > 0) {
        setDeals((prev) => [...newDeals, ...prev]);
      }

      return { added, errors };
    },
    [activePreset, persona.companyName, persona.productService]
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

      // UTF-8 BOM for clean Thai display in Excel
      return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
    },
    [deals]
  );

  const value = useMemo<SalesOSContextValue>(
    () => ({
      hydrated,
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
      markDealContacted,
      importCsvDeals,
      exportMktAudienceCsv,
      rematchContext,
      setRematchContext,
      kieSettings,
      setKieSettings,
      kieVerified,
      setKieVerified,
      openDrawer,
      setOpenDrawer,
      packageTier,
      setPackageTier,
    }),
    [
      hydrated,
      persona,
      activePreset,
      updatePersonaField,
      applyPreset,
      loadPresetDeals,
      clearPersona,
      completenessPct,
      deals,
      upsertDeal,
      markDealContacted,
      importCsvDeals,
      exportMktAudienceCsv,
      rematchContext,
      kieSettings,
      kieVerified,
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
