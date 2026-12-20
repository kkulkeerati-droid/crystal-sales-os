'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { MAX_BACKUP_BYTES, formatBackupFilename } from '@/lib/backup';
import {
  downloadTextFile,
  formatNumber,
  formatThaiDate,
} from '@/lib/formatters';
import {
  GEMINI_MODELS,
  KIE_MODELS,
  detectAiProvider,
  isGeminiApiKey,
  testKieConnection,
} from '@/lib/kieClient';
import { STORAGE_QUOTA_LIMIT_BYTES } from '@/lib/storage';
import { useSalesOS } from '@/lib/store';
import type {
  AiProvider,
  BackupImportMode,
  BackupSummary,
  WorkspaceBackupV1,
} from '@/lib/types';

const DEFAULT_KIE_BASE_URL = 'https://api.kie.ai/v1';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
import { PlanQuotaCard } from './PlanQuotaCard';
import { useDialogFocus } from './useDialogFocus';

type SettingsTab = 'ai' | 'backup';

interface PendingImportState {
  filename: string;
  backup: WorkspaceBackupV1;
  summary: BackupSummary;
}

export interface SettingsBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsBackupModal({
  isOpen,
  onClose,
}: SettingsBackupModalProps) {
  const {
    kieSettings,
    setKieSettings,
    setKieVerified,
    clearApiKey,
    exportBackup,
    validateBackup,
    importBackup,
    resetAllWorkspaceData,
    setOpenDrawer,
    deals,
    meetingRecords,
    knowledge,
    roleplayHistory,
    storageBytesUsed,
    storageQuotaWarning,
    cloudSession,
    cloudSyncStatus,
    uploadLocalToCloud,
  } = useSalesOS();

  const [cloudUploadBusy, setCloudUploadBusy] = useState(false);
  const [cloudUploadNotice, setCloudUploadNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const handleUploadLocalToCloud = async () => {
    setCloudUploadBusy(true);
    setCloudUploadNotice(null);
    try {
      const res = await uploadLocalToCloud();
      setCloudUploadNotice({ ok: res.ok, text: res.summary });
    } finally {
      setCloudUploadBusy(false);
    }
  };

  const [activeTab, setActiveTab] = useState<SettingsTab>('ai');
  const [showApiKey, setShowApiKey] = useState(false);
  const [healthStatus, setHealthStatus] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [keyActionNotice, setKeyActionNotice] = useState<string | null>(null);

  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [preBackupDone, setPreBackupDone] = useState(false);
  const [importMode, setImportMode] = useState<BackupImportMode>('replace');
  const [pendingImport, setPendingImport] =
    useState<PendingImportState | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const modalRef = useDialogFocus(
    isOpen,
    onClose,
    Boolean(pendingImport || confirmResetOpen)
  );
  const confirmRef = useDialogFocus(
    Boolean(isOpen && pendingImport),
    () => {
      setPendingImport(null);
      setPreBackupDone(false);
    }
  );
  const resetConfirmRef = useDialogFocus(
    Boolean(isOpen && confirmResetOpen),
    () => setConfirmResetOpen(false)
  );

  if (!isOpen) return null;

  const trimmedKey = kieSettings.apiKey.trim();
  const activeProvider: AiProvider = detectAiProvider(kieSettings);
  const isGeminiProvider = activeProvider === 'gemini';
  const selectedModel = isGeminiProvider
    ? GEMINI_MODELS.some((m) => m.id === kieSettings.model)
      ? kieSettings.model
      : GEMINI_MODELS[0]?.id ?? 'gemini-2.5-flash'
    : (KIE_MODELS as readonly string[]).includes(kieSettings.model)
    ? kieSettings.model
    : KIE_MODELS[0] ?? 'gpt-4o-mini';

  const handleSelectProvider = (nextProvider: 'gemini' | 'kie') => {
    setKieVerified(false);
    setKeyActionNotice(null);
    setHealthStatus(null);
    if (nextProvider === 'gemini') {
      setKieSettings((prev) => ({
        ...prev,
        provider: 'gemini',
        model: prev.model.startsWith('gemini-')
          ? prev.model
          : 'gemini-2.5-flash',
      }));
      return;
    }
    setKieSettings((prev) => ({
      ...prev,
      provider: 'kie',
      baseUrl:
        prev.baseUrl &&
        !prev.baseUrl.includes('generativelanguage.googleapis.com')
          ? prev.baseUrl
          : DEFAULT_KIE_BASE_URL,
      model: (KIE_MODELS as readonly string[]).includes(prev.model)
        ? prev.model
        : 'gpt-4o-mini',
    }));
  };

  const storageStatusMeta = !trimmedKey
    ? {
        label: 'ยังไม่ได้ตั้งค่า',
        badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
      }
    : kieSettings.rememberKey
    ? {
        label: 'เก็บบนอุปกรณ์นี้',
        badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
      }
    : {
        label: 'เก็บในเซสชันนี้ (หายเมื่อปิดแท็บ)',
        badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      };

  const handleCheckHealth = async () => {
    setCheckingHealth(true);
    setHealthStatus(null);
    setKeyActionNotice(null);
    try {
      const res = await testKieConnection(kieSettings);
      setKieVerified(res.verified);
      setHealthStatus(res.message);
    } catch {
      setKieVerified(false);
      setHealthStatus(
        'บนเว็บ Static ไม่สามารถยิงคีย์ตรงได้เนื่องจาก CORS — ระบบสลับเป็น Smart Template ให้อัตโนมัติ หรือ deploy บน Vercel/Cloudflare เพื่อใช้คีย์จริง'
      );
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleClearKey = () => {
    clearApiKey();
    setShowApiKey(false);
    setHealthStatus(null);
    setKeyActionNotice('ลบ API Key ออกจากเซสชันและอุปกรณ์เรียบร้อยแล้ว');
  };

  const handleExportWorkspace = () => {
    const backup = exportBackup();
    const filename = formatBackupFilename(new Date());
    downloadTextFile(
      filename,
      JSON.stringify(backup, null, 2),
      'application/json;charset=utf-8'
    );
    setImportError(null);
    setResetNotice(null);
    setExportNotice(
      `ส่งออกไฟล์ ${filename} เรียบร้อยแล้ว (${formatNumber(deals.length)} ดีล · ${formatNumber(meetingRecords.length)} บันทึกประชุม · ${formatNumber(roleplayHistory.length)} เซสชัน)`
    );
  };

  const handleDownloadCurrentBeforeImport = () => {
    const backup = exportBackup();
    const filename = formatBackupFilename(new Date());
    downloadTextFile(
      filename,
      JSON.stringify(backup, null, 2),
      'application/json;charset=utf-8'
    );
    setPreBackupDone(true);
  };

  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setImportSuccess(null);
    setPreBackupDone(false);

    if (file.size > MAX_BACKUP_BYTES) {
      setImportError(
        'ไฟล์สำรองมีขนาดเกิน 5 MB กรุณาเลือกไฟล์สำรองของ Sale AITeamMate ที่ถูกต้อง'
      );
      return;
    }

    try {
      const text = await file.text();
      const validation = validateBackup(text);
      if (!validation.ok) {
        setImportError(validation.error);
        return;
      }

      setImportMode('replace');
      setPendingImport({
        filename: file.name,
        backup: validation.backup,
        summary: validation.summary,
      });
    } catch {
      setImportError('ไม่สามารถอ่านไฟล์ที่เลือกได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    importBackup(pendingImport.backup, importMode);
    const { summary, filename } = pendingImport;
    const modeLabel =
      importMode === 'merge' ? 'ผสานข้อมูล (Merge)' : 'แทนที่ข้อมูล (Replace)';
    setPendingImport(null);
    setPreBackupDone(false);
    setResetNotice(null);
    setImportSuccess(
      `นำเข้าข้อมูลแบบ${modeLabel}จาก ${filename} สำเร็จแล้ว (${formatNumber(summary.dealCount)} ดีล · ${formatNumber(summary.meetingRecordCount ?? 0)} บันทึกประชุม · ${formatNumber(summary.sessionCount)} เซสชัน)`
    );
  };

  const handleConfirmResetAll = () => {
    resetAllWorkspaceData();
    setConfirmResetOpen(false);
    setExportNotice(null);
    setImportSuccess(null);
    setImportError(null);
    setResetNotice(
      'ล้างข้อมูลพื้นที่ทำงานทั้งหมดและรีเซ็ตเป็นค่าเริ่มต้นเรียบร้อยแล้ว (API Key ยังคงแยกส่วนต่างหาก)'
    );
  };

  const storagePct = Math.min(
    100,
    Math.round((storageBytesUsed / STORAGE_QUOTA_LIMIT_BYTES) * 100)
  );
  const storageKb = Math.round(storageBytesUsed / 1024);
  const storageLimitKb = Math.round(STORAGE_QUOTA_LIMIT_BYTES / 1024);
  const storageBarClass =
    storagePct >= 90
      ? 'bg-rose-500'
      : storagePct >= 70
      ? 'bg-amber-500'
      : 'bg-blue-600';

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="ตั้งค่า AI และข้อมูลสำรอง"
      >
        <div
          ref={modalRef}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <KeyRound className="h-4 w-4 shrink-0 text-blue-600" strokeWidth={1.75} />
              <h2 className="truncate text-base font-semibold text-slate-900">
                ตั้งค่า AI &amp; ข้อมูลสำรอง
              </h2>
              <HelpTip
                title="ตั้งค่า AI และสำรองข้อมูล"
                what="จัดการ Google Gemini API Key (ฟรี/เสียเงิน) หรือ Kie.ai / OpenAI API Key อย่างปลอดภัย และส่งออก/นำเข้าข้อมูลพื้นที่ทำงานเป็นไฟล์ .json"
                when="ใช้เมื่อต้องการสลับจาก Smart Template เป็น AI จริง หรือย้ายข้อมูลข้ามเครื่อง"
                result="คีย์ถูกเก็บเฉพาะในเบราว์เซอร์ของคุณและไม่รวมในไฟล์สำรอง"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างตั้งค่า"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          {/* 2-Tab Bar */}
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 sm:px-6">
            <div
              role="tablist"
              aria-label="หมวดหมู่การตั้งค่า"
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/60 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ai'}
                onClick={() => setActiveTab('ai')}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  activeTab === 'ai'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                ตั้งค่า AI &amp; คีย์
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'backup'}
                onClick={() => setActiveTab('backup')}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  activeTab === 'backup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Database className="h-3.5 w-3.5" strokeWidth={1.75} />
                ข้อมูลและสำรอง
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {activeTab === 'ai' ? (
              <div className="space-y-4">
                {/* Mode Selector */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="text-xs font-medium text-slate-700">
                      โหมดการทำงาน
                    </span>
                    <HelpTip
                      title="โหมด Smart Template vs AI จริง (Gemini API / Kie.ai)"
                      what="เลือกได้ระหว่าง Smart Template (เทมเพลตสำเร็จรูปไม่ใช้คีย์) หรือ BYOK / Enterprise เพื่อเชื่อม Gemini API (ฟรี/เสียเงิน) หรือ Kie.ai / OpenAI"
                      when="ใช้ BYOK เมื่อมี Google Gemini API Key (ฟรีจาก AI Studio ได้) หรือ Kie.ai API Key ของตนเอง"
                      result="ป้ายสถานะด้านบนจะแสดง Smart Template, AI (Gemini), AI (Kie.ai) หรือ AI (OpenAI) ตามโหมดจริง"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'demo', label: 'Smart Template' },
                        { id: 'byok', label: 'BYOK Key' },
                        { id: 'enterprise', label: 'Enterprise' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setKieSettings((prev) => ({ ...prev, tier: t.id }));
                          if (t.id === 'demo') setKieVerified(false);
                          setKeyActionNotice(null);
                        }}
                        className={`h-9 rounded-xl border px-2 text-xs font-medium transition-colors ${
                          kieSettings.tier === t.id
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AI Provider Selector */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="text-xs font-medium text-slate-700">
                      ผู้ให้บริการ AI (AI Provider)
                    </span>
                    <HelpTip
                      title="เลือกผู้ให้บริการ AI"
                      what="สลับระหว่าง Google Gemini API (ใช้ฟรีได้ผ่าน Google AI Studio) และ Kie.ai / OpenAI"
                      when="เลือก Google Gemini API หากต้องการเริ่มต้นฟรีด้วยคีย์ AIza... หรือเลือก Kie.ai / OpenAI เมื่อใช้คีย์ตระกูล sk- / kie_"
                      result="ระบบจะปรับช่องกรอกคีย์ รายการโมเดล และ Endpoint ให้อัตโนมัติ และตรวจจับคีย์ AIza... ให้ทันทีเมื่อวาง"
                    />
                  </div>
                  <div
                    role="group"
                    aria-label="ผู้ให้บริการ AI"
                    className="grid grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      aria-pressed={isGeminiProvider}
                      onClick={() => handleSelectProvider('gemini')}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                        isGeminiProvider
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Sparkles
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isGeminiProvider ? 'text-blue-600' : 'text-slate-400'
                        }`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">
                        <span className="hidden sm:inline">Google </span>Gemini API
                      </span>
                      <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] leading-none font-semibold text-emerald-700">
                        ใช้ฟรีได้
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={!isGeminiProvider}
                      onClick={() => handleSelectProvider('kie')}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                        !isGeminiProvider
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <KeyRound
                        className={`h-3.5 w-3.5 shrink-0 ${
                          !isGeminiProvider ? 'text-blue-600' : 'text-slate-400'
                        }`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">Kie.ai / OpenAI</span>
                    </button>
                  </div>
                </div>

                {/* API Key Input + Storage Status */}
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="kie-api-key"
                      className="text-xs font-medium text-slate-700"
                    >
                      {isGeminiProvider
                        ? 'Google Gemini API Key'
                        : 'Kie.ai / OpenAI API Key'}
                    </label>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${storageStatusMeta.badgeClass}`}
                    >
                      {storageStatusMeta.label}
                    </span>
                  </div>

                  <div className="relative">
                    <input
                      id="kie-api-key"
                      type={showApiKey ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      value={kieSettings.apiKey}
                      onChange={(e) => {
                        setKieVerified(false);
                        setKeyActionNotice(null);
                        const val = e.target.value;
                        const detectedGemini = isGeminiApiKey(val);
                        setKieSettings((prev) => ({
                          ...prev,
                          apiKey: val,
                          ...(detectedGemini
                            ? {
                                provider: 'gemini' as const,
                                model: prev.model.startsWith('gemini-')
                                  ? prev.model
                                  : 'gemini-2.5-flash',
                              }
                            : {}),
                          tier: val.trim()
                            ? prev.tier === 'enterprise'
                              ? 'enterprise'
                              : 'byok'
                            : 'demo',
                        }));
                      }}
                      placeholder={
                        isGeminiProvider
                          ? 'เช่น AIzaSyxxxxxxxxxxxxxxxxx (ใช้คีย์ฟรีจาก AI Studio ได้)'
                          : 'เช่น kie_live_xxxx หรือ sk-xxxx (เว้นว่างเพื่อใช้ Smart Template)'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      aria-label={showApiKey ? 'ซ่อนคีย์' : 'แสดงคีย์'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showApiKey ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.75} />
                      )}
                    </button>
                  </div>

                  {/* Gemini Free Tier Callout */}
                  {isGeminiProvider ? (
                    <div className="mt-2.5 rounded-xl border border-emerald-200/90 bg-emerald-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
                      <div className="flex items-start gap-2">
                        <Sparkles
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                          strokeWidth={1.75}
                        />
                        <div className="min-w-0 space-y-1.5">
                          <p>
                            ใช้ Gemini API Key แบบฟรี (Free Tier) จาก Google AI Studio ได้ทันที ไม่ต้องผูกบัตรเครดิต ใช้ได้ทั้งแชท วิเคราะห์ประชุม MoM และถอดเสียงบนเว็บนี้โดยตรง แนะนำรุ่น{' '}
                            <span className="font-mono text-[11px] font-semibold">
                              gemini-2.5-flash
                            </span>{' '}
                            หรือ{' '}
                            <span className="font-mono text-[11px] font-semibold">
                              gemini-2.5-flash-lite
                            </span>
                          </p>
                          <a
                            href="https://aistudio.google.com/api-keys"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-blue-700 underline decoration-blue-300 underline-offset-2 transition-colors hover:text-blue-800 hover:decoration-blue-500"
                          >
                            <span>รับคีย์ฟรีที่ Google AI Studio</span>
                            <ExternalLink className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                          </a>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Remember key checkbox + Clear API Key button */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(kieSettings.rememberKey)}
                        onChange={(e) => {
                          setKeyActionNotice(null);
                          setKieSettings({ rememberKey: e.target.checked });
                        }}
                        className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                      />
                      <span>จำคีย์บนอุปกรณ์นี้</span>
                    </label>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleClearKey}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/80"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        ลบ API Key
                      </button>
                      <HelpTip
                        title="ลบ API Key ทันที"
                        what="ล้างคีย์ออกจาก sessionStorage, localStorage และหน่วยความจำแอปทันที"
                        when="ใช้เมื่อจบการใช้งานบนเครื่องสาธารณะหรือต้องการสลับกลับเป็น Smart Template"
                        result="คีย์ถูกลบถาวรและโหมดกลับเป็น Smart Template ทันที"
                      />
                    </div>
                  </div>
                </div>

                {/* PDPA Privacy Notice */}
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-blue-600"
                    strokeWidth={1.75}
                  />
                  <p>
                    คีย์ถูกเก็บในเบราว์เซอร์ของคุณเท่านั้น ไม่ถูกส่งไปเซิร์ฟเวอร์ของเรา และไม่รวมในไฟล์สำรอง
                  </p>
                </div>

                {/* Model & Base URL */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="kie-model"
                      className="mb-1.5 block text-xs font-medium text-slate-700"
                    >
                      โมเดล AI
                    </label>
                    <select
                      id="kie-model"
                      value={selectedModel}
                      onChange={(e) => {
                        setKieVerified(false);
                        setKieSettings({ model: e.target.value });
                      }}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {isGeminiProvider
                        ? GEMINI_MODELS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))
                        : KIE_MODELS.map((modelId) => (
                            <option key={modelId} value={modelId}>
                              {modelId}
                            </option>
                          ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="kie-base-url"
                      className="mb-1.5 block text-xs font-medium text-slate-700"
                    >
                      {isGeminiProvider ? 'Google API Endpoint' : 'Base URL'}
                    </label>
                    {isGeminiProvider ? (
                      <input
                        id="kie-base-url"
                        type="url"
                        value={GEMINI_BASE_URL}
                        readOnly
                        disabled
                        title="เชื่อมต่อตรงกับ Google Generative Language API"
                        className="h-10 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[11px] text-slate-500"
                      />
                    ) : (
                      <input
                        id="kie-base-url"
                        type="url"
                        value={kieSettings.baseUrl}
                        onChange={(e) => {
                          setKieVerified(false);
                          setKieSettings({ baseUrl: e.target.value });
                        }}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                {keyActionNotice ? (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    {keyActionNotice}
                  </p>
                ) : null}

                {healthStatus ? (
                  <p className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800">
                    {healthStatus}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Quick Link to Onboarding & KB Wizard */}
                <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      ตั้งค่าธุรกิจ ทีมขาย และคลังความรู้ (Knowledge Base)
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      เอกสารสินค้า {formatNumber(knowledge.productFiles.length)} ไฟล์ · Case Study {formatNumber(knowledge.caseStudies.length)} รายการ
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer('onboarding')}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                    เปิด Wizard
                  </button>
                </section>

                {/* localStorage Usage Bar */}
                <section className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                      <HardDrive
                        className="h-3.5 w-3.5 text-slate-500"
                        strokeWidth={1.75}
                      />
                      พื้นที่จัดเก็บในเบราว์เซอร์ (localStorage)
                    </span>
                    <span className="font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                      {formatNumber(storageKb)} / {formatNumber(storageLimitKb)} KB ({storagePct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${storageBarClass}`}
                      style={{ width: `${Math.max(2, storagePct)}%` }}
                    />
                  </div>
                  {storageQuotaWarning ? (
                    <p className="mt-2 text-[11px] font-medium text-amber-800">
                      {storageQuotaWarning}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      เก็บเฉพาะข้อความในเครื่อง (เอกสารสเปกไม่เกิน 200 KB/ไฟล์ และ Transcript ไม่เกิน 100 KB)
                    </p>
                  )}
                </section>

                {/* Export Card */}
                <section className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-xs font-semibold text-slate-900">
                          ส่งออกข้อมูลพื้นที่ทำงาน (.json)
                        </h3>
                        <HelpTip
                          title="ส่งออกข้อมูลสำรอง .json"
                          what="บันทึก Business Persona, ดีล CRM, บันทึกประชุม A4, ร่าง CRM, ผลลัพธ์ดีล, คลัง KB และประวัติ Role-Play เป็นไฟล์ .json"
                          when="ควรกดสำรองก่อนล้างเบราว์เซอร์หรือก่อนย้ายไปเปิดบนอุปกรณ์อื่น"
                          result="ดาวน์โหลดไฟล์ crystal-sales-os-backup-YYYYMMDD.json โดยตัด API Key ออกเสมอ"
                        />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500 tabular-nums">
                        ปัจจุบันมี {formatNumber(deals.length)} ดีล · {formatNumber(meetingRecords.length)} บันทึกประชุม · {formatNumber(knowledge.caseStudies.length)} Case Study · {formatNumber(roleplayHistory.length)} Role-Play
                      </p>
                    </div>
                  </div>

                  {/* PDPA Export Warning */}
                  <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                      strokeWidth={1.75}
                    />
                    <span>
                      คำเตือน PDPA: ไฟล์มีข้อมูลอ่อนไหวของลูกค้า บันทึกการประชุม และคะแนนประเมินทีมขาย กรุณาเก็บรักษาไฟล์อย่างปลอดภัย (ระบบตัด API Key ออกอัตโนมัติ)
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleExportWorkspace}
                    className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700 sm:w-auto"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ส่งออก .json
                  </button>

                  {exportNotice ? (
                    <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                      <span>{exportNotice}</span>
                    </p>
                  ) : null}
                </section>

                {/* Cloud Sync Migration Card & Plan Quota */}
                {process.env.NEXT_PUBLIC_STATIC_EXPORT !== '1' ? (
                  <>
                    <PlanQuotaCard />
                    <section className="rounded-xl border border-blue-200/90 bg-blue-50/40 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-xs font-semibold text-slate-900">
                            ซิงก์ข้อมูลขึ้น Cloud Workspace (Supabase)
                          </h3>
                          <HelpTip
                            title="อัปโหลดข้อมูลจากเครื่องขึ้น Cloud"
                            what="ส่งดีล บันทึกประชุม A4 และฐานความรู้ในเครื่องนี้ขึ้นฐานข้อมูล Supabase ของ Workspace คุณ"
                            when="ใช้หลังเข้าสู่ระบบครั้งแรก หรือเมื่อต้องการย้ายข้อมูลจากโหมดทดลองขึ้น Cloud"
                            result="ข้อมูลจะถูกบันทึกแบบ Idempotent (กดซ้ำไม่ซ้ำซ้อน) และไม่ลบข้อมูลในเครื่องจนกว่าจะสำเร็จ"
                          />
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 tabular-nums">
                          {cloudSession
                            ? `เชื่อมต่อแล้ว: ${cloudSession.tenantName} (${cloudSession.email}) · สถานะ: ${cloudSyncStatus === 'synced' ? 'ซิงก์ล่าสุดแล้ว' : cloudSyncStatus === 'syncing' ? 'กำลังซิงก์...' : 'พร้อมอัปโหลด'}`
                            : 'เข้าสู่ระบบเพื่อบันทึกข้อมูลทั้งหมดลงฐานข้อมูลกลางและใช้งานข้ามอุปกรณ์ได้ทันที'}
                        </p>
                      </div>
                    </div>

                    {cloudSession ? (
                      <button
                        type="button"
                        disabled={cloudUploadBusy}
                        onClick={handleUploadLocalToCloud}
                        className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
                      >
                        <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {cloudUploadBusy
                          ? 'กำลังอัปโหลดขึ้น Cloud...'
                          : `อัปโหลดข้อมูลจากเครื่องขึ้น Cloud (${formatNumber(deals.length)} ดีล · ${formatNumber(meetingRecords.length)} MoM)`}
                      </button>
                    ) : (
                      <a
                        href="/login"
                        className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 sm:w-auto"
                      >
                        ไปหน้าเข้าสู่ระบบ / สร้าง Workspace
                      </a>
                    )}

                    {cloudUploadNotice ? (
                      <p
                        className={`mt-2.5 text-xs font-medium ${
                          cloudUploadNotice.ok ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {cloudUploadNotice.text}
                      </p>
                    ) : null}
                  </section>
                  </>
                ) : null}

                {/* Import Card */}
                <section className="rounded-xl border border-slate-200/90 bg-white p-4">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs font-semibold text-slate-900">
                      นำเข้าข้อมูลสำรอง (.json)
                    </h3>
                    <HelpTip
                      title="นำเข้าข้อมูลจากไฟล์สำรอง"
                      what="ตรวจสอบโครงสร้างไฟล์ .json (สูงสุด 5 MB) และเลือกได้ว่าจะแทนที่ทั้งหมด (Replace) หรือผสานเพิ่ม (Merge)"
                      when="ใช้เมื่อต้องการกู้คืนข้อมูลหรือโอนข้อมูลจากเครื่องอื่น"
                      result="หากไฟล์ถูกต้องจะเปิดหน้าต่างยืนยันพร้อมนับจำนวนรายการ โดยไม่เขียนทับ API Key เดิมของคุณ"
                    />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    รองรับไฟล์ .json จาก Sale AITeamMate (ขนาดไม่เกิน 5 MB) เลือกโหมด Replace หรือ Merge ได้ก่อนยืนยัน
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileSelected}
                    className="sr-only"
                    aria-label="เลือกไฟล์สำรอง .json"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 sm:w-auto"
                  >
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                    นำเข้า .json
                  </button>

                  {importError ? (
                    <div
                      role="alert"
                      className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                        strokeWidth={1.75}
                      />
                      <span>{importError}</span>
                    </div>
                  ) : null}

                  {importSuccess ? (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                        strokeWidth={2}
                      />
                      <span>{importSuccess}</span>
                    </div>
                  ) : null}
                </section>

                {/* PDPA Reset All Workspace Data Card */}
                <section className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-xs font-semibold text-rose-900">
                        ลบข้อมูลทั้งหมด (PDPA Reset)
                      </h3>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-rose-700/90">
                        ล้างข้อมูลดีล บันทึกประชุม คลัง KB และการตั้งค่าธุรกิจออกจากเบราว์เซอร์นี้ทั้งหมด
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(true)}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      ลบข้อมูลทั้งหมด
                    </button>
                  </div>
                  {resetNotice ? (
                    <p className="mt-2.5 text-xs font-medium text-emerald-700">
                      {resetNotice}
                    </p>
                  ) : null}
                </section>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-5 py-3.5 sm:px-6">
            {activeTab === 'ai' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCheckHealth}
                  disabled={checkingHealth}
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  {checkingHealth ? 'กำลังตรวจสอบ...' : 'ทดสอบการเชื่อมต่อ'}
                </button>
                <HelpTip
                  title="ทดสอบการเชื่อมต่อ AI"
                  what="ตรวจสอบความพร้อมของ Gemini API (ฟรี/เสียเงิน) หรือ Kie.ai / OpenAI Key และสถานะเซิร์ฟเวอร์"
                  when="กดหลังกรอก API Key หรือเปลี่ยนผู้ให้บริการ / โมเดล / Base URL"
                  result="หากยืนยันสำเร็จ ป้ายสถานะจะเปลี่ยนเป็น AI (Gemini), AI (Kie.ai) หรือ AI (OpenAI) ทันที"
                />
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">
                รองรับการสำรองข้อมูลแบบออฟไลน์
              </span>
            )}

            <button
              type="button"
              onClick={onClose}
              className="ml-auto inline-flex h-9 items-center rounded-xl bg-blue-600 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700"
            >
              เสร็จสิ้น
            </button>
          </div>
        </div>
      </div>

      {/* Confirm Import Dialog (Esc & Focus-Safe) */}
      {pendingImport ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="ยืนยันการนำเข้าข้อมูลสำรอง"
        >
          <div
            ref={confirmRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" strokeWidth={1.75} />
                <h3 className="text-sm font-semibold text-slate-900">
                  ยืนยันการนำเข้าข้อมูลสำรอง
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingImport(null);
                  setPreBackupDone(false);
                }}
                aria-label="ปิดหน้าต่างยืนยันการนำเข้า"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-3.5 px-5 py-4">
              {/* Replace vs Merge Selector */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-800">
                  รูปแบบการนำเข้าข้อมูล
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                      importMode === 'replace'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <p className="font-semibold">แทนที่ทั้งหมด (Replace)</p>
                    <p className="mt-0.5 text-[11px] opacity-80">
                      เขียนทับข้อมูลพื้นที่ทำงานเดิม
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                      importMode === 'merge'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <p className="font-semibold">ผสานข้อมูลเพิ่ม (Merge)</p>
                    <p className="mt-0.5 text-[11px] opacity-80">
                      รวมดีล/บันทึกใหม่เข้ากับข้อมูลเดิม
                    </p>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                {importMode === 'replace' ? (
                  <>
                    คำเตือน: โหมดแทนที่<strong>จะแทนที่ข้อมูลปัจจุบันทั้งหมด</strong> (API Key จะไม่ถูกเขียนทับ และระบบเก็บ snapshot ชั่วคราวก่อนทับ)
                  </>
                ) : (
                  <>
                    โหมดผสาน: ระบบจะรวมดีล บันทึกประชุม และคลัง KB จากไฟล์เข้ากับข้อมูลปัจจุบัน (รายการที่ ID ซ้ำจะอัปเดตตามไฟล์ที่นำเข้า)
                  </>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
                <div>
                  <dt className="text-slate-500">จำนวนดีล (Deals)</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatNumber(pendingImport.summary.dealCount)} รายการ
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">บันทึกประชุม (A4 Hub)</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatNumber(pendingImport.summary.meetingRecordCount ?? 0)} รายการ
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">KB Case Studies</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatNumber(pendingImport.summary.caseStudyCount ?? 0)} เคส · {formatNumber(pendingImport.summary.productFileCount ?? 0)} ไฟล์
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">เซสชัน Role-Play</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatNumber(pendingImport.summary.sessionCount)} ครั้ง
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">แพ็กเกจ</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {pendingImport.summary.packageTier === 'core'
                      ? 'Solo Closer 6,900'
                      : 'Pro Team 19,900'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">เวอร์ชันไฟล์</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    v{formatNumber(pendingImport.summary.schemaVersion)}
                  </dd>
                </div>
                <div className="col-span-2 border-t border-slate-200/70 pt-2">
                  <dt className="text-slate-500">วันที่ส่งออกไฟล์</dt>
                  <dd className="mt-0.5 font-medium text-slate-800 tabular-nums">
                    {formatThaiDate(pendingImport.summary.exportedAt, {
                      includeTime: true,
                    })}
                    {pendingImport.summary.companyName
                      ? ` · ${pendingImport.summary.companyName}`
                      : ''}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCurrentBeforeImport}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ดาวน์โหลดสำรองปัจจุบันก่อน
                </button>
                {preBackupDone ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    สำรองแล้ว
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setPendingImport(null);
                  setPreBackupDone(false);
                }}
                className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                {importMode === 'merge' ? 'ยืนยันผสานข้อมูล' : 'ยืนยันแทนที่ข้อมูล'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Confirm PDPA Reset Dialog */}
      {confirmResetOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="ยืนยันการลบข้อมูลทั้งหมด"
        >
          <div
            ref={resetConfirmRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl focus:outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-600" strokeWidth={1.75} />
                <h3 className="text-sm font-semibold text-slate-900">
                  ยืนยันลบข้อมูลทั้งหมด (PDPA Reset)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                aria-label="ปิดหน้าต่างยืนยันการลบ"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-slate-600">
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-900">
                การดำเนินการนี้จะลบดีล บันทึกการประชุม (A4) ร่าง CRM ผลลัพธ์ Win/Loss คลังความรู้ (KB) และประวัติ Role-Play ที่บันทึกไว้ในเบราว์เซอร์นี้ออกทั้งหมด และไม่สามารถกู้คืนได้หากยังไม่ได้ส่งออกไฟล์ .json
              </p>
              <button
                type="button"
                onClick={handleExportWorkspace}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                ส่งออกไฟล์สำรอง .json ก่อนลบ
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmResetAll}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                ยืนยันลบข้อมูลทั้งหมด
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
