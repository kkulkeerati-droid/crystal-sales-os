'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  Globe,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { formatNumber } from '@/lib/formatters';
import { INDUSTRY_CATEGORIES, INDUSTRY_PRESETS } from '@/lib/industryPresets';
import {
  MAX_PRODUCT_FILE_BYTES,
  normalizeHttpsUrl,
  utf8ByteLength,
} from '@/lib/migrations';
import { TEAM_REPS } from '@/lib/mock-data';
import { isKnowledgeBaseEmpty } from '@/lib/selectors';
import { useSalesOS } from '@/lib/store';
import {
  CRM_NAME_LABELS,
  type BusinessPersona,
  type CrmName,
  type IndustryCategory,
  type OnboardingConfig,
} from '@/lib/types';
import { useDialogFocus } from './useDialogFocus';

export interface OnboardingWizardProps {
  isOpen: boolean;
  onClose: () => void;
  initialStep?: 1 | 2 | 3;
}

const PERSONA_FIELDS: Array<{
  key: keyof BusinessPersona;
  label: string;
  placeholder: string;
  multiline?: boolean;
}> = [
  {
    key: 'companyName',
    label: 'ชื่อบริษัท / แบรนด์',
    placeholder: 'เช่น บริษัท คริสตัล คลาวด์ เทค จำกัด',
  },
  {
    key: 'industry',
    label: 'กลุ่มอุตสาหกรรม',
    placeholder: 'เช่น B2B SaaS, คลินิกความงาม, โรงงาน OEM',
  },
  {
    key: 'productService',
    label: 'สินค้าหรือบริการหลัก',
    placeholder: 'เช่น แพลตฟอร์มบริหารทีมขายและระบบติดตาม Pipeline อัตโนมัติ',
    multiline: true,
  },
  {
    key: 'targetCustomer',
    label: 'ลูกค้ากลุ่มเป้าหมาย (ICP)',
    placeholder: 'เช่น ผู้บริหารทีมขายหรือเจ้าของกิจการที่มีทีมเซลส์ 10-50 คน',
    multiline: true,
  },
  {
    key: 'priceRange',
    label: 'ช่วงราคาเฉลี่ย',
    placeholder: 'เช่น 180,000 - 450,000 บาท/ปี',
  },
  {
    key: 'salesTone',
    label: 'น้ำเสียงการสื่อสารของแบรนด์',
    placeholder: 'เช่น มืออาชีพ กระชับ อิงตัวเลข ROI ไม่ขายแบบกดดัน',
  },
  {
    key: 'uniqueValue',
    label: 'จุดขายที่เหนือกว่าคู่แข่ง (UVP)',
    placeholder: 'เช่น ถอดเสียงสรุป MoM ใน 15 วินาที พร้อมทีม CS โอนข้อมูลฟรี',
    multiline: true,
  },
  {
    key: 'commonObjections',
    label: 'ข้อโต้แย้งที่พบบ่อย',
    placeholder: 'เช่น ราคาสูงกว่างบ, กลัวทีมไม่ยอมใช้, ขอเครดิตเทอม 60 วัน',
    multiline: true,
  },
];

const MAX_PDF_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB cap (under Vercel 4.5 MB limit)

const CRM_OPTIONS: CrmName[] = [
  'hubspot',
  'salesforce',
  'pipedrive',
  'zoho',
  'gsheet',
  'excel',
  'other',
];

