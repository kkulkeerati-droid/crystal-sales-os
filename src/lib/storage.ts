export type StorageKind = 'local' | 'session';

export const STORAGE_QUOTA_LIMIT_BYTES = 5 * 1024 * 1024; // ~5 MB nominal browser budget

export const CSO_STORAGE_KEYS = {
  workspace: 'cso.workspace',
  kieSessionKey: 'cso.kie.apiKey',
  kiePersistKey: 'cso.kie.apiKey.persist',
  kiePublic: 'cso.kie.public',
  corruptPrefix: 'cso.workspace.corrupt.',
  quoteSeqPrefix: 'cso.quote.seq.',
  preImportSnapshot: 'cso.workspace.pre_import',
} as const;

export const LEGACY_STORAGE_KEYS = {
  persona: 'crystal_sales_os_persona_v1',
  deals: 'crystal_sales_os_deals_v1',
  kie: 'crystal_sales_os_kie_v1',
  kieVerified: 'crystal_sales_os_kie_verified_v1',
  tier: 'crystal_sales_os_package_tier_v1',
  coachingChecks: 'crystal_sales_os_coaching_checks_v1',
  workspaceV2Alt: 'crystal-sales-os:v2',
} as const;

export interface SafeSetResult {
  ok: boolean;
  quotaExceeded: boolean;
  error?: string;
}

export interface StorageErrorInfo {
  quotaExceeded: boolean;
  message: string;
}

const memoryLocal = new Map<string, string>();
const memorySession = new Map<string, string>();

let localUnavailable = false;
let sessionUnavailable = false;
let lastStorageError: StorageErrorInfo | null = null;
const listeners = new Set<(unavailable: boolean) => void>();
const errorListeners = new Set<(err: StorageErrorInfo | null) => void>();

function getMemoryMap(kind: StorageKind): Map<string, string> {
  return kind === 'local' ? memoryLocal : memorySession;
}

function notifyErrorListeners(err: StorageErrorInfo | null): void {
  lastStorageError = err;
  errorListeners.forEach((fn) => {
    try {
      fn(err);
    } catch {
      // Ignore subscriber error
    }
  });
}

function markUnavailable(kind: StorageKind): void {
  const prev = localUnavailable || sessionUnavailable;
  if (kind === 'local') {
    localUnavailable = true;
  } else {
    sessionUnavailable = true;
  }
  const next = localUnavailable || sessionUnavailable;
  if (next !== prev) {
    listeners.forEach((fn) => {
      try {
        fn(next);
      } catch {
        // Ignore subscriber error
      }
    });
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  if (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  ) {
    return true;
  }
  if (e.code === 22 || e.code === 1014) {
    return true;
  }
  if (typeof e.message === 'string' && /quota/i.test(e.message)) {
    return true;
  }
  return false;
}

function resolveBrowserStorage(kind: StorageKind): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    markUnavailable(kind);
    return null;
  }
}

function utf8Bytes(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.byteLength(str, 'utf8');
  }
  return str.length * 2;
}

export function isStorageUnavailable(): boolean {
  return localUnavailable || sessionUnavailable;
}

export function onStorageAvailabilityChange(
  listener: (unavailable: boolean) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLastStorageError(): StorageErrorInfo | null {
  return lastStorageError;
}

export function clearLastStorageError(): void {
  if (lastStorageError !== null) {
    notifyErrorListeners(null);
  }
}

export function onStorageError(
  listener: (err: StorageErrorInfo | null) => void
): () => void {
  errorListeners.add(listener);
  return () => {
    errorListeners.delete(listener);
  };
}

export function probeStorage(kind: StorageKind = 'local'): boolean {
  if (typeof window === 'undefined') return false;
  const probeKey = '__cso_storage_probe__';
  try {
    const store = kind === 'local' ? window.localStorage : window.sessionStorage;
    store.setItem(probeKey, '1');
    store.removeItem(probeKey);
    return true;
  } catch {
    markUnavailable(kind);
    return false;
  }
}

export function safeGet(kind: StorageKind, key: string): string | null {
  const mem = getMemoryMap(kind);
  const store = resolveBrowserStorage(kind);
  if (store) {
    try {
      const val = store.getItem(key);
      if (val !== null) return val;
    } catch {
      markUnavailable(kind);
    }
  }
  return mem.has(key) ? (mem.get(key) ?? null) : null;
}

export function safeSetDetailed(
  kind: StorageKind,
  key: string,
  value: string
): SafeSetResult {
  const mem = getMemoryMap(kind);
  const store = resolveBrowserStorage(kind);
  if (store) {
    try {
      store.setItem(key, value);
      mem.delete(key);
      if (lastStorageError?.quotaExceeded) {
        notifyErrorListeners(null);
      }
      return { ok: true, quotaExceeded: false };
    } catch (err) {
      if (isQuotaExceededError(err)) {
        const message =
          'พื้นที่จัดเก็บในเบราว์เซอร์ใกล้เต็ม (QuotaExceeded) กรุณาส่งออกไฟล์สำรอง .json หรือลบไฟล์สเปก/บันทึกเสียงเก่า';
        mem.set(key, value);
        notifyErrorListeners({ quotaExceeded: true, message });
        return { ok: false, quotaExceeded: true, error: message };
      }
      markUnavailable(kind);
    }
  }
  mem.set(key, value);
  return { ok: false, quotaExceeded: false };
}

export function safeSet(kind: StorageKind, key: string, value: string): boolean {
  return safeSetDetailed(kind, key, value).ok;
}

export function safeRemove(kind: StorageKind, key: string): boolean {
  const mem = getMemoryMap(kind);
  mem.delete(key);
  const store = resolveBrowserStorage(kind);
  if (store) {
    try {
      store.removeItem(key);
      return true;
    } catch {
      markUnavailable(kind);
      return false;
    }
  }
  return false;
}

export function listKeys(kind: StorageKind): string[] {
  const keys = new Set<string>(getMemoryMap(kind).keys());
  const store = resolveBrowserStorage(kind);
  if (store) {
    try {
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (k) keys.add(k);
      }
    } catch {
      markUnavailable(kind);
    }
  }
  return Array.from(keys);
}

export function getStorageUsageBytes(kind: StorageKind = 'local'): number {
  let total = 0;
  const seen = new Set<string>();
  const store = resolveBrowserStorage(kind);
  if (store) {
    try {
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (!key) continue;
        seen.add(key);
        const val = store.getItem(key) ?? '';
        total += utf8Bytes(key) + utf8Bytes(val);
      }
    } catch {
      markUnavailable(kind);
    }
  }
  const mem = getMemoryMap(kind);
  mem.forEach((val, key) => {
    if (!seen.has(key)) {
      total += utf8Bytes(key) + utf8Bytes(val);
    }
  });
  return total;
}

export function clearKeysWithPrefix(kind: StorageKind, prefix: string): void {
  const keys = listKeys(kind).filter((key) => key.startsWith(prefix));
  for (const key of keys) {
    safeRemove(kind, key);
  }
}

export function resetMemoryStorageForTests(): void {
  memoryLocal.clear();
  memorySession.clear();
  localUnavailable = false;
  sessionUnavailable = false;
  lastStorageError = null;
}
