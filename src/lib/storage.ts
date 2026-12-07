export type StorageKind = 'local' | 'session';

export const CSO_STORAGE_KEYS = {
  workspace: 'cso.workspace',
  kieSessionKey: 'cso.kie.apiKey',
  kiePersistKey: 'cso.kie.apiKey.persist',
  kiePublic: 'cso.kie.public',
  corruptPrefix: 'cso.workspace.corrupt.',
  quoteSeqPrefix: 'cso.quote.seq.',
} as const;

export const LEGACY_STORAGE_KEYS = {
  persona: 'crystal_sales_os_persona_v1',
  deals: 'crystal_sales_os_deals_v1',
  kie: 'crystal_sales_os_kie_v1',
  kieVerified: 'crystal_sales_os_kie_verified_v1',
  tier: 'crystal_sales_os_package_tier_v1',
  coachingChecks: 'crystal_sales_os_coaching_checks_v1',
} as const;

const memoryLocal = new Map<string, string>();
const memorySession = new Map<string, string>();

let localUnavailable = false;
let sessionUnavailable = false;
const listeners = new Set<(unavailable: boolean) => void>();

function getMemoryMap(kind: StorageKind): Map<string, string> {
  return kind === 'local' ? memoryLocal : memorySession;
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

function resolveBrowserStorage(kind: StorageKind): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    markUnavailable(kind);
    return null;
  }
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

export function safeSet(kind: StorageKind, key: string, value: string): boolean {
  const mem = getMemoryMap(kind);
  const store = resolveBrowserStorage(kind);
  if (store) {
    try {
      store.setItem(key, value);
      mem.delete(key);
      return true;
    } catch {
      markUnavailable(kind);
    }
  }
  mem.set(key, value);
  return false;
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
}