export function OnboardingWizard({
  isOpen,
  onClose,
  initialStep = 1,
}: OnboardingWizardProps) {
  const {
    persona,
    activePreset,
    updatePersonaField,
    applyPreset,
    loadPresetDeals,
    clearPersona,
    completenessPct,
    onboarding,
    setOnboarding,
    knowledge,
    setKnowledge,
    addProductFile,
    removeProductFile,
    addCaseStudy,
    removeCaseStudy,
    kieSettings,
  } = useSalesOS();

  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [presetQuery, setPresetQuery] = useState('');
  const [presetCategory, setPresetCategory] = useState<'all' | IndustryCategory>(
    'all'
  );
  const [syncDealsOnPreset, setSyncDealsOnPreset] = useState(true);
  const [showPersonaDetails, setShowPersonaDetails] = useState(false);

  // Step 2: Team & CRM state
  const [teamSizeInput, setTeamSizeInput] = useState<string>(
    String(onboarding?.teamSize ?? 5)
  );
  const [teamSizeError, setTeamSizeError] = useState<string | null>(null);
  const [hasExistingCrm, setHasExistingCrm] = useState<boolean>(
    onboarding?.hasExistingCrm ?? false
  );
  const [crmName, setCrmName] = useState<CrmName>(
    onboarding?.crmName ?? 'gsheet'
  );
  const [wantsApiSync, setWantsApiSync] = useState<boolean>(
    onboarding?.wantsApiSync ?? false
  );

  // Step 3: Knowledge Base state
  const [websiteInput, setWebsiteInput] = useState<string>(
    knowledge.websiteUrl ?? ''
  );
  const [websiteError, setWebsiteError] = useState<string | null>(null);
  const [fanpageInput, setFanpageInput] = useState<string>(
    knowledge.fanpageUrl ?? ''
  );
  const [fanpageError, setFanpageError] = useState<string | null>(null);

  const [specName, setSpecName] = useState('');
  const [specText, setSpecText] = useState('');
  const [specError, setSpecError] = useState<string | null>(null);
  const [specNotice, setSpecNotice] = useState<string | null>(null);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const specFileInputRef = useRef<HTMLInputElement | null>(null);

  const [csCustomer, setCsCustomer] = useState('');
  const [csIndustry, setCsIndustry] = useState('');
  const [csProblem, setCsProblem] = useState('');
  const [csSolution, setCsSolution] = useState('');
  const [csResult, setCsResult] = useState('');
  const [csError, setCsError] = useState<string | null>(null);

  const dialogRef = useDialogFocus(isOpen, onClose);

  // Sync local form state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setStep(initialStep);
    setTeamSizeInput(String(onboarding?.teamSize ?? 5));
    setTeamSizeError(null);
    setHasExistingCrm(onboarding?.hasExistingCrm ?? false);
    setCrmName(onboarding?.crmName ?? 'gsheet');
    setWantsApiSync(onboarding?.wantsApiSync ?? false);
    setWebsiteInput(knowledge.websiteUrl ?? '');
    setWebsiteError(null);
    setFanpageInput(knowledge.fanpageUrl ?? '');
    setFanpageError(null);
    setSpecError(null);
    setSpecNotice(null);
    setIsExtractingPdf(false);
    setCsError(null);
  }, [isOpen, initialStep, onboarding, knowledge.websiteUrl, knowledge.fanpageUrl]);

  const filteredPresets = useMemo(() => {
    const q = presetQuery.trim().toLowerCase();
    return INDUSTRY_PRESETS.filter((preset) => {
      if (presetCategory !== 'all' && preset.category !== presetCategory) {
        return false;
      }
      if (!q) return true;
      return (
        preset.label.toLowerCase().includes(q) ||
        preset.subtitle.toLowerCase().includes(q) ||
        preset.persona.industry.toLowerCase().includes(q) ||
        preset.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [presetQuery, presetCategory]);

  if (!isOpen) return null;

  const parseValidTeamSize = (raw: string): { value: number; error: string | null } => {
    const trimmed = raw.trim();
    if (!trimmed || !/^\d+$/.test(trimmed)) {
      return {
        value: Math.max(1, Math.min(500, onboarding?.teamSize ?? 5)),
        error: 'กรุณากรอกจำนวนคนเป็นตัวเลขจำนวนเต็มระหว่าง 1 ถึง 500',
      };
    }
    const num = Number.parseInt(trimmed, 10);
    if (num < 1 || num > 500) {
      return {
        value: Math.max(1, Math.min(500, num)),
        error: 'จำนวนทีมขายต้องอยู่ระหว่าง 1 ถึง 500 คน',
      };
    }
    return { value: num, error: null };
  };

  const handleTeamSizeBlur = () => {
    const parsed = parseValidTeamSize(teamSizeInput);
    setTeamSizeError(parsed.error);
    if (!parsed.error) {
      setTeamSizeInput(String(parsed.value));
    }
  };

  const stepTeamSize = (delta: number) => {
    const current = Number.parseInt(teamSizeInput, 10);
    const base = Number.isFinite(current) ? current : 5;
    const next = Math.max(1, Math.min(500, base + delta));
    setTeamSizeInput(String(next));
    setTeamSizeError(null);
  };

  const handleUrlBlur = (
    field: 'websiteUrl' | 'fanpageUrl',
    rawVal: string
  ): boolean => {
    const norm = normalizeHttpsUrl(rawVal);
    if (field === 'websiteUrl') {
      if (!norm.valid) {
        setWebsiteError('รูปแบบลิงก์เว็บไซต์ไม่ถูกต้อง เช่น company.co.th');
        return false;
      }
      setWebsiteError(null);
      setWebsiteInput(norm.value);
      setKnowledge((prev) => ({ ...prev, websiteUrl: norm.value }));
      return true;
    }
    if (!norm.valid) {
      setFanpageError('รูปแบบลิงก์แฟนเพจไม่ถูกต้อง เช่น facebook.com/yourpage');
      return false;
    }
    setFanpageError(null);
    setFanpageInput(norm.value);
    setKnowledge((prev) => ({ ...prev, fanpageUrl: norm.value }));
    return true;
  };

  const buildOnboardingPayload = (
    markMode: 'progress' | 'skip' | 'complete'
  ): OnboardingConfig => {
    const teamParsed = parseValidTeamSize(teamSizeInput);
    const nowIso = new Date().toISOString();
    return {
      industryPreset: persona.presetId || activePreset.id,
      teamSize: teamParsed.value,
      hasExistingCrm,
      ...(hasExistingCrm ? { crmName } : {}),
      wantsApiSync: hasExistingCrm ? wantsApiSync : false,
      ...(onboarding?.completedAt ? { completedAt: onboarding.completedAt } : {}),
      ...(markMode === 'complete' ? { completedAt: nowIso } : {}),
      ...(markMode === 'skip' && !onboarding?.completedAt
        ? { skippedAt: nowIso }
        : {}),
    };
  };

  const persistProgressAndMove = (targetStep: 1 | 2 | 3) => {
    if (step === 2) {
      const parsed = parseValidTeamSize(teamSizeInput);
      setTeamSizeError(parsed.error);
      if (parsed.error) return;
    }
    if (step === 3) {
      const wOk = handleUrlBlur('websiteUrl', websiteInput);
      const fOk = handleUrlBlur('fanpageUrl', fanpageInput);
      if (!wOk || !fOk) return;
    }
    // Only persist partial onboarding if user already has one or is leaving step 2+
    if (onboarding !== null) {
      setOnboarding(buildOnboardingPayload('progress'));
    }
    setStep(targetStep);
  };

  const handleSpecFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSpecError(null);
    setSpecNotice(null);

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (isPdf) {
      if (process.env.NEXT_PUBLIC_STATIC_EXPORT === '1') {
        setSpecError(
          'โหมด Static Export ไม่รองรับการสกัดไฟล์ PDF อัตโนมัติ กรุณาคัดลอกข้อความมาวางหรืออัปโหลดไฟล์ .txt / .md แทน'
        );
        return;
      }
      if (file.size > MAX_PDF_UPLOAD_BYTES) {
        setSpecError(
          `ไฟล์ PDF ${file.name} มีขนาดเกิน 4 MB กรุณาย่อขนาดไฟล์หรือแบ่งเฉพาะหน้าสินค้าสำคัญ`
        );
        return;
      }

      setIsExtractingPdf(true);
      try {
        const formData = new FormData();
        formData.append('file', file);

        const headers: Record<string, string> = {};
        const trimmedKey = kieSettings?.apiKey?.trim();
        if (trimmedKey) {
          headers['x-kie-api-key'] = trimmedKey;
        }

        const response = await fetch('/api/kb/extract', {
          method: 'POST',
          headers,
          body: formData,
        });

        const json = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          extractedText?: string;
          summary?: string;
          error?: string;
          message?: string;
        };

        if (!response.ok || !json.ok || !json.extractedText) {
          setSpecError(
            json.message ||
              json.error ||
              'ไม่สามารถสกัดข้อมูลจากไฟล์ PDF ได้ กรุณาลองใหม่อีกครั้ง'
          );
          return;
        }

        const added = addProductFile({
          name: file.name,
          text: json.extractedText,
        });
        if (!added.ok) {
          setSpecError(added.error);
          return;
        }

        setSpecNotice(
          json.summary ||
            `สกัดข้อมูลโบรชัวร์ PDF "${added.file.name}" เข้าคลัง KB เรียบร้อยแล้ว`
        );
      } catch {
        setSpecError(
          'ไม่สามารถเชื่อมต่อระบบสกัดไฟล์ PDF ได้ในขณะนี้ กรุณาลองใหม่หรือวางข้อความแทน'
        );
      } finally {
        setIsExtractingPdf(false);
      }
      return;
    }

    if (file.size > MAX_PRODUCT_FILE_BYTES) {
      setSpecError(
        `ไฟล์ ${file.name} มีขนาดเกิน 200 KB กรุณาตัดเฉพาะข้อความสเปกสำคัญ`
      );
      return;
    }
    try {
      const text = await file.text();
      const res = addProductFile({ name: file.name, text });
      if (!res.ok) {
        setSpecError(res.error);
        return;
      }
      setSpecNotice(`เพิ่มเอกสาร "${res.file.name}" เข้าคลัง KB เรียบร้อยแล้ว`);
    } catch {
      setSpecError(
        'ไม่สามารถอ่านไฟล์ข้อความได้ กรุณาใช้ไฟล์ .pdf, .txt, .md หรือ .csv'
      );
    }
  };

  const handleAddPastedSpec = () => {
    setSpecError(null);
    setSpecNotice(null);
    const res = addProductFile({
      name: specName.trim() || `สเปกสินค้า-${knowledge.productFiles.length + 1}.txt`,
      text: specText,
    });
    if (!res.ok) {
      setSpecError(res.error);
      return;
    }
    setSpecName('');
    setSpecText('');
    setSpecNotice(`บันทึกเอกสาร "${res.file.name}" เรียบร้อยแล้ว`);
  };

  const handleAddCaseStudy = () => {
    setCsError(null);
    if (!csCustomer.trim() || !csProblem.trim() || !csResult.trim()) {
      setCsError('กรุณากรอกอย่างน้อย ชื่อลูกค้า/กลุ่มตัวอย่าง, ปัญหา และผลลัพธ์');
      return;
    }
    addCaseStudy({
      customer: csCustomer.trim(),
      industry: csIndustry.trim() || activePreset.label,
      problem: csProblem.trim(),
      solution: csSolution.trim() || activePreset.persona.productService,
      result: csResult.trim(),
    });
    setCsCustomer('');
    setCsIndustry('');
    setCsProblem('');
    setCsSolution('');
    setCsResult('');
  };

  const handleSkip = () => {
    setOnboarding(buildOnboardingPayload('skip'));
    onClose();
  };

  const handleFinish = () => {
    const teamParsed = parseValidTeamSize(teamSizeInput);
    if (teamParsed.error) {
      setStep(2);
      setTeamSizeError(teamParsed.error);
      return;
    }
    const wOk = handleUrlBlur('websiteUrl', websiteInput);
    const fOk = handleUrlBlur('fanpageUrl', fanpageInput);
    if (!wOk || !fOk) {
      setStep(3);
      return;
    }
    setOnboarding(buildOnboardingPayload('complete'));
    onClose();
  };

  const currentTeamNumeric = Number.parseInt(teamSizeInput, 10);
  const teamMismatch =
    Number.isFinite(currentTeamNumeric) &&
    currentTeamNumeric >= 1 &&
    currentTeamNumeric !== TEAM_REPS.length;

  const kbEmptyNow = isKnowledgeBaseEmpty({
    ...knowledge,
    websiteUrl: websiteInput,
    fanpageUrl: fanpageInput,
  });

  const specTextBytes = utf8ByteLength(specText);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ตั้งค่าธุรกิจ ทีมขาย และคลังความรู้"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                ตั้งค่าธุรกิจ &amp; Knowledge Base
              </h2>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                Persona {completenessPct}%
              </span>
              <HelpTip
                title="Onboarding 3 ขั้นตอน + คลังความรู้"
                what="กำหนดอุตสาหกรรม ขนาดทีม ระบบ CRM เดิม และคลังความรู้สินค้า/Case Study ให้ AI Agents (A1-A10) ทำงานตรงบริบทธุรกิจ"
                when="ตั้งค่าครั้งแรกเมื่อเปิดใช้งาน และกลับมาแก้ไขเพิ่มเติมได้ตลอดเวลาจากเมนู Persona หรือ Settings"
                result="ข้อมูลถูกบันทึกในเบราว์เซอร์ของคุณเท่านั้น สามารถข้ามขั้นที่ยังไม่พร้อมแล้วกลับมาเติมทีหลังได้"
              />
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {activePreset.label} · รองรับ {INDUSTRY_PRESETS.length} อุตสาหกรรมไทย
            </p>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="ปิดหน้าต่างตั้งค่าธุรกิจ"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* 3-Step Indicator */}
        <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 sm:px-6">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { num: 1 as const, label: '1. ธุรกิจ & Preset', icon: Building2 },
                { num: 2 as const, label: '2. ทีม & CRM', icon: Users },
                { num: 3 as const, label: '3. คลังความรู้ (KB)', icon: BookOpen },
              ] as const
            ).map((s) => {
              const Icon = s.icon;
              const isActive = step === s.num;
              const isDone = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => persistProgressAndMove(s.num)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                    isActive
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : isDone
                      ? 'border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-50'
                      : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* STEP 1: BUSINESS & 36 INDUSTRY PRESETS */}
          {step === 1 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Building2
                    className="h-3.5 w-3.5 text-blue-600"
                    strokeWidth={1.75}
                  />
                  เลือกกลุ่มธุรกิจสำเร็จรูป ({INDUSTRY_PRESETS.length} อุตสาหกรรม)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      applyPreset('marketing-agency', true);
                      setTeamSizeInput('8');
                    }}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                  >
                    โหมดเดโม B2B Marketing Agency
                  </button>
                  <button
                    type="button"
                    onClick={() => loadPresetDeals(activePreset.id)}
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    รีเซ็ตดีลตัวอย่าง
                  </button>
                  <button
                    type="button"
                    onClick={() => clearPersona()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-rose-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ล้างข้อมูล
                  </button>
                </div>
              </div>

              {/* Search & Sync Toggle */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <input
                    type="search"
                    value={presetQuery}
                    onChange={(e) => setPresetQuery(e.target.value)}
                    placeholder="ค้นหา เช่น คลินิก, โซลาร์, อสังหา, ประกัน, OEM..."
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={syncDealsOnPreset}
                    onChange={(e) => setSyncDealsOnPreset(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600"
                  />
                  ซิงก์ดีลตัวอย่างด้วย
                </label>
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-1">
                {INDUSTRY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPresetCategory(cat.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      presetCategory === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Scrollable 2-Col Preset Grid */}
              <div className="grid max-h-[220px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredPresets.map((preset) => {
                  const isActive =
                    activePreset.id === preset.id &&
                    persona.companyName.trim() !== '';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id, syncDealsOnPreset)}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20'
                          : 'border-slate-200/90 bg-white hover:border-blue-300 hover:bg-blue-50/40'
                      }`}
                    >
                      <p className="truncate text-xs font-semibold text-slate-900">
                        <span className="mr-1 text-slate-400 tabular-nums">
                          {preset.order}.
                        </span>
                        {preset.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {preset.subtitle}
                      </p>
                      <p className="mt-1 truncate text-[10px] font-medium text-blue-700 tabular-nums">
                        {preset.taxBadge}
                      </p>
                    </button>
                  );
                })}
                {filteredPresets.length === 0 ? (
                  <p className="col-span-2 py-4 text-center text-xs text-slate-400">
                    ไม่พบกลุ่มธุรกิจที่ตรงกับคำค้นหา ลองพิมพ์คำสั้นลงหรือเลือก ทั้งหมด ({INDUSTRY_PRESETS.length})
                  </p>
                ) : null}
              </div>

              {/* Active Industry Tax Hint */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-800">
                  โหมดภาษีปัจจุบัน ({activePreset.taxBadge}):
                </span>{' '}
                {activePreset.taxNote}
              </div>

              {/* Collapsible 8-field Persona Customizer */}
              <div className="rounded-xl border border-slate-200/90 bg-white">
                <button
                  type="button"
                  onClick={() => setShowPersonaDetails((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50/60"
                >
                  <span>
                    ปรับรายละเอียด Business Persona (8 ช่อง — ครบแล้ว {completenessPct}%)
                  </span>
                  {showPersonaDetails ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
                  )}
                </button>
                {showPersonaDetails ? (
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-100 p-4 sm:grid-cols-2">
                    {PERSONA_FIELDS.map((field) => (
                      <div
                        key={field.key}
                        className={field.multiline ? 'sm:col-span-2' : ''}
                      >
                        <label
                          htmlFor={`wizard-persona-${field.key}`}
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          {field.label}
                        </label>
                        {field.multiline ? (
                          <textarea
                            id={`wizard-persona-${field.key}`}
                            rows={2}
                            value={persona[field.key] ?? ''}
                            onChange={(e) =>
                              updatePersonaField(field.key, e.target.value)
                            }
                            placeholder={field.placeholder}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                          />
                        ) : (
                          <input
                            id={`wizard-persona-${field.key}`}
                            type="text"
                            value={persona[field.key] ?? ''}
                            onChange={(e) =>
                              updatePersonaField(field.key, e.target.value)
                            }
                            placeholder={field.placeholder}
                            className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* STEP 2: TEAM SIZE & EXISTING CRM */}
          {step === 2 ? (
            <div className="space-y-5">
              {/* Team Size Stepper */}
              <section className="rounded-xl border border-slate-200/90 bg-white p-4">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="onboarding-team-size"
                    className="text-xs font-semibold text-slate-900"
                  >
                    ขนาดทีมขายทั้งหมด (คน)
                  </label>
                  <HelpTip
                    title="ขนาดทีมขาย (1-500 คน)"
                    what="ระบุจำนวนเซลส์/แอดมินขายทั้งหมดในองค์กรเพื่อใช้คำนวณ Capacity และ ROI ใน X-Ray และ Dashboard"
                    when="ปรับตามจำนวนทีมขายจริงของคุณ"
                    result="ระบบจะแจ้งเตือนหากตัวเลขต่างจากจำนวนโปรไฟล์เซลส์ที่บันทึกไว้"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  ระบุจำนวนเต็มระหว่าง 1 ถึง 500 คน
                </p>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stepTeamSize(-1)}
                    aria-label="ลดจำนวนทีมขาย"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <Minus className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <input
                    id="onboarding-team-size"
                    type="number"
                    min={1}
                    max={500}
                    step={1}
                    value={teamSizeInput}
                    onChange={(e) => {
                      setTeamSizeInput(e.target.value);
                      if (teamSizeError) setTeamSizeError(null);
                    }}
                    onBlur={handleTeamSizeBlur}
                    className={`h-10 w-28 rounded-xl border bg-white px-3 text-center text-sm font-semibold text-slate-900 tabular-nums focus:outline-none ${
                      teamSizeError
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-blue-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => stepTeamSize(1)}
                    aria-label="เพิ่มจำนวนทีมขาย"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <span className="ml-1 text-xs text-slate-500">คน</span>
                </div>

                {teamSizeError ? (
                  <p
                    role="alert"
                    className="mt-2 text-xs font-medium text-rose-600"
                  >
                    {teamSizeError}
                  </p>
                ) : null}

                {teamMismatch && !teamSizeError ? (
                  <p className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                    หมายเหตุ: ขนาดทีมที่ระบุ ({formatNumber(currentTeamNumeric)} คน) ต่างจากโปรไฟล์เซลส์ตัวอย่างปัจจุบัน ({TEAM_REPS.length} คน) — ระบบจะใช้ค่า {formatNumber(currentTeamNumeric)} คนในการคำนวณ Capacity และ ROI
                  </p>
                ) : null}
              </section>

              {/* Existing CRM */}
              <section className="rounded-xl border border-slate-200/90 bg-white p-4">
                <p className="text-xs font-semibold text-slate-900">
                  ปัจจุบันทีมขายมีระบบ CRM เดิมใช้งานอยู่หรือไม่?
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  ช่วยให้ A5 (Auto-CRM) จัดรูปแบบ Draft และไฟล์ Export ให้ตรงระบบที่คุณใช้อยู่
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setHasExistingCrm(false)}
                    className={`h-10 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      !hasExistingCrm
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    ยังไม่มี / ใช้แชทและจดโน้ต
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasExistingCrm(true)}
                    className={`h-10 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      hasExistingCrm
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    มี CRM หรือชีตเดิมอยู่แล้ว
                  </button>
                </div>

                {hasExistingCrm ? (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                    <div>
                      <label
                        htmlFor="onboarding-crm-name"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        เลือกระบบ CRM ที่ใช้งานอยู่
                      </label>
                      <select
                        id="onboarding-crm-name"
                        value={crmName}
                        onChange={(e) => setCrmName(e.target.value as CrmName)}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      >
                        {CRM_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {CRM_NAME_LABELS[opt]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={wantsApiSync}
                          onChange={(e) => setWantsApiSync(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-800">
                              ต้องการเชื่อม API ภายหลัง
                            </span>
                            <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                              เร็วๆ นี้ ตอนนี้ใช้ Export CSV/JSON
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                            เพื่อความปลอดภัย ระบบไม่เก็บ CRM API Key ในเบราว์เซอร์ (บันทึกเฉพาะความต้องการเชื่อมต่อไว้ก่อน)
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-emerald-950">
                          ยังไม่มี CRM? ใช้ Google Sheet CRM Template ของเราได้ทันที
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-800">
                          ตั้งคอลัมน์สถานะ First / Proposal / Follow-Up และเกรด Hot / Warm / Cold พร้อมส่งให้ทีม MKT ยิงแอดซ้ำได้ทันที
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const header = [
                            'Deal_ID',
                            'Company',
                            'Contact_Name',
                            'Channel_Contact',
                            'Value_THB',
                            'Lead_Grade_Hot_Warm_Cold',
                            'Stage_First_Proposal_FollowUp_Won_Lost',
                            'Next_FollowUp_Date',
                            'MKT_Retarget_Segment',
                            'Agent4_MoM_Summary',
                          ].join(',');
                          const sample1 = [
                            'DL-001',
                            'บริษัท ตัวอย่าง มาร์เก็ตติ้ง จำกัด',
                            'คุณกิตติพงษ์ (MD)',
                            'LINE OA / 081-xxx-xxxx',
                            '180000',
                            'Hot',
                            'Proposal',
                            new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
                            'Retarget_Proposal_Hot',
                            'ผ่าน First Meeting แล้ว รอส่งใบเสนอราคา 3 แพ็กเกจ',
                          ].join(',');
                          const csv = '\uFEFF' + header + '\n' + sample1 + '\n';
                          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'crystal-sales-os-google-sheet-crm-template.csv';
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-white px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                      >
                        ดาวน์โหลด Google Sheet Template (.csv)
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {/* STEP 3: KNOWLEDGE BASE */}
          {step === 3 ? (
            <div className="space-y-4">
              {kbEmptyNow ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                    strokeWidth={1.75}
                  />
                  <span>
                    สามารถข้ามขั้นนี้ได้ แต่หากคลังความรู้ยังว่าง Agent A3 (Matcher) และ A9 (Quiz) จะอ้างอิงได้เฉพาะ Preset มาตรฐาน
                  </span>
                </div>
              ) : null}

              {/* Website & Fanpage URLs */}
              <section className="rounded-xl border border-slate-200/90 bg-white p-4">
                <div className="mb-3 flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-blue-600" strokeWidth={1.75} />
                  <h3 className="text-xs font-semibold text-slate-900">
                    เว็บไซต์และแฟนเพจธุรกิจ
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="kb-website-url"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Website URL
                    </label>
                    <input
                      id="kb-website-url"
                      type="text"
                      value={websiteInput}
                      onChange={(e) => {
                        setWebsiteInput(e.target.value);
                        if (websiteError) setWebsiteError(null);
                      }}
                      onBlur={() => handleUrlBlur('websiteUrl', websiteInput)}
                      placeholder="เช่น yourcompany.co.th"
                      className={`h-9 w-full rounded-xl border bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                        websiteError
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-200 focus:border-blue-500'
                      }`}
                    />
                    {websiteError ? (
                      <p className="mt-1 text-[11px] text-rose-600">
                        {websiteError}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor="kb-fanpage-url"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Facebook / LINE OA / Fanpage URL
                    </label>
                    <input
                      id="kb-fanpage-url"
                      type="text"
                      value={fanpageInput}
                      onChange={(e) => {
                        setFanpageInput(e.target.value);
                        if (fanpageError) setFanpageError(null);
                      }}
                      onBlur={() => handleUrlBlur('fanpageUrl', fanpageInput)}
                      placeholder="เช่น facebook.com/yourbrand"
                      className={`h-9 w-full rounded-xl border bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                        fanpageError
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-200 focus:border-blue-500'
                      }`}
                    />
                    {fanpageError ? (
                      <p className="mt-1 text-[11px] text-rose-600">
                        {fanpageError}
                      </p>
                    ) : null}
                  </div>
                </div>
              </section>

              {/* Product Specs Upload / Paste */}
              <section className="rounded-xl border border-slate-200/90 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <FileText
                      className="h-3.5 w-3.5 text-blue-600"
                      strokeWidth={1.75}
                    />
                    <h3 className="text-xs font-semibold text-slate-900">
                      เอกสารสเปกสินค้า / โบรชัวร์ราคา (.pdf สูงสุด 4 MB หรือ .txt, .md, .csv)
                    </h3>
                    <HelpTip
                      title="สกัดข้อมูลโบรชัวร์ PDF ด้วย AI (Gemini)"
                      what="อัปโหลดไฟล์แคตตาล็อกสินค้า โบรชัวร์ หรือ Price List แบบ PDF (สูงสุด 4 MB) เพื่อให้ AI อ่านและสรุปเป็น Markdown โครงสร้างมาตรฐานเข้าคลัง KB"
                      when="เมื่อมีเอกสารขายหรือใบราคาเป็น PDF และต้องการให้ AI Agents (A2, A3, A8, A10) อ้างอิงข้อมูลสินค้า ราคา และคำตอบข้อโต้แย้งได้ทันที"
                      result="ระบบจะส่งไฟล์ให้ Gemini AI สกัดจุดเด่น USP ช่วงราคา กลุ่มเป้าหมาย และคำตอบข้อโต้แย้ง แล้วบันทึกเข้าคลังความรู้ให้อัตโนมัติ"
                    />
                  </div>
                  <input
                    ref={specFileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/markdown,text/csv"
                    onChange={handleSpecFileUpload}
                    disabled={isExtractingPdf}
                    className="sr-only"
                    aria-label="อัปโหลดไฟล์สเปกสินค้าหรือโบรชัวร์ PDF"
                  />
                  <button
                    type="button"
                    onClick={() => specFileInputRef.current?.click()}
                    disabled={isExtractingPdf}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60"
                  >
                    {isExtractingPdf ? (
                      <>
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin text-blue-600"
                          strokeWidth={1.75}
                        />
                        กำลังสกัด PDF...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                        อัปโหลด PDF / ไฟล์
                      </>
                    )}
                  </button>
                </div>

                {isExtractingPdf ? (
                  <div
                    role="status"
                    className="mt-3 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-800"
                  >
                    <Loader2
                      className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600"
                      strokeWidth={1.75}
                    />
                    <span>
                      กำลังให้ Gemini AI อ่านและสรุปข้อมูลสินค้าจากไฟล์ PDF (ใช้เวลาประมาณ 5-15 วินาที)...
                    </span>
                  </div>
                ) : null}

                <div className="mt-3 space-y-2">
                  <input
                    type="text"
                    value={specName}
                    onChange={(e) => setSpecName(e.target.value)}
                    placeholder="ชื่อเอกสาร เช่น แพ็กเกจและเงื่อนไขบริการ.md"
                    className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={specText}
                    onChange={(e) => {
                      setSpecText(e.target.value);
                      if (specError) setSpecError(null);
                    }}
                    placeholder="วางข้อความสเปกสินค้า จุดขาย ราคา หรือคำถามที่ลูกค้าถามบ่อย..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      ขนาดข้อความ: {(specTextBytes / 1024).toFixed(1)} / 200 KB
                    </span>
                    <button
                      type="button"
                      onClick={handleAddPastedSpec}
                      disabled={!specText.trim()}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                      เพิ่มเอกสารจากข้อความ
                    </button>
                  </div>
                </div>

                {specError ? (
                  <div
                    role="alert"
                    className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs font-medium text-rose-700"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600"
                      strokeWidth={1.75}
                    />
                    <span>{specError}</span>
                  </div>
                ) : null}
                {specNotice ? (
                  <div
                    role="status"
                    className="mt-2.5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-medium text-emerald-800"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                      strokeWidth={1.75}
                    />
                    <span>{specNotice}</span>
                  </div>
                ) : null}

                {knowledge.productFiles.length > 0 ? (
                  <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/50">
                    {knowledge.productFiles.map((file) => (
                      <li
                        key={file.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-800">
                            {file.name}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {(utf8ByteLength(file.text) / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeProductFile(file.id)}
                          aria-label={`ลบเอกสาร ${file.name}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>

              {/* Case Study Quick-Add */}
              <section className="rounded-xl border border-slate-200/90 bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Case Study ลูกค้าตัวอย่าง ({knowledge.caseStudies.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    ปัญหา -&gt; วิธีแก้ -&gt; ผลลัพธ์
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={csCustomer}
                    onChange={(e) => setCsCustomer(e.target.value)}
                    placeholder="ชื่อลูกค้า / กลุ่มลูกค้า เช่น คลินิกสาขาทองหล่อ"
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={csIndustry}
                    onChange={(e) => setCsIndustry(e.target.value)}
                    placeholder={`อุตสาหกรรม (ค่าเริ่มต้น: ${activePreset.label})`}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={csProblem}
                    onChange={(e) => setCsProblem(e.target.value)}
                    placeholder="ปัญหาเดิม เช่น แอดมินตอบช้าหลัง 19.00 น."
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none sm:col-span-2"
                  />
                  <input
                    type="text"
                    value={csSolution}
                    onChange={(e) => setCsSolution(e.target.value)}
                    placeholder="วิธีแก้ที่ใช้ เช่น ติดตั้งระบบติดตามและ MoM อัตโนมัติ"
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={csResult}
                    onChange={(e) => setCsResult(e.target.value)}
                    placeholder="ผลลัพธ์จริง เช่น ปิดเคสเพิ่ม +35% ใน 60 วัน"
                    className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {csError ? (
                  <p className="mt-2 text-xs font-medium text-rose-600">
                    {csError}
                  </p>
                ) : null}

                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddCaseStudy}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[11px] font-semibold text-slate-800 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    เพิ่ม Case Study
                  </button>
                </div>

                {knowledge.caseStudies.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {knowledge.caseStudies.map((cs) => (
                      <li
                        key={cs.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-slate-900">
                            {cs.customer}
                            {cs.industry ? (
                              <span className="ml-1.5 font-normal text-slate-400">
                                ({cs.industry})
                              </span>
                            ) : null}
                          </p>
                          <p className="text-slate-600">
                            ปัญหา: {cs.problem} | ผลลัพธ์: {cs.result}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCaseStudy(cs.id)}
                          aria-label={`ลบ Case Study ${cs.customer}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() =>
                  persistProgressAndMove((step - 1) as 1 | 2 | 3)
                }
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                ก่อนหน้า
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex h-9 items-center rounded-xl px-3 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              ข้ามขั้นนี้ไปก่อน
            </button>
          </div>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => persistProgressAndMove((step + 1) as 1 | 2 | 3)}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              ถัดไป
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Check className="h-4 w-4" strokeWidth={2} />
              บันทึกและเริ่มใช้งาน
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
