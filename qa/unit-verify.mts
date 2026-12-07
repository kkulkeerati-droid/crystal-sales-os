import assert from 'node:assert/strict';
import { INDUSTRY_PRESETS } from '../src/lib/industryPresets';
import { weightedForecast, dealAgeDays, dealAgingStatus } from '../src/lib/forecast';
import { marginGuard, formatQuoteNo, defaultValidUntil } from '../src/lib/pricing';
import {
  validateBackup,
  stripSecrets,
  buildWorkspaceBackup,
  MAX_BACKUP_BYTES,
  SECRET_KEY_PATTERN,
} from '../src/lib/backup';
import { detectInAppBrowser } from '../src/lib/inAppBrowser';
import {
  runMigrations,
  migrateDeal,
  applyDealStageMove,
} from '../src/lib/migrations';
import {
  CSO_STORAGE_KEYS,
  LEGACY_STORAGE_KEYS,
  resetMemoryStorageForTests,
} from '../src/lib/storage';
import { SCHEMA_VERSION, type Deal } from '../src/lib/types';

function makeMockStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
    removeItem(k: string) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
    _dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

const results: Array<{ id: string; ok: boolean; detail: string }> = [];
function test(id: string, fn: () => string | void) {
  try {
    const detail = fn() || 'PASS';
    results.push({ id, ok: true, detail });
  } catch (err) {
    results.push({
      id,
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

// 1. 36 Presets Integrity (order 1..36)
test('presets-36', () => {
  assert.equal(INDUSTRY_PRESETS.length, 36, `Expected 36 presets, got ${INDUSTRY_PRESETS.length}`);
  const ids = new Set(INDUSTRY_PRESETS.map((p) => p.id));
  assert.equal(ids.size, 36, `Duplicate preset IDs: ${ids.size}/36`);
  const orders = INDUSTRY_PRESETS.map((p) => p.order).sort((a, b) => a - b);
  for (let i = 0; i < 36; i++) {
    assert.equal(orders[i], i + 1, `Missing or out-of-sequence order at ${i + 1}: got ${orders[i]}`);
    const p = INDUSTRY_PRESETS[i];
    assert.ok(p.id && p.label && p.category && p.persona?.companyName, `Preset #${i + 1} missing fields`);
    assert.ok(Array.isArray(p.sampleDeals) && p.sampleDeals.length > 0, `Preset #${i + 1} (${p.id}) missing sampleDeals`);
  }
  return `36/36 presets valid, orders 1..36 contiguous, unique IDs (${INDUSTRY_PRESETS[0].id} .. ${INDUSTRY_PRESETS[35].id})`;
});

// 2. Quotation Date Rollover (§4.5)
test('quote-year-rollover', () => {
  const dec31 = new Date(2026, 11, 31);
  const jan1 = new Date(2027, 0, 1);
  const qDec = formatQuoteNo(dec31, 7);
  const qJan = formatQuoteNo(jan1, 7);
  const vDec = defaultValidUntil(dec31, 30);
  const vJan = defaultValidUntil(jan1, 30);
  assert.equal(qDec, 'QT-2026-0007');
  assert.equal(qJan, 'QT-2027-0007');
  assert.equal(vDec, '2027-01-30');
  assert.equal(vJan, '2027-01-31');
  return `${qDec} (+30d=${vDec}) -> ${qJan} (+30d=${vJan})`;
});

// 3. Weighted Forecast (§4.6)
test('weighted-forecast', () => {
  const deals = [
    { id: '1', stage: 'new', value: 100000 },
    { id: '2', stage: 'discovery', value: 100000 },
    { id: '3', stage: 'proposal', value: 100000 },
    { id: '4', stage: 'negotiation', value: 100000 },
    { id: '5', stage: 'won', value: 100000 },
    { id: '6', stage: 'lost', value: 100000 },
    { id: '7', stage: 'new', value: undefined },
    { id: '8', stage: 'proposal', value: Number.NaN },
  ] as unknown as Deal[];
  const wf = weightedForecast(deals);
  // 10k + 25k + 50k + 75k + 100k + 0 = 260,000; active total = 500,000 or 600,000 depending on won/lost
  assert.equal(Number.isNaN(wf.weighted), false, 'weighted is NaN');
  assert.equal(Number.isNaN(wf.total), false, 'total is NaN');
  assert.equal(wf.weighted, 260000, `Expected weighted 260000, got ${wf.weighted}`);
  assert.equal(wf.byStage.lost.count, 1);
  return `weighted=${wf.weighted}, total=${wf.total}, lostCount=${wf.byStage.lost.count}, NaN-safe=true`;
});

// 4. Deal Aging (§4.6)
test('deal-aging', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  const d8 = { stage: 'proposal', updatedAt: new Date(now.getTime() - 8 * 86400000).toISOString() } as Deal;
  const d15 = { stage: 'negotiation', updatedAt: new Date(now.getTime() - 15 * 86400000).toISOString() } as Deal;
  const dWon = { stage: 'won', updatedAt: new Date(now.getTime() - 20 * 86400000).toISOString() } as Deal;
  const dLost = { stage: 'lost', updatedAt: new Date(now.getTime() - 20 * 86400000).toISOString() } as Deal;
  assert.equal(dealAgeDays(d8, now), 8);
  assert.equal(dealAgeDays(d15, now), 15);
  assert.equal(dealAgingStatus(d8, now).level, 'warn');
  assert.equal(dealAgingStatus(d15, now).level, 'danger');
  assert.equal(dealAgingStatus(dWon, now).level, 'none');
  assert.equal(dealAgingStatus(dLost, now).level, 'none');

  // Also test moveDealStage guard (lost without reason => no-op)
  const sampleDeals = [
    { id: 'd1', company: 'X', stage: 'proposal', value: 10000, updatedAt: now.toISOString(), activities: [] } as unknown as Deal,
  ];
  const blocked = applyDealStageMove(sampleDeals, 'd1', 'lost');
  assert.equal(blocked.ok, false, 'Moving to lost without reason must be no-op');
  assert.equal(blocked.nextDeals[0].stage, 'proposal');
  const allowed = applyDealStageMove(sampleDeals, 'd1', 'lost', { reason: 'price', note: 'too high' });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.nextDeals[0].stage, 'lost');
  assert.equal(allowed.nextDeals[0].lossReason, 'price');
  return '8d=amber, 15d=red, won/lost=none; lost without reason=blocked, with reason=lost';
});

// 5. Margin Guard (§4.6)
test('margin-guard', () => {
  const ok10 = marginGuard({ value: 100000, discountPct: 10, floor: 80000 });
  assert.equal(ok10.level, 'ok');
  const warn101 = marginGuard({ value: 100000, discountPct: 10.1, floor: 80000 });
  assert.equal(warn101.level, 'warn');
  const dangerFloor = marginGuard({ value: 100000, discountPct: 25, floor: 80000 });
  assert.equal(dangerFloor.level, 'danger');
  assert.ok(dangerFloor.giveGet.length >= 2, 'Expected >=2 giveGet suggestions');
  const neg = marginGuard({ value: 100000, discountPct: -50, floor: 80000 });
  assert.equal(neg.level, 'ok');
  assert.equal(neg.discountPct, 0);
  const over = marginGuard({ value: 100000, discountPct: 150, floor: 80000 });
  assert.equal(over.discountPct, 100);
  assert.equal(over.level, 'danger');
  const nan = marginGuard({ value: 100000, discountPct: Number.NaN, floor: 80000 });
  assert.equal(nan.discountPct, 0);
  assert.equal(nan.level, 'ok');
  return '10%=ok, 10.1%=warn, <floor=danger+giveGet(3), -50->0, 150->100, NaN->0';
});

// 6. In-App Browser UA Detection (§4.4)
test('in-app-browser-ua', () => {
  assert.deepEqual(detectInAppBrowser('Mozilla/5.0 Line/13.0.0'), { isInApp: true, name: 'line' });
  assert.deepEqual(detectInAppBrowser('Mozilla/5.0 FBAN/FBIOS'), { isInApp: true, name: 'facebook' });
  assert.deepEqual(detectInAppBrowser('Mozilla/5.0 FBAV/400.0'), { isInApp: true, name: 'facebook' });
  assert.deepEqual(detectInAppBrowser('Mozilla/5.0 Instagram 310.0'), { isInApp: true, name: 'instagram' });
  assert.deepEqual(detectInAppBrowser('Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36'), { isInApp: false });
  return 'Line/FBAN/FBAV/Instagram detected; normal Chrome=false';
});

// 7. Backup Validation & Secret Stripping (§4.2, §4.3)
test('backup-security-validation', () => {
  const sample = buildWorkspaceBackup({
    persona: {
      presetId: 'saas',
      companyName: 'Test Co',
      industry: 'SaaS',
      productService: 'CRM',
      targetCustomer: 'SME',
      priceRange: '50000',
      uniqueValue: 'Fast',
      commonObjections: 'Price',
      salesTone: 'Friendly',
    },
    deals: [
      {
        id: 'd1',
        company: 'Acme TH',
        contactName: 'Somchai',
        stage: 'proposal',
        temp: 'hot',
        value: 120000,
        lastContact: '2026-12-01',
        nextAction: 'Follow up',
        painPoints: ['Slow'],
        nextBestActions: {},
      } as Deal,
    ],
    packageTier: 'full',
    coachingChecks: { c1: true },
    roleplayHistory: [],
  });
  const exportedJson = JSON.stringify(sample);
  assert.equal(SECRET_KEY_PATTERN.test(exportedJson), false, 'Export JSON matched secret pattern');

  // Corrupt JSON
  assert.equal(validateBackup('{not-valid-json').ok, false);
  // Wrong app
  assert.equal(validateBackup({ ...sample, app: 'evil-app' }).ok, false);
  // Newer schemaVersion
  assert.equal(validateBackup({ ...sample, schemaVersion: SCHEMA_VERSION + 1 }).ok, false);
  // Oversized (>5MB)
  const bigStr = ' '.repeat(MAX_BACKUP_BYTES + 10);
  assert.equal(validateBackup(bigStr).ok, false);
  // Invalid deals shape
  assert.equal(validateBackup({ ...sample, data: { ...sample.data, deals: 'bad' } }).ok, false);
  assert.equal(validateBackup({ ...sample, data: { ...sample.data, deals: [{ company: '' }] } }).ok, false);

  // Strip secrets injected in backup
  const poisoned = {
    ...sample,
    apiKey: 'sk-LEAKED-TOP',
    data: {
      ...sample.data,
      persona: { ...sample.data.persona, api_key: 'sk-LEAKED-NESTED', bearer: 'tok', secretToken: 'xyz' },
    },
  };
  const vPoison = validateBackup(poisoned);
  assert.equal(vPoison.ok, true);
  if (vPoison.ok) {
    const cleanStr = JSON.stringify(vPoison.backup);
    assert.equal(cleanStr.includes('sk-LEAKED'), false, 'Leaked apiKey survived validateBackup!');
    assert.equal(SECRET_KEY_PATTERN.test(cleanStr), false, 'Secret key name survived validateBackup!');
  }
  const stripped = stripSecrets({ a: 1, apiKey: 'x', nested: { Authorization: 'y', safe: 'ok' } });
  assert.deepEqual(stripped, { a: 1, nested: { safe: 'ok' } });
  return 'All rejections (corrupt/app/ver/>5MB/deals) PASS + recursive stripSecrets PASS';
});

// 8. Legacy localStorage API Key Migration + Idempotency + Corrupt Snapshot (§4.2, §2.4)
test('legacy-migration-idempotent', () => {
  const local = makeMockStorage();
  const session = makeMockStorage();
  (globalThis as unknown as { window: Record<string, unknown> }).window = {
    localStorage: local,
    sessionStorage: session,
  };
  resetMemoryStorageForTests();

  // Seed legacy localStorage with apiKey + legacy deal with unknown stage
  const legacySecret = 'kie-legacy-secret-9999';
  local.setItem(
    LEGACY_STORAGE_KEYS.kie,
    JSON.stringify({ apiKey: legacySecret, model: 'gpt-4o', baseUrl: 'https://api.kie.ai/v1', tier: 'byok' })
  );
  local.setItem(
    LEGACY_STORAGE_KEYS.deals,
    JSON.stringify([{ id: 'leg-1', company: 'Legacy Corp', stage: 'mystery_stage', value: 55000 }])
  );

  const boot1 = runMigrations();
  assert.equal(boot1.kieSettings.apiKey, legacySecret, 'Key not loaded into memory');
  assert.equal(session.getItem(CSO_STORAGE_KEYS.kieSessionKey), legacySecret, 'Key not moved to sessionStorage');
  // Verify NO key in localStorage contains the legacy secret!
  const localDump = JSON.stringify(local._dump());
  assert.equal(localDump.includes(legacySecret), false, 'Legacy secret STILL in localStorage!');
  assert.equal(boot1.workspace.deals.length, 1);
  assert.equal(boot1.workspace.deals[0].company, 'Legacy Corp');
  assert.equal(boot1.workspace.deals[0].stage, 'new');
  assert.ok(boot1.workspace.deals[0].notes?.includes('mystery_stage'), 'Old stage not preserved in notes');

  // Run migration second time (idempotency)
  const boot2 = runMigrations();
  assert.deepEqual(boot2.workspace.deals, boot1.workspace.deals, 'Migration not idempotent!');
  assert.equal(boot2.kieSettings.apiKey, legacySecret);

  // Corrupt JSON backup test
  local.setItem(CSO_STORAGE_KEYS.workspace, '{corrupt json!!!');
  const bootCorrupt = runMigrations();
  assert.ok(bootCorrupt.corruptKeysSaved.length >= 1, 'Corrupt snapshot not saved');
  const corruptKey = bootCorrupt.corruptKeysSaved[0];
  assert.ok(corruptKey.startsWith(CSO_STORAGE_KEYS.corruptPrefix));
  assert.equal(local.getItem(corruptKey), '{corrupt json!!!');

  // Verify migrateDeal sets defaults safely
  const m = migrateDeal({ company: 'Test', stage: 'weird' }, '2026-12-07T00:00:00.000Z');
  assert.ok(m && m.stage === 'new' && m.bant?.budget === false && Array.isArray(m.activities));
  return 'Legacy key migrated local->session & scrubbed; unknown stage->new+note; idempotent; corrupt snapshot saved';
});

let failed = 0;
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'} | ${r.id} | ${r.detail}`);
  if (!r.ok) failed++;
}
process.exit(failed > 0 ? 1 : 0);
