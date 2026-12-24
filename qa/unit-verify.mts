import assert from 'node:assert/strict';
import { INDUSTRY_PRESETS } from '../src/lib/industryPresets';
import { weightedForecast, dealAgeDays, dealAgingStatus } from '../src/lib/forecast';
import { marginGuard, formatQuoteNo, allocateQuoteNumber, defaultValidUntil } from '../src/lib/pricing';
import { localTodayIsoDate, formatDuration, escapeCsvCell } from '../src/lib/formatters';
import { resolveTrustedUpstreamUrl } from '../src/lib/upstreamUrl';
import { validateAudioUpload, MAX_AUDIO_UPLOAD_BYTES } from '../src/lib/audioUpload';
import {
  validateBackup,
  stripSecrets,
  buildWorkspaceBackup,
  prepareBackupImport,
  mergeWorkspaceSnapshots,
  MAX_BACKUP_BYTES,
  SECRET_KEY_PATTERN,
} from '../src/lib/backup';
import { detectInAppBrowser } from '../src/lib/inAppBrowser';
import {
  runMigrations,
  migrateDeal,
  applyDealStageMove,
  sanitizeDealPatchForLossGuard,
  normalizeHttpsUrl,
  EMPTY_KNOWLEDGE_BASE,
  EMPTY_PERSONA,
} from '../src/lib/migrations';
import {
  CSO_STORAGE_KEYS,
  LEGACY_STORAGE_KEYS,
  clearKeysWithPrefix,
  resetMemoryStorageForTests,
} from '../src/lib/storage';
import { INITIAL_DEALS } from '../src/lib/mock-data';
import {
  isBlockedAddress,
  validatePublicHttpsUrl,
  validateAppsScriptUrl,
  sanitizePayload,
} from '../src/lib/v4/netSafety';
import { hasValidSecret, rateLimit } from '../src/lib/v4/apiGuard';
import {
  GEMINI_MODELS,
  KIE_MODELS,
  detectAiProvider,
  getAiModeDisplayLabel,
  isGeminiApiKey,
  resolveAiMode,
  sendKieChat,
  transcribeAudioWithGeminiDirect,
} from '../src/lib/kieClient';
import {
  canTranscribeUploadedAudio,
  resolveTranscriptionMode,
} from '../src/lib/transcription';
import {
  APPS_SCRIPT_TEMPLATE,
  isGoogleSheetUrl,
  mapSheetRowsToDeals,
  parseGoogleSheetUrl,
  parseGvizJsonResponse,
  pullFromGoogleSheetUrl,
  syncGoogleSheets,
} from '../src/lib/sheetsClient';
import {
  buildRepPerformance,
  sortReps,
  buildTeamTotals,
  buildCoachingFixes,
} from '../src/lib/v4/teamPerformance';
import { buildFollowUpAlerts } from '../src/lib/v3/followUp';
import {
  buildInitialMeetingRecords,
  buildInitialDealOutcomes,
  buildInitialCoachingPlans,
  buildCrmDraftFromRecord,
} from '../src/lib/seedMeetings';
import {
  selectPendingCrmDrafts,
  selectStuckQuestions,
} from '../src/lib/selectors';
import { buildPreMeetingResearch } from '../src/lib/agents/researcher';
import {
  buildManagerOneOnOneBriefs,
  buildManagerPipelineAudit,
  computeA6FollowUpNotifications,
  FB_PAGE_BOOKMARKLET_JS,
  parsePipelineCsvToAuditInput,
  scrubPii,
} from '../src/lib/managerPipelineAudit';
import { matchProductsAndCaseStudies } from '../src/lib/agents/matcher';
import { analyzeWinLoss } from '../src/lib/agents/winloss';
import { generateBusinessInsights } from '../src/lib/agents/business';
import { deriveTeamCoachingProfiles } from '../src/lib/agents/coaching';
import { buildProductTrainingQuiz } from '../src/lib/agents/quiz';
import {
  anonymizeTextForPdpa,
  buildRoleplayScenariosFromHub,
  verifyScenariosPdpaAnonymized,
} from '../src/lib/agents/roleplay';
import {
  STAKEHOLDER_ROLE_LABELS,
  MEDDIC_LABELS,
  computeDealHealthScore,
  selectWeeklyInspectionDeals,
  computeForecastGrid,
  analyzeCallScorecard,
  generateThaiFollowUpScripts,
  buildMutualActionPlan,
  NO_DISCOUNT_TRADEOFFS,
  buildFlowAccountHandoffPacket,
} from '../src/lib/salesIntelligence';
import { SCHEMA_VERSION, type Deal, type KnowledgeBase, type MeetingRecord } from '../src/lib/types';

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

  // Verify migrateDeal sets defaults safely + preserves quoteNo + forces lossReason on lost
  const m = migrateDeal({ company: 'Test', stage: 'weird', quoteNo: 'QT-2026-0042' }, '2026-12-07T00:00:00.000Z');
  assert.ok(m && m.stage === 'new' && m.quoteNo === 'QT-2026-0042' && m.bant?.budget === false && Array.isArray(m.activities));
  const mLost = migrateDeal({ company: 'Lost Co', stage: 'lost' }, '2026-12-07T12:00:00.000Z');
  assert.equal(mLost?.stage, 'lost');
  assert.equal(mLost?.lossReason, 'other', 'Lost stage migration missing lossReason fallback');
  return 'Legacy key migrated local->session & scrubbed; unknown stage->new+note; idempotent; corrupt snapshot & loss guard';
});

// 9. Fable Fix: SSRF & Env-Key Exfiltration Guard
test('fable-ssrf-upstream-allowlist', () => {
  assert.equal(resolveTrustedUpstreamUrl(undefined, { usingServerEnvKey: true }).ok, true);
  assert.equal(resolveTrustedUpstreamUrl('https://api.kie.ai/v1/', { usingServerEnvKey: true }).ok, true);
  assert.equal(resolveTrustedUpstreamUrl('https://api.openai.com/v1', { usingServerEnvKey: true }).ok, false, 'Must block custom host with server env key');
  assert.equal(resolveTrustedUpstreamUrl('https://api.openai.com/v1', { usingServerEnvKey: false }).ok, true, 'Allow openai host with BYOK key');
  assert.equal(resolveTrustedUpstreamUrl('http://api.kie.ai/v1', { usingServerEnvKey: false }).ok, false, 'Must block HTTP');
  assert.equal(resolveTrustedUpstreamUrl('https://evil.attacker.com/v1', { usingServerEnvKey: false }).ok, false, 'Must block arbitrary HTTPS');
  assert.equal(resolveTrustedUpstreamUrl('https://169.254.169.254/latest', { usingServerEnvKey: false }).ok, false, 'Must block metadata IP');
  assert.equal(resolveTrustedUpstreamUrl('https://user:pass@api.kie.ai/v1', { usingServerEnvKey: false }).ok, false, 'Must block URL credentials');
  assert.equal(resolveTrustedUpstreamUrl('https://api.kie.ai:8443/v1', { usingServerEnvKey: false }).ok, false, 'Must block non-443 port');
  const oaDefault = resolveTrustedUpstreamUrl(undefined, { usingServerEnvKey: true, expectedServerHost: 'api.openai.com' });
  assert.equal(oaDefault.ok && oaDefault.baseUrl, 'https://api.openai.com/v1');
  assert.equal(resolveTrustedUpstreamUrl('https://api.kie.ai/v1', { usingServerEnvKey: true, expectedServerHost: 'api.openai.com' }).ok, false, 'Must prevent sending OpenAI key to api.kie.ai');
  return 'Strict HTTPS allowlist + server-env-key pin to matching provider PASS';
});

// 10. Fable Fix: Audio Upload Size & MIME Validation
test('fable-audio-upload-validation', () => {
  assert.equal(validateAudioUpload({ name: 'call.mp3', size: 1024, type: 'audio/mpeg' }).ok, true);
  assert.equal(validateAudioUpload({ name: 'voice.webm', size: 2048, type: 'video/webm' }).ok, true);
  const tooBig = validateAudioUpload({ name: 'huge.mp3', size: MAX_AUDIO_UPLOAD_BYTES + 1, type: 'audio/mpeg' });
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.equal(tooBig.status, 413);
  const badType = validateAudioUpload({ name: 'payload.html', size: 500, type: 'text/html' });
  assert.equal(badType.ok, false);
  if (!badType.ok) assert.equal(badType.status, 415);
  return 'Size limit (25MB -> 413) + audio MIME/ext check (-> 415) PASS';
});

// 11. Fable Fix: Corrupt Secret Redaction + Never Save Corrupt Kie + clearKeysWithPrefix
test('fable-corrupt-secret-redaction', () => {
  const local = makeMockStorage();
  const session = makeMockStorage();
  (globalThis as unknown as { window: Record<string, unknown> }).window = {
    localStorage: local,
    sessionStorage: session,
  };
  resetMemoryStorageForTests();

  const leakedToken = 'sk-proj-TOPSECRET123456';
  local.setItem(LEGACY_STORAGE_KEYS.kie, `{ "apiKey": "${leakedToken}", broken`);
  local.setItem(CSO_STORAGE_KEYS.kiePublic, `{ broken-public `);
  local.setItem(CSO_STORAGE_KEYS.workspace, `{"apiKey":"${leakedToken}","bad":`);

  const boot = runMigrations(new Date('2026-12-07T08:00:00Z'));
  const dump = JSON.stringify(local._dump());
  assert.equal(dump.includes(leakedToken), false, 'Corrupt snapshot leaked raw secret!');
  assert.ok(boot.corruptKeysSaved.every((k) => !k.endsWith('.kie') && !k.endsWith('.kiePublic')), 'Corrupt key storage saved snapshot!');

  clearKeysWithPrefix('local', CSO_STORAGE_KEYS.corruptPrefix);
  const afterSweep = JSON.stringify(local._dump());
  assert.equal(afterSweep.includes(CSO_STORAGE_KEYS.corruptPrefix), false, 'clearKeysWithPrefix failed to purge corrupt keys');
  return 'Corrupt kie never snapshot, secrets redacted in workspace corrupt snapshot, clearKeysWithPrefix PASS';
});

// 12. Fable Fix: Stable Sequential Quotation Allocation
test('fable-stable-quote-allocation', () => {
  const yr2026 = new Date(2026, 6, 15);
  const a1 = allocateQuoteNumber([], yr2026, 0);
  assert.equal(a1.quoteNo, 'QT-2026-0001');
  const a2 = allocateQuoteNumber(['QT-2026-0001', 'QT-2025-0099'], yr2026, a1.seq);
  assert.equal(a2.quoteNo, 'QT-2026-0002');
  const a3 = allocateQuoteNumber(['QT-2026-0002'], yr2026, 5);
  assert.equal(a3.quoteNo, 'QT-2026-0006', 'Must respect persisted sequence counter above existing deals');
  return `${a1.quoteNo} -> ${a2.quoteNo} -> ${a3.quoteNo} (ignores 2025, monotonically increasing)`;
});

// 13. Fable Fix: Local ISO Date + Honest Duration Formatting
test('fable-local-date-and-duration', () => {
  const localMorning = new Date(2026, 11, 7, 0, 30, 0);
  assert.equal(localTodayIsoDate(0, localMorning), '2026-12-07');
  assert.equal(localTodayIsoDate(3, localMorning), '2026-12-10');
  assert.equal(formatDuration(null), 'ไม่ทราบความยาว');
  assert.equal(formatDuration(undefined), 'ไม่ทราบความยาว');
  assert.equal(formatDuration(-1), 'ไม่ทราบความยาว');
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');

  const lostDeal = { id: 'd-lost', stage: 'lost', lossReason: 'price' } as Deal;
  const wipedAttempt = sanitizeDealPatchForLossGuard(lostDeal, { stage: 'lost', lossReason: undefined });
  assert.equal('lossReason' in wipedAttempt, false, 'Must not wipe existing lossReason when staying lost');
  const reopened = sanitizeDealPatchForLossGuard(lostDeal, { stage: 'proposal', lossReason: undefined });
  assert.equal(reopened.stage, 'proposal');
  return 'Local calendar date, formatDuration(null), & sanitizeDealPatchForLossGuard PASS';
});

// 14. A2 Pre-Meeting Researcher & A3 Product/Case Matcher
test('a2-a3-research-and-match', () => {
  const preset = INDUSTRY_PRESETS[0];
  const urlNorm = normalizeHttpsUrl('siamlogistics.co.th');
  assert.equal(urlNorm.valid, true);
  assert.equal(urlNorm.value, 'https://siamlogistics.co.th/');
  assert.equal(normalizeHttpsUrl('javascript:alert(1)').valid, false);

  const kb: KnowledgeBase = {
    websiteUrl: 'https://crystal.co.th',
    fanpageUrl: '',
    productFiles: [
      {
        id: 'pf-erp',
        name: 'ERP-Integration-Spec.md',
        text: 'รองรับการ Export Excel และเชื่อมต่อ SAP B1 สำหรับทีมโลจิสติกส์ 18 คน',
        addedAt: new Date().toISOString(),
      },
    ],
    caseStudies: [
      {
        id: 'cs-logi',
        customer: 'เคสขนส่งภาคตะวันออก',
        industry: 'โลจิสติกส์',
        problem: 'ทีมขาย 18 คนบันทึกข้อมูลใน Excel กระจัดกระจาย',
        solution: 'ใช้ระบบบันทึกเสียง MoM และ Dashboard Real-time',
        result: 'ลดเวลาคีย์ข้อมูลลง 65% ใน 14 วัน',
      },
    ],
  };

  const brief = buildPreMeetingResearch({
    company: 'บริษัท สยามโลจิสติกส์ กรุ๊ป จำกัด',
    url: 'siamlogistics.co.th',
    pastedNotes: 'ทีมขาย 18 คนบันทึกข้อมูลใน Excel กระจัดกระจาย ต้องการเห็น Pipeline เร็วขึ้น',
    deal: INITIAL_DEALS[0],
    persona: preset.persona,
    preset,
    knowledge: kb,
  });

  assert.equal(brief.url, 'https://siamlogistics.co.th/');
  const allItems = [
    ...brief.snapshot,
    ...brief.likelyPains,
    ...brief.talkingPoints,
    ...brief.questionsToAsk,
  ];
  assert.ok(allItems.length >= 4, 'Expected populated brief sections');
  assert.ok(allItems.some((i) => i.source === 'pasted' && i.confidence === 'high'), 'Expected high-confidence pasted item');
  assert.ok(allItems.some((i) => i.source === 'url'), 'Expected url-sourced item');
  const hypotheses = allItems.filter((i) => i.source === 'hypothesis');
  for (const h of hypotheses) {
    assert.equal(h.needsVerification, true, 'Hypothesis items must set needsVerification=true');
  }

  const matchWithKb = matchProductsAndCaseStudies({
    painPoints: ['ทีมขาย 18 คนบันทึกข้อมูลใน Excel กระจัดกระจาย'],
    deal: INITIAL_DEALS[0],
    persona: preset.persona,
    preset,
    knowledge: kb,
  });
  assert.equal(matchWithKb.kbEmpty, false);
  assert.equal(matchWithKb.products[0].source, 'kb');
  assert.equal(matchWithKb.caseStudies[0].source, 'kb');

  const matchEmptyKb = matchProductsAndCaseStudies({
    painPoints: ['ราคาสูง'],
    persona: preset.persona,
    preset,
    knowledge: EMPTY_KNOWLEDGE_BASE,
  });
  assert.equal(matchEmptyKb.kbEmpty, true);
  assert.equal(matchEmptyKb.caseStudies[0].source, 'preset');
  return `URL normalized, pasted/url/hypothesis badges verified, KB match (${matchWithKb.products[0].name}) vs Preset fallback PASS`;
});

// 15. A4 Hub & A5 Auto-CRM Draft + Stuck Questions Selectors
test('a4-a5-hub-and-draft', () => {
  const now = new Date();
  const records = buildInitialMeetingRecords(now);
  assert.equal(records.length, 5);

  const draft = buildCrmDraftFromRecord(records[0], INITIAL_DEALS[0], now.toISOString());
  assert.equal(draft.recordId, records[0].id);
  assert.equal(draft.dealId, records[0].dealId);
  assert.equal(draft.status, 'draft');
  assert.ok(draft.changes.length >= 2, 'Draft must contain field diff changes');

  const appliedDraft = { ...draft, id: 'draft-applied', status: 'applied' as const };
  const pending = selectPendingCrmDrafts([draft, appliedDraft], records[0].dealId);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, draft.id);

  const unanswered = selectStuckQuestions(records, { unansweredOnly: true });
  const allStuck = selectStuckQuestions(records, { unansweredOnly: false });
  assert.ok(unanswered.length >= 3, `Expected >=3 unanswered stuck questions, got ${unanswered.length}`);
  assert.ok(allStuck.length > unanswered.length, 'Expected both answered and unanswered stuck questions');
  return `Draft diff (${draft.changes.length} changes), pending filter=1/2, stuckQuestions=${unanswered.length}/${allStuck.length} PASS`;
});

// 16. A6 Win/Loss & A8 Business Advisor n>=3 Honesty Guard
test('a6-a8-honesty-guard', () => {
  const now = new Date();
  const records = buildInitialMeetingRecords(now);
  const outcomes = buildInitialDealOutcomes(now);

  // Small sample (n < 3) must flag insufficient
  const smallWL = analyzeWinLoss({
    outcomes: outcomes.slice(0, 2),
    deals: INITIAL_DEALS,
    meetingRecords: records.slice(0, 2),
    filter: { now },
  });
  assert.equal(smallWL.insufficientData, true, 'A6 must flag insufficientData when n < 3');
  assert.equal(smallWL.winRatePct, null, 'A6 must not fabricate winRatePct when n < 3');

  const smallBiz = generateBusinessInsights({
    meetingRecords: records.slice(0, 2),
    deals: INITIAL_DEALS,
    knowledge: EMPTY_KNOWLEDGE_BASE,
    filter: { now },
  });
  assert.equal(smallBiz.product.insufficient, true);
  assert.equal(smallBiz.service.insufficient, true);
  assert.equal(smallBiz.pricing.insufficient, true);
  assert.equal(smallBiz.promotion.insufficient, true);

  // Full seed (n >= 3) must unlock A6 & all 4 A8 pillars
  const fullWL = analyzeWinLoss({
    outcomes,
    deals: INITIAL_DEALS,
    meetingRecords: records,
    filter: { now },
  });
  assert.equal(fullWL.insufficientData, false);
  assert.equal(fullWL.wonCount, 3);
  assert.equal(fullWL.lostCount, 3);
  assert.ok(fullWL.winRatePct !== null);

  const fullBiz = generateBusinessInsights({
    meetingRecords: records,
    deals: INITIAL_DEALS,
    knowledge: EMPTY_KNOWLEDGE_BASE,
    filter: { now },
  });
  assert.equal(fullBiz.product.insufficient, false);
  assert.equal(fullBiz.service.insufficient, false);
  assert.equal(fullBiz.pricing.insufficient, false);
  assert.equal(fullBiz.promotion.insufficient, false);
  assert.ok(
    fullBiz.product.cards.length >= 1 &&
      fullBiz.service.cards.length >= 1 &&
      fullBiz.pricing.cards.length >= 1 &&
      fullBiz.promotion.cards.length >= 1,
    'Expected cards across all 4 Business Advisor pillars when n >= 3'
  );
  return 'n<3 => insufficient=true (A6+A8); n>=3 => A6 (3W/3L) + A8 4/4 pillars populated PASS';
});

// 17. A7 Coaching 30-60-90 & A9 Product Training Quiz from A4 + KB
test('a7-a9-coaching-quiz', () => {
  const now = new Date();
  const preset = INDUSTRY_PRESETS[0];
  const records = buildInitialMeetingRecords(now);
  const plans = buildInitialCoachingPlans(records, now.toISOString());

  const profiles = deriveTeamCoachingProfiles({
    meetingRecords: records,
    coachingPlans: plans,
    deals: INITIAL_DEALS,
    activePreset: preset,
  });
  assert.equal(profiles.length, 4);
  const nat = profiles.find((p) => p.rep.id === 'rep-nat');
  assert.ok(nat && nat.a4RecordCount >= 2 && nat.plan.d30.length >= 1 && nat.basedOnRecordIds.length >= 2);

  const kb: KnowledgeBase = {
    websiteUrl: 'https://example.co.th',
    fanpageUrl: '',
    productFiles: [
      {
        id: 'pf-1',
        name: 'PDPA-Cloud-Spec.md',
        text: 'ข้อมูลบันทึกการประชุมจัดเก็บในโซนสิงคโปร์ตามมาตรฐาน PDPA พร้อมเข้ารหัส AES-256',
        addedAt: now.toISOString(),
      },
    ],
    caseStudies: [
      {
        id: 'cs-1',
        customer: 'คลินิกตัวอย่างทองหล่อ',
        industry: 'คลินิกความงาม',
        problem: 'ตอบแชทช้าหลัง 19.00 น.',
        solution: 'ใช้ระบบ AI ติดตามเคสอัตโนมัติ',
        result: 'กู้เคสหลุดได้เพิ่ม 4 เคส/เดือน',
      },
    ],
  };

  const quiz = buildProductTrainingQuiz({
    meetingRecords: records,
    knowledge: kb,
    persona: EMPTY_PERSONA,
    activePreset: preset,
  });
  assert.ok(quiz.questions.some((q) => q.sourceType === 'a4_gap'), 'Quiz must include real A4 stuckQuestions');
  assert.ok(quiz.questions.some((q) => q.sourceType === 'kb'), 'Quiz must include KB questions');
  assert.ok(quiz.questions.some((q) => q.sourceType === 'preset'), 'Quiz must include preset questions');
  return `A7 profiles=4 (nat A4=${nat.a4RecordCount}); A9 quiz=${quiz.questions.length} Qs (a4_gap+kb+preset) PASS`;
});

// 18. A10 Role-Play PDPA Anonymization
test('a10-pdpa-anonymization', () => {
  const now = new Date();
  const preset = INDUSTRY_PRESETS[0];
  const records = buildInitialMeetingRecords(now);
  const plans = buildInitialCoachingPlans(records, now.toISOString());

  const scenarios = buildRoleplayScenariosFromHub({
    meetingRecords: records,
    coachingPlans: plans,
    deals: INITIAL_DEALS,
    activePreset: preset,
  });
  assert.ok(scenarios.length >= 3, `Expected >=3 anonymized A10 scenarios, got ${scenarios.length}`);
  const pdpaCheck = verifyScenariosPdpaAnonymized(scenarios, INITIAL_DEALS, records);
  assert.equal(pdpaCheck.clean, true, `PDPA PII leak detected: ${pdpaCheck.leaks.join('; ')}`);
  return `${scenarios.length} A10 hub scenarios generated with 0 PII leaks PASS`;
});

// 19. V2 Backup Export/Validate/Merge + Secret Stripping for A4-A8 Slices
test('v2-backup-replace-merge', () => {
  const now = new Date();
  const records = buildInitialMeetingRecords(now);
  const outcomes = buildInitialDealOutcomes(now);
  const plans = buildInitialCoachingPlans(records, now.toISOString());
  const draft = buildCrmDraftFromRecord(records[0], INITIAL_DEALS[0], now.toISOString());

  const backup = buildWorkspaceBackup(
    {
      persona: { ...EMPTY_PERSONA, companyName: 'Crystal Merge Co' },
      deals: INITIAL_DEALS.slice(0, 2),
      packageTier: 'full',
      coachingChecks: { 'rep-nat::0': true },
      roleplayHistory: [],
      onboarding: {
        completedAt: now.toISOString(),
        industryPreset: 'b2b-saas',
        teamSize: 12,
        hasExistingCrm: true,
        crmName: 'hubspot',
        wantsApiSync: true,
      },
      knowledge: {
        websiteUrl: 'https://crystal.co.th',
        fanpageUrl: '',
        productFiles: [
          { id: 'pf-merge', name: 'spec.md', text: 'สเปกสินค้า', addedAt: now.toISOString() },
        ],
        caseStudies: [
          { id: 'cs-merge', customer: 'Cust M', problem: 'P', solution: 'S', result: 'R' },
        ],
      },
      meetingRecords: records.slice(0, 2),
      crmDrafts: [draft],
      outcomes: outcomes.slice(0, 2),
      coachingPlans: plans.slice(0, 2),
      actionedInsightIds: ['ins-pricing-roi-credit-terms'],
    },
    now
  );

  // Inject secret inside nested new slice and ensure validateBackup scrubs it
  const poisoned = {
    ...backup,
    data: {
      ...backup.data,
      onboarding: { ...backup.data.onboarding, apiKey: 'sk-LEAKED-ONBOARDING', bearerToken: 'bad' },
    },
  };
  const validated = validateBackup(poisoned);
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  const serialized = JSON.stringify(validated.backup);
  assert.equal(serialized.includes('sk-LEAKED-ONBOARDING'), false, 'Secret survived in onboarding slice');
  assert.equal(SECRET_KEY_PATTERN.test(serialized), false, 'Secret key pattern matched validated backup');
  assert.equal(validated.summary.meetingRecordCount, 2);
  assert.equal(validated.summary.caseStudyCount, 1);
  assert.equal(validated.summary.productFileCount, 1);

  const currentWorkspace = {
    schemaVersion: SCHEMA_VERSION,
    persona: { ...EMPTY_PERSONA, companyName: 'Existing Co' },
    deals: INITIAL_DEALS.slice(2, 4),
    packageTier: 'core' as const,
    coachingChecks: { existing: true },
    roleplayHistory: [],
    onboarding: null,
    knowledge: EMPTY_KNOWLEDGE_BASE,
    meetingRecords: records.slice(2, 4),
    crmDrafts: [],
    outcomes: outcomes.slice(2, 4),
    coachingPlans: plans.slice(2, 4),
    actionedInsightIds: ['ins-old'],
  };

  const incoming = prepareBackupImport(validated.backup, now.toISOString());
  const merged = mergeWorkspaceSnapshots(currentWorkspace, incoming, now.toISOString());
  assert.equal(merged.deals.length, 4, 'Merge must combine unique deals');
  assert.equal(merged.meetingRecords.length, 4, 'Merge must combine unique A4 records');
  assert.equal(merged.outcomes.length, 4, 'Merge must combine unique A6 outcomes');
  assert.equal(merged.coachingPlans.length, 4, 'Merge must combine rep coaching plans');
  assert.equal(merged.knowledge.caseStudies.length, 1);
  assert.equal(merged.actionedInsightIds.length, 2);
  assert.equal(merged.onboarding?.teamSize, 12);
  return 'V2 A4-A8 backup export, nested secret scrub, summary counts & Replace/Merge PASS';
});

// 20. Fable Final Reverse-Check Hardening (CSV Formula Injection + Phone PDPA + Backup Element Checks)
test('fable-final-csv-pdpa-backup', () => {
  // CSV formula neutralization (=, +, -, @, \t, \r)
  assert.equal(escapeCsvCell('=HYPERLINK("https://evil.test","click")'), `"'=HYPERLINK(""https://evil.test"",""click"")"`);
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), `'+SUM(A1:A2)`);
  assert.equal(escapeCsvCell('-cmd|calc'), `'-cmd|calc`);
  assert.equal(escapeCsvCell('@evil'), `'@evil`);
  assert.equal(escapeCsvCell(480000), '480000');
  assert.equal(escapeCsvCell('บริษัท ปกติ จำกัด'), 'บริษัท ปกติ จำกัด');

  // PDPA phone formats (+66 & dotted)
  const scrubbedPhone = anonymizeTextForPdpa(
    'ติดต่อ +66 81-234-5678 หรือ 089.771.2340 หรือ 02-555-1234 ได้เลย',
    [],
    []
  );
  assert.equal(scrubbedPhone.includes('81-234-5678'), false);
  assert.equal(scrubbedPhone.includes('089.771.2340'), false);
  assert.equal(scrubbedPhone.includes('02-555-1234'), false);

  // Backup rejects malformed array elements inside meetingRecords / crmDrafts / outcomes
  const baseValid = buildWorkspaceBackup({
    persona: { ...EMPTY_PERSONA, companyName: 'Test Co' },
    deals: INITIAL_DEALS.slice(0, 1),
    packageTier: 'full',
    coachingChecks: {},
    roleplayHistory: [],
  });
  assert.equal(validateBackup({ ...baseValid, data: { ...baseValid.data, meetingRecords: ['bad'] } }).ok, false);
  assert.equal(validateBackup({ ...baseValid, data: { ...baseValid.data, crmDrafts: [{}] } }).ok, false);
  assert.equal(validateBackup({ ...baseValid, data: { ...baseValid.data, outcomes: [{ dealId: 'd1', result: 'invalid' }] } }).ok, false);
  return 'CSV formula neutralization, +66/dotted PDPA scrub, & backup item validation PASS';
});

test('v4-ssrf-and-sheets-sanitizer', () => {
  for (const h of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.5', '172.20.1.1', 'localhost', '[::1]', '::ffff:127.0.0.1', 'fd00::1', '2130706433', 'metadata.google.internal']) {
    assert.equal(isBlockedAddress(h), true, h);
  }
  for (const h of ['64:ff9b::7f00:1', '[64:ff9b::a00:1]', '64:ff9b:1::1', '2002:7f00:1::1', '[2002:c0a8:101::1]']) {
    assert.equal(isBlockedAddress(h), true, h);
  }
  assert.equal(isBlockedAddress('example.com'), false);
  assert.equal(isBlockedAddress('8.8.8.8'), false);
  assert.equal(validatePublicHttpsUrl('http://example.com').ok, false);
  assert.equal(validatePublicHttpsUrl('https://169.254.169.254/latest').ok, false);
  assert.equal(validatePublicHttpsUrl('https://user:pw@example.com').ok, false);
  assert.equal(validatePublicHttpsUrl('example.com').ok, true);
  assert.equal(validateAppsScriptUrl('https://script.google.com/macros/s/abc/exec').ok, true);
  assert.equal(validateAppsScriptUrl('https://evil.example.com/macros/s/abc/exec').ok, false);
  const clean = sanitizePayload({ a: '=HYPERLINK("x")', b: ['+1', 5], __proto__: { x: 1 } }) as Record<string, unknown>;
  assert.equal(clean.a, `'=HYPERLINK("x")`);
  assert.deepEqual(clean.b, [`'+1`, 5]);
  return 'SSRF blocklist, HTTPS/Apps Script URL validation, formula-stripped payloads PASS';
});

test('v4-team-performance', () => {
  const records = buildInitialMeetingRecords();
  const rows = buildRepPerformance(INITIAL_DEALS, records);
  assert.ok(rows.length > 0);
  const byRev = sortReps(rows, 'closedRevenue');
  for (let i = 1; i < byRev.length; i++) assert.ok(byRev[i - 1].closedRevenue >= byRev[i].closedRevenue);
  const totals = buildTeamTotals(INITIAL_DEALS, records);
  assert.equal(totals.meetings, records.length);
  assert.equal(rows.reduce((s, r) => s + r.total, 0), totals.total);
  const fixes = buildCoachingFixes(INITIAL_DEALS, records, buildFollowUpAlerts(INITIAL_DEALS, '2026-01-01'));
  assert.ok(fixes.length >= 1 && fixes.length <= 3);
  return `${rows.length} reps, ${fixes.length} coaching fixes from ${records.length} A4 records PASS`;
});

test('v4-2-ai-mode-server-session', () => {
  // Guest without BYOK -> smart-template
  assert.equal(resolveAiMode({ apiKey: '', tier: 'byok' }, false, false), 'smart-template');
  // Authenticated Cloud session with server AI ready -> kie-ai (no BYOK required!)
  assert.equal(resolveAiMode({ apiKey: '', tier: 'byok' }, false, true), 'kie-ai');
  // Explicit demo tier overrides server session
  assert.equal(resolveAiMode({ apiKey: '', tier: 'demo' }, true, true), 'smart-template');
  // BYOK verified works even without server session
  assert.equal(resolveAiMode({ apiKey: 'AIzaTestKey', tier: 'byok' }, true, false), 'kie-ai');
  return 'Guest=smart-template, Auth+Server=kie-ai (zero BYOK friction), explicit Demo=smart-template PASS';
});

test('v4-2-api-guard-secret-and-ratelimit', () => {
  const prev = process.env.AITEAMMATE_API_SECRET;
  process.env.AITEAMMATE_API_SECRET = 'test-secret-abc12345';
  try {
    const good = new Headers({ 'x-aiteammate-secret': 'test-secret-abc12345' });
    const bad = new Headers({ 'x-aiteammate-secret': 'wrong-secret' });
    assert.equal(hasValidSecret(good), true);
    assert.equal(hasValidSecret(bad), false);
    assert.equal(hasValidSecret(new Headers()), false);
  } finally {
    if (prev === undefined) delete process.env.AITEAMMATE_API_SECRET;
    else process.env.AITEAMMATE_API_SECRET = prev;
  }
  const t0 = 1_700_000_000_000;
  assert.equal(rateLimit('unit-scope', '1.2.3.4', 2, 60_000, t0), true);
  assert.equal(rateLimit('unit-scope', '1.2.3.4', 2, 60_000, t0 + 100), true);
  assert.equal(rateLimit('unit-scope', '1.2.3.4', 2, 60_000, t0 + 200), false);
  assert.equal(rateLimit('unit-scope', '1.2.3.4', 2, 60_000, t0 + 61_000), true);
  return 'Constant-time secret validation + sliding window rateLimit PASS';
});

const asyncTests: Array<() => Promise<void>> = [];
function testAsync(id: string, fn: () => Promise<string | void>) {
  asyncTests.push(async () => {
    try {
      const detail = (await fn()) || 'PASS';
      results.push({ id, ok: true, detail });
    } catch (err) {
      results.push({
        id,
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

test('gemini-provider-helpers', () => {
  assert.equal(GEMINI_MODELS.length, 4);
  assert.equal(KIE_MODELS.length, 4);
  assert.equal(isGeminiApiKey('AIzaSyDemoKey12345'), true);
  assert.equal(isGeminiApiKey('  AIzaSyPaddedKey  '), true);
  assert.equal(isGeminiApiKey('sk-123456'), false);
  assert.equal(isGeminiApiKey('kie_123456'), false);
  assert.equal(isGeminiApiKey(''), false);
  assert.equal(isGeminiApiKey(null), false);

  // detectAiProvider priority: AIza key > explicit provider > openai baseUrl > kie
  assert.equal(detectAiProvider({ apiKey: 'AIzaSyOverride', baseUrl: 'https://api.openai.com/v1', provider: 'kie' }), 'gemini');
  assert.equal(detectAiProvider({ apiKey: '', baseUrl: 'https://api.kie.ai/v1', provider: 'gemini' }), 'gemini');
  assert.equal(detectAiProvider({ apiKey: 'sk-123', baseUrl: 'https://api.kie.ai/v1', provider: 'openai' }), 'openai');
  assert.equal(detectAiProvider({ apiKey: 'sk-123', baseUrl: 'https://api.openai.com/v1' }), 'openai');
  assert.equal(detectAiProvider({ apiKey: 'kie_123', baseUrl: 'https://api.kie.ai/v1' }), 'kie');

  // getAiModeDisplayLabel
  assert.equal(getAiModeDisplayLabel('smart-template', { apiKey: 'AIzaSy123', baseUrl: '' }), 'Smart Template');
  assert.equal(getAiModeDisplayLabel('kie-ai', { apiKey: 'AIzaSy123', baseUrl: '' }), 'AI (Gemini)');
  assert.equal(getAiModeDisplayLabel('kie-ai', { apiKey: 'sk-123', baseUrl: 'https://api.openai.com/v1' }), 'AI (OpenAI)');
  assert.equal(getAiModeDisplayLabel('kie-ai', { apiKey: 'kie_123', baseUrl: 'https://api.kie.ai/v1' }), 'AI (Kie.ai)');
  return 'isGeminiApiKey, detectAiProvider, getAiModeDisplayLabel, GEMINI_MODELS/KIE_MODELS PASS';
});

testAsync('gemini-direct-browser-chat-and-transcription-mode', async () => {
  const prevStatic = process.env.NEXT_PUBLIC_STATIC_EXPORT;
  const prevFetch = globalThis.fetch;
  process.env.NEXT_PUBLIC_STATIC_EXPORT = '1';

  const secretKey = 'AIzaSySuperSecretUnitTestKey999';
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody: Record<string, unknown> = {};

  try {
    // 1. Successful direct Gemini call (with non-gemini model -> must default to gemini-2.5-flash)
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'สวัสดีจาก Gemini จริง' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const okRes = await sendKieChat(
      {
        apiKey: secretKey,
        model: 'gpt-4o-mini',
        baseUrl: 'https://api.kie.ai/v1',
        tier: 'byok',
        provider: 'gemini',
        rememberKey: false,
      },
      [
        { role: 'system', content: 'คุณคือโค้ชขาย B2B' },
        { role: 'user', content: 'สวัสดีครับ' },
        { role: 'assistant', content: 'ยินดีต้อนรับครับ' },
        { role: 'user', content: 'ขอสรุปขั้นตอน' },
      ],
      320
    );

    assert.equal(okRes.ok, true);
    assert.equal(okRes.provider, 'gemini-byok');
    assert.equal(okRes.aiSource, 'kie-ai');
    assert.equal(okRes.content, 'สวัสดีจาก Gemini จริง');
    assert.ok(
      capturedUrl.endsWith('/models/gemini-2.5-flash:generateContent'),
      `Unexpected Gemini URL: ${capturedUrl}`
    );
    assert.equal(capturedUrl.includes('?key='), false, 'API key must NOT be in query string');
    assert.equal(capturedHeaders['x-goog-api-key'], secretKey);
    assert.deepEqual(capturedBody.systemInstruction, {
      parts: [{ text: 'คุณคือโค้ชขาย B2B' }],
    });
    assert.deepEqual(capturedBody.contents, [
      { role: 'user', parts: [{ text: 'สวัสดีครับ' }] },
      { role: 'model', parts: [{ text: 'ยินดีต้อนรับครับ' }] },
      { role: 'user', parts: [{ text: 'ขอสรุปขั้นตอน' }] },
    ]);
    assert.deepEqual(capturedBody.generationConfig, {
      temperature: 0.6,
      maxOutputTokens: 320,
    });

    // 2. HTTP 429 Thai Free-Tier rate-limit message
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;

    const rateRes = await sendKieChat(
      {
        apiKey: secretKey,
        model: 'gemini-2.5-flash',
        baseUrl: 'https://api.kie.ai/v1',
        tier: 'byok',
        provider: 'gemini',
        rememberKey: false,
      },
      [{ role: 'user', content: 'test 429' }]
    );
    assert.equal(rateRes.ok, false);
    assert.ok(rateRes.error?.includes('429'), 'Expected 429 Thai message');
    assert.ok(rateRes.error?.includes('gemini-2.5-flash-lite'), 'Expected lite fallback hint');

    // 3. Secret redaction on 403 error echoing raw key
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ error: { message: `Invalid key ${secretKey}` } }),
        { status: 403, headers: { 'content-type': 'application/json' } }
      )) as typeof fetch;

    const errRes = await sendKieChat(
      {
        apiKey: secretKey,
        model: 'gemini-2.5-flash',
        baseUrl: 'https://api.kie.ai/v1',
        tier: 'byok',
        provider: 'gemini',
        rememberKey: false,
      },
      [{ role: 'user', content: 'test 403' }]
    );
    assert.equal(errRes.ok, false);
    assert.equal(errRes.error?.includes(secretKey), false, 'Raw Gemini API key leaked in error!');
    assert.ok(errRes.error?.includes('[REDACTED]'), 'Expected [REDACTED] marker in error');

    // 4. resolveTranscriptionMode in static export
    assert.equal(canTranscribeUploadedAudio('client-gemini'), true);
    const geminiMode = await resolveTranscriptionMode({
      hasClientApiKey: true,
      isGeminiKey: true,
    });
    assert.equal(geminiMode, 'client-gemini');

    const nonGeminiMode = await resolveTranscriptionMode({
      hasClientApiKey: true,
      isGeminiKey: false,
    });
    assert.notEqual(nonGeminiMode, 'client-gemini');

    // 5. transcribeAudioWithGeminiDirect rejects > 14MB cleanly
    const oversizedBlob = new Blob([new Uint8Array(14 * 1024 * 1024 + 1)], {
      type: 'audio/mpeg',
    });
    const bigAudioRes = await transcribeAudioWithGeminiDirect(
      secretKey,
      oversizedBlob,
      'big.mp3',
      'gemini-2.5-flash'
    );
    assert.equal(bigAudioRes.ok, false);
    if (!bigAudioRes.ok) {
      assert.ok(bigAudioRes.error.includes('14 MB'));
    }

    // 6. transcribeAudioWithGeminiDirect rejects EMPTY_AUDIO honestly
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'EMPTY_AUDIO' }] } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )) as typeof fetch;
    const emptyAudioRes = await transcribeAudioWithGeminiDirect(
      secretKey,
      new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' }),
      'silence.mp3',
      'gemini-2.5-flash'
    );
    assert.equal(emptyAudioRes.ok, false);

    return 'Direct Gemini chat (x-goog-api-key, systemInstruction, contents, 429, redact), client-gemini mode, >14MB & EMPTY_AUDIO guards PASS';
  } finally {
    globalThis.fetch = prevFetch;
    if (prevStatic === undefined) delete process.env.NEXT_PUBLIC_STATIC_EXPORT;
    else process.env.NEXT_PUBLIC_STATIC_EXPORT = prevStatic;
  }
});

testAsync('sheets-direct-client-sync', async () => {
  const prevStatic = process.env.NEXT_PUBLIC_STATIC_EXPORT;
  const prevFetch = globalThis.fetch;
  process.env.NEXT_PUBLIC_STATIC_EXPORT = '1';

  const validExecUrl = 'https://script.google.com/macros/s/AKfycbTestDeploy123/exec';
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody: Record<string, unknown> = {};

  try {
    // 1. APPS_SCRIPT_TEMPLATE contract check (no emojis, core handlers + 14 columns)
    assert.ok(APPS_SCRIPT_TEMPLATE.includes('function doGet()'), 'Template missing doGet()');
    assert.ok(APPS_SCRIPT_TEMPLATE.includes('function doPost(e)'), 'Template missing doPost(e)');
    assert.ok(APPS_SCRIPT_TEMPLATE.includes("action === 'pull'"), 'Template missing pull handler');
    assert.ok(APPS_SCRIPT_TEMPLATE.includes("action === 'push'"), 'Template missing push handler');
    assert.ok(APPS_SCRIPT_TEMPLATE.includes("action === 'ping'"), 'Template missing ping handler');
    assert.ok(APPS_SCRIPT_TEMPLATE.includes("'deal_id'"), 'Template missing deal_id column');
    assert.ok(APPS_SCRIPT_TEMPLATE.includes("'updated_at'"), 'Template missing updated_at column');
    assert.ok(
      !/[\u{1F300}-\u{1FAFF}]/u.test(APPS_SCRIPT_TEMPLATE),
      'APPS_SCRIPT_TEMPLATE must not contain emojis'
    );

    // 2. Invalid URL rejection (never calls fetch)
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      throw new Error('should not be called');
    }) as typeof fetch;

    const badUrlRes = await syncGoogleSheets({
      action: 'push',
      webhookUrl: 'https://evil.example.com/macros/s/fake/exec',
      deals: [],
    });
    assert.equal(badUrlRes.ok, false);
    assert.equal(fetchCalled, false, 'Invalid URL must be rejected before fetch');
    assert.ok(badUrlRes.summary.includes('https://script.google.com/macros/s/'));

    // 3. Direct push with text/plain;charset=utf-8 and formula neutralization
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedMethod = String(init?.method ?? '');
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          status: 'ok',
          action: 'push',
          inserted: 1,
          updated: 2,
          updated_at: '2026-12-20T12:00:00.000Z',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const pushRes = await syncGoogleSheets({
      action: 'push',
      webhookUrl: validExecUrl,
      deals: [
        {
          id: 'deal-1',
          company: '=CMD()',
          contactName: '+66812345678',
          value: 150000,
        },
      ],
      meetings: [{ id: 'm-1', summary: '@inject' }],
    });
    assert.equal(pushRes.ok, true);
    assert.equal(pushRes.via, 'direct');
    assert.equal(pushRes.inserted, 1);
    assert.equal(pushRes.updated, 2);
    assert.equal(capturedUrl, validExecUrl);
    assert.equal(capturedMethod, 'POST');
    assert.equal(capturedHeaders['Content-Type'], 'text/plain;charset=utf-8');
    const pushedDeals = capturedBody.deals as Array<Record<string, unknown>>;
    const pushedMeetings = capturedBody.meetings as Array<Record<string, unknown>>;
    assert.equal(pushedDeals[0].company, "'=CMD()", 'Formula must be neutralized on push');
    assert.equal(pushedDeals[0].contactName, "'+66812345678", 'Leading + must be neutralized');
    assert.equal(pushedMeetings[0].summary, "'@inject", 'Leading @ must be neutralized');

    // 4. Direct pull returning deals
    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      capturedMethod = String(init?.method ?? '');
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          status: 'ok',
          action: 'pull',
          deals: [
            {
              deal_id: 'deal-9',
              company: 'บริษัท สยามเทค จำกัด',
              value_thb: 240000,
              notes: '=SUM(A1:A2)',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const pullRes = await syncGoogleSheets({
      action: 'pull',
      webhookUrl: validExecUrl,
    });
    assert.equal(pullRes.ok, true);
    assert.equal(pullRes.via, 'direct');
    assert.equal(capturedMethod, 'POST');
    assert.equal(capturedBody.action, 'pull');
    assert.equal(pullRes.remote?.deals?.length, 1);
    assert.equal(pullRes.remote?.deals?.[0].company, 'บริษัท สยามเทค จำกัด');
    assert.equal(pullRes.remote?.deals?.[0].notes, "'=SUM(A1:A2)", 'Remote formula must be neutralized');

    // 5. Direct ping uses GET
    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      capturedMethod = String(init?.method ?? '');
      return new Response(
        JSON.stringify({
          status: 'ok',
          service: 'Sale AITeamMate Google Sheets CRM',
          sheet: 'Pipeline',
          rows: 4,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const pingRes = await syncGoogleSheets({
      action: 'ping',
      webhookUrl: validExecUrl,
    });
    assert.equal(pingRes.ok, true);
    assert.equal(pingRes.via, 'direct');
    assert.equal(capturedMethod, 'GET');

    // 6. HTML login-redirect detection (Who has access: Anyone hint)
    globalThis.fetch = (async () =>
      new Response(
        '<!DOCTYPE html><html><body><a href="https://accounts.google.com/ServiceLogin">Sign in</a></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } }
      )) as typeof fetch;

    const htmlRes = await syncGoogleSheets({
      action: 'pull',
      webhookUrl: validExecUrl,
    });
    assert.equal(htmlRes.ok, false);
    assert.equal(htmlRes.via, 'direct');
    assert.ok(htmlRes.summary.includes('Anyone'), 'Expected Anyone permission hint');

    // 7. Server-first mode fallback on 404 -> direct
    delete process.env.NEXT_PUBLIC_STATIC_EXPORT;
    const calls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const u = String(input);
      calls.push(u);
      if (u === '/api/a5/sheets-sync') {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify({ status: 'ok', action: 'pull', deals: [{ deal_id: 'd-fb', company: 'Fallback Co' }] }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const fbRes = await syncGoogleSheets({ action: 'pull', webhookUrl: validExecUrl });
    assert.equal(fbRes.ok, true);
    assert.equal(fbRes.via, 'direct');
    assert.equal(calls.length, 2);
    assert.equal(calls[0], '/api/a5/sheets-sync');
    assert.equal(calls[1], validExecUrl);

    return 'Template contract, invalid URL guard, direct push (text/plain + formula neutralized), pull, GET ping, HTML Anyone hint, 404 server->direct fallback PASS';
  } finally {
    globalThis.fetch = prevFetch;
    if (prevStatic === undefined) delete process.env.NEXT_PUBLIC_STATIC_EXPORT;
    else process.env.NEXT_PUBLIC_STATIC_EXPORT = prevStatic;
  }
});

test('research-800-sales-intelligence', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const todayIso = '2026-12-20';
  const daysAgoIso = (days: number) =>
    new Date(now.getTime() - days * 86_400_000).toISOString();
  const baseDeal = (overrides: Partial<Deal>): Deal => ({
    ...INITIAL_DEALS[0],
    id: 'intel-base',
    company: 'บริษัท ทดสอบ อินเทลลิเจนซ์ จำกัด',
    contactName: 'คุณสมชาย',
    stage: 'proposal',
    value: 100000,
    isOverdue: false,
    lastContactDate: todayIso,
    nextFollowUpDate: '2026-12-25',
    createdAt: daysAgoIso(14),
    updatedAt: daysAgoIso(1),
    activities: [{ id: 'a1', at: daysAgoIso(1), kind: 'note', text: 'ส่งสรุปข้อเสนอ' }],
    meddic: {
      metrics: true,
      economicBuyer: true,
      decisionCriteria: true,
      decisionProcess: true,
      identifyPain: true,
      champion: true,
      paperProcess: true,
    },
    stakeholders: [
      { id: 's1', name: 'คุณเอ', role: 'owner', stance: 'champion' },
      { id: 's2', name: 'คุณบี', role: 'purchasing', stance: 'neutral' },
    ],
    ...overrides,
  });

  // Labels & tradeoffs
  assert.equal(STAKEHOLDER_ROLE_LABELS.owner, 'เจ้าของงบประมาณ');
  assert.equal(STAKEHOLDER_ROLE_LABELS.specifier, 'ผู้กำหนดสเปก/วิศวกร');
  assert.equal(STAKEHOLDER_ROLE_LABELS.purchasing, 'ฝ่ายจัดซื้อ');
  assert.equal(STAKEHOLDER_ROLE_LABELS.approver, 'ผู้บริหารอนุมัติ');
  assert.equal(STAKEHOLDER_ROLE_LABELS.dealer, 'ดีลเลอร์/พาร์ทเนอร์');
  assert.equal(Object.keys(MEDDIC_LABELS).length, 7);
  assert.equal(NO_DISCOUNT_TRADEOFFS.length, 4);

  // Health score risk kinds
  const healthy = computeDealHealthScore(baseDeal({}), now);
  assert.equal(healthy.riskKind, 'healthy');
  assert.ok(healthy.score >= 85, `Expected healthy score >= 85, got ${healthy.score}`);

  const singleThreaded = computeDealHealthScore(
    baseDeal({
      id: 'd-st',
      stakeholders: [{ id: 's1', name: 'คุณเอ', role: 'owner', stance: 'neutral' }],
    }),
    now
  );
  assert.equal(singleThreaded.riskKind, 'single_threaded');
  assert.ok(singleThreaded.score < healthy.score);

  const loggingGap = computeDealHealthScore(
    baseDeal({
      id: 'd-lg',
      stage: 'discovery',
      activities: [],
    }),
    now
  );
  assert.equal(loggingGap.riskKind, 'logging_gap');

  const neglected = computeDealHealthScore(
    baseDeal({
      id: 'd-ng',
      isOverdue: false,
      lastContactDate: '2026-12-05',
      updatedAt: daysAgoIso(15),
    }),
    now
  );
  assert.equal(neglected.riskKind, 'neglected_deal');

  const velocitySlip = computeDealHealthScore(
    baseDeal({
      id: 'd-vs',
      createdAt: daysAgoIso(65),
    }),
    now
  );
  assert.equal(velocitySlip.riskKind, 'velocity_slip');

  // selectWeeklyInspectionDeals sorts by lowest health score then highest value, excludes won/lost
  const inspectPool: Deal[] = [
    baseDeal({ id: 'won-1', stage: 'won', value: 999999 }),
    baseDeal({ id: 'lost-1', stage: 'lost', value: 999999 }),
    baseDeal({ id: 'good-1', value: 50000 }),
    baseDeal({ id: 'risk-low-val', isOverdue: true, value: 120000 }),
    baseDeal({ id: 'risk-high-val', isOverdue: true, value: 480000 }),
  ];
  const inspected = selectWeeklyInspectionDeals(inspectPool, 6, now);
  assert.equal(inspected.length, 3);
  assert.equal(inspected[0].deal.id, 'risk-high-val');
  assert.equal(inspected[1].deal.id, 'risk-low-val');
  assert.equal(inspected[2].deal.id, 'good-1');

  // computeForecastGrid
  const grid = computeForecastGrid(
    [
      baseDeal({ id: 'f-won', stage: 'won', value: 100000 }),
      baseDeal({ id: 'f-commit', stage: 'negotiation', forecastCategory: 'commit', value: 200000 }),
      baseDeal({ id: 'f-best', stage: 'proposal', forecastCategory: 'best_case', value: 150000 }),
      baseDeal({ id: 'f-pipe', stage: 'discovery', forecastCategory: 'pipeline', value: 80000, isOverdue: true }),
      baseDeal({ id: 'f-lost', stage: 'lost', value: 500000 }),
    ],
    now
  );
  assert.equal(grid.closedWon, 100000);
  assert.equal(grid.commit, 200000);
  assert.equal(grid.bestCase, 150000);
  assert.equal(grid.pipeline, 80000);
  assert.ok(grid.aiPredicted > grid.closedWon);
  assert.ok(grid.atRiskValue >= 80000);

  // analyzeCallScorecard (good consultative call vs interrogation/spec-dump)
  const goodTranscript = [
    'เซลส์: สวัสดีครับ เป้าหมายลดต้นทุนของทีมในไตรมาสนี้เป็นอย่างไรบ้าง?',
    'ลูกค้า: ตอนนี้ทีมเสียเวลาคีย์ข้อมูลในสเปรดชีตวันละประมาณ 3 ชั่วโมง และผู้บริหารอยากเห็นตัวเลขรายงานแบบเรียลไทม์ก่อนตัดสินใจลงทุนครับ',
    'เซลส์: เข้าใจเลยครับว่าภาระงานซ้ำซ้อนกระทบทั้งเวลาทีมและการตัดสินใจ แล้วหากลดเวลางานนี้ได้ผลลัพธ์ ROI ที่ทีมคาดหวังคือประมาณไหนครับ?',
    'ลูกค้า: ถ้าคืนทุนได้ภายใน 6 เดือนและประหยัดเวลาได้เกินครึ่ง ทางผู้บริหารพร้อมอนุมัติงบประมาณและให้ฝ่ายจัดซื้อช่วยดูรายละเอียดได้เลยครับ',
  ].join('\n');
  const goodScore = analyzeCallScorecard(goodTranscript);
  assert.ok(goodScore.talkRatioRepPct <= 45, `Expected rep talk ratio <=45, got ${goodScore.talkRatioRepPct}`);
  assert.ok(goodScore.talkRatioCustomerPct >= 55);
  assert.ok(goodScore.questionCount >= 2);
  assert.ok(goodScore.antiInterrogationScore >= 90);
  assert.ok(goodScore.outcomeVsSpecScore >= 75);
  assert.ok(goodScore.overallScore >= 75);
  assert.ok(goodScore.verdict.length > 0);

  const badTranscript = [
    'เซลส์: ระบบเรามีสเปก API ฟีเจอร์ โมดูล เวอร์ชัน 4.2 สไลด์หน้า 3 มีตาราง RAM CPU bandwidth ครบครับ งบเท่าไหร่? ใช้กี่คน? เริ่มเมื่อไหร่? ซื้อไหม?',
    'ลูกค้า: ขอไปดูก่อนครับ',
  ].join('\n');
  const badScore = analyzeCallScorecard(badTranscript);
  assert.ok(badScore.talkRatioRepPct > 65);
  assert.ok(badScore.antiInterrogationScore < 100);
  assert.ok(badScore.outcomeVsSpecScore < goodScore.outcomeVsSpecScore);
  assert.ok(badScore.overallScore < goodScore.overallScore);

  // generateThaiFollowUpScripts (including wa.me URL)
  const sampleDeal = baseDeal({ quoteNo: 'QT-2026-0099', painPoints: ['งานติดตามดีลช้า'] });
  for (const mode of ['stalled_quote', 'gentle_nudge', 'keep_warm'] as const) {
    const script = generateThaiFollowUpScripts(sampleDeal, mode);
    assert.ok(script.title.length > 0);
    assert.ok(script.message.includes('คุณสมชาย'));
    assert.equal(script.rulesApplied.length, 5);
    assert.ok(script.whatsappUrl.startsWith('https://wa.me/?text='));
    const decoded = decodeURIComponent(script.whatsappUrl.replace('https://wa.me/?text=', ''));
    assert.equal(decoded, script.message);
  }

  // buildMutualActionPlan
  const map = buildMutualActionPlan(sampleDeal, new Date(2026, 11, 20));
  assert.equal(map.length, 5);
  assert.equal(map[0].step, 1);
  assert.equal(map[4].step, 5);
  assert.ok(map.every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.targetDate)));
  assert.ok(map[0].title.includes('ตรวจสเปก'));
  assert.ok(map[4].title.includes('Go-Live'));

  // buildFlowAccountHandoffPacket (VAT 7% / WHT 3% math)
  const packetWithWht = buildFlowAccountHandoffPacket(
    baseDeal({
      company: 'บริษัท บัญชีไทย จำกัด',
      taxId: '0105566001234',
      pp20Registered: true,
      creditDays: 45,
      whtApplicable: true,
      value: 100000,
    })
  );
  assert.equal(packetWithWht.company, 'บริษัท บัญชีไทย จำกัด');
  assert.equal(packetWithWht.taxId, '0105566001234');
  assert.equal(packetWithWht.pp20Registered, true);
  assert.equal(packetWithWht.creditDays, 45);
  assert.equal(packetWithWht.whtApplicable, true);
  assert.equal(packetWithWht.vatRate, 7);
  assert.equal(packetWithWht.subtotal, 100000);
  assert.equal(packetWithWht.vatAmount, 7000);
  assert.equal(packetWithWht.whtAmount, 3000);
  assert.equal(packetWithWht.netPayable, 104000);
  assert.equal(packetWithWht.eTaxReady, true);
  assert.equal(typeof packetWithWht.exportedAt, 'string');

  const packetNoWht = buildFlowAccountHandoffPacket(
    baseDeal({ whtApplicable: false, value: 100000 })
  );
  assert.equal(packetNoWht.whtAmount, 0);
  assert.equal(packetNoWht.netPayable, 107000);

  // APPS_SCRIPT_TEMPLATE v2 JS syntax & features
  new Function(APPS_SCRIPT_TEMPLATE);
  assert.ok(APPS_SCRIPT_TEMPLATE.includes('function onEdit(e)'));
  assert.ok(APPS_SCRIPT_TEMPLATE.includes('Archive_WonLost'));
  assert.ok(APPS_SCRIPT_TEMPLATE.includes('days_overdue'));
  assert.ok(APPS_SCRIPT_TEMPLATE.includes('DATEVALUE('));
  assert.ok(APPS_SCRIPT_TEMPLATE.includes('LockService'));
  assert.ok(APPS_SCRIPT_TEMPLATE.includes('safeCell_'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(APPS_SCRIPT_TEMPLATE));

  return 'Health (5 kinds), inspection sort, forecast grid, scorecard, Thai follow-up + wa.me, MAP(5), FlowAccount VAT7/WHT3, Apps Script v2 syntax PASS';
});

testAsync('sheets-live-url-gviz-automap', async () => {
  const prevFetch = globalThis.fetch;
  const targetUrl =
    'https://docs.google.com/spreadsheets/d/1EiLcnrDIPCNDR60N-ER1QWuD9E9XB0NkB2M9ZEqjdYQ/edit?gid=35073010#gid=35073010';

  try {
    // 1. URL detection & parsing (query/hash gid + default 0 + invalid rejection)
    assert.equal(isGoogleSheetUrl(targetUrl), true);
    assert.equal(
      isGoogleSheetUrl('https://script.google.com/macros/s/abc/exec'),
      false
    );
    const parsedTarget = parseGoogleSheetUrl(targetUrl);
    assert.equal(parsedTarget.ok, true);
    if (parsedTarget.ok) {
      assert.equal(
        parsedTarget.sheetId,
        '1EiLcnrDIPCNDR60N-ER1QWuD9E9XB0NkB2M9ZEqjdYQ'
      );
      assert.equal(parsedTarget.gid, '35073010');
    }
    const parsedHashOnly = parseGoogleSheetUrl(
      'https://docs.google.com/spreadsheets/d/abc_123-XYZ/edit#gid=99'
    );
    assert.equal(parsedHashOnly.ok, true);
    if (parsedHashOnly.ok) {
      assert.equal(parsedHashOnly.sheetId, 'abc_123-XYZ');
      assert.equal(parsedHashOnly.gid, '99');
    }
    const parsedDefaultGid = parseGoogleSheetUrl(
      'https://docs.google.com/spreadsheets/d/abc123456/edit'
    );
    assert.equal(parsedDefaultGid.ok && parsedDefaultGid.gid, '0');
    assert.equal(
      parseGoogleSheetUrl('https://evil.example.com/spreadsheets/d/abc/edit').ok,
      false
    );

    // 2. GViz JSON parsing with empty col labels -> promotes row 0 Thai headers + formula guard
    const gvizSample = `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify({
      version: '0.6',
      reqId: '0',
      status: 'ok',
      table: {
        cols: [
          { id: 'A', label: '', type: 'string' },
          { id: 'B', label: '', type: 'string' },
          { id: 'C', label: '', type: 'string' },
          { id: 'D', label: '', type: 'string' },
          { id: 'E', label: '', type: 'string' },
          { id: 'F', label: '', type: 'string' },
        ],
        rows: [
          {
            c: [
              { v: 'ชื่อบริษัท' },
              { v: 'ผู้ติดต่อ' },
              { v: 'มูลค่า (บาท)' },
              { v: 'สถานะ' },
              { v: 'เซลส์' },
              { v: 'หมายเหตุ' },
            ],
          },
          {
            c: [
              { v: 'บริษัท สยามออโต้ จำกัด' },
              { v: 'คุณสมชาย' },
              { v: 120000, f: '฿120,000 บาท' },
              { v: 'เสนอราคา' },
              { v: 'นัท' },
              { v: '=HYPERLINK("https://evil.test","x")' },
            ],
          },
          {
            c: [
              { v: 'บริษัท อันดามันเทค จำกัด' },
              { v: 'คุณวิภา' },
              { v: 450000, f: '450,000' },
              { v: 'ปิดการขาย' },
              { v: 'บอย' },
              { v: 'ชำระครบแล้ว' },
            ],
          },
        ],
      },
    })});`;

    const parsedGviz = parseGvizJsonResponse(gvizSample);
    assert.deepEqual(parsedGviz.headers, [
      'ชื่อบริษัท',
      'ผู้ติดต่อ',
      'มูลค่า (บาท)',
      'สถานะ',
      'เซลส์',
      'หมายเหตุ',
    ]);
    assert.equal(parsedGviz.rows.length, 2);
    assert.equal(
      parsedGviz.rows[0]['หมายเหตุ'],
      `'=HYPERLINK("https://evil.test","x")`,
      'GViz cell formulas must be neutralized'
    );

    const mapped = mapSheetRowsToDeals(parsedGviz.headers, parsedGviz.rows, {
      idPrefix: '1EiLcnrD-35073010',
    });
    assert.equal(mapped.deals.length, 2);
    assert.equal(mapped.matchedColumns.company, 'ชื่อบริษัท');
    assert.equal(mapped.matchedColumns.contactName, 'ผู้ติดต่อ');
    assert.equal(mapped.matchedColumns.value, 'มูลค่า (บาท)');
    assert.equal(mapped.matchedColumns.stage, 'สถานะ');
    assert.equal(mapped.matchedColumns.owner, 'เซลส์');
    assert.equal(mapped.matchedColumns.notes, 'หมายเหตุ');
    assert.equal(mapped.deals[0].id, 'gsheet-1EiLcnrD-35073010-1');
    assert.equal(mapped.deals[0].value, 120000);
    assert.equal(mapped.deals[0].stage, 'proposal');
    assert.equal(mapped.deals[1].id, 'gsheet-1EiLcnrD-35073010-2');
    assert.equal(mapped.deals[1].value, 450000);
    assert.equal(mapped.deals[1].stage, 'won');

    // 3. pullFromGoogleSheetUrl returns deterministic IDs across repeated polls (zero duplicates)
    let requestedUrl = '';
    globalThis.fetch = (async (input: string | URL | Request) => {
      requestedUrl = String(input);
      return new Response(gvizSample, {
        status: 200,
        headers: { 'content-type': 'text/javascript' },
      });
    }) as typeof fetch;

    const pull1 = await pullFromGoogleSheetUrl(targetUrl);
    const pull2 = await pullFromGoogleSheetUrl(targetUrl);
    assert.equal(pull1.ok, true);
    assert.equal(pull2.ok, true);
    assert.ok(
      requestedUrl.startsWith(
        'https://docs.google.com/spreadsheets/d/1EiLcnrDIPCNDR60N-ER1QWuD9E9XB0NkB2M9ZEqjdYQ/gviz/tq?tqx=out:json&gid=35073010'
      ),
      `Unexpected GViz URL: ${requestedUrl}`
    );
    assert.deepEqual(
      pull1.deals.map((d) => d.id),
      pull2.deals.map((d) => d.id),
      'Repeated live polls must yield identical deterministic deal IDs'
    );
    assert.equal(pull1.rowCount, 2);

    // 4. Private sheet HTML / login redirect returns helpful Thai Viewer share hint
    globalThis.fetch = (async () =>
      new Response(
        '<!DOCTYPE html><html><body><a href="https://accounts.google.com/ServiceLogin">Sign in</a></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } }
      )) as typeof fetch;

    const privateRes = await pullFromGoogleSheetUrl(targetUrl);
    assert.equal(privateRes.ok, false);
    assert.equal(privateRes.deals.length, 0);
    assert.ok(
      privateRes.summary.includes('ทุกคนที่มีลิงก์ (Viewer)'),
      `Expected Thai Viewer share hint, got: ${privateRes.summary}`
    );

    // 5. HTTP 403 returns private sheet hint
    globalThis.fetch = (async () =>
      new Response('Forbidden', { status: 403 })) as typeof fetch;
    const forbiddenRes = await pullFromGoogleSheetUrl(targetUrl);
    assert.equal(forbiddenRes.ok, false);
    assert.ok(forbiddenRes.summary.includes('ทุกคนที่มีลิงก์ (Viewer)'));

    return 'URL parser (gid=35073010), GViz Thai header promotion + formula guard, auto-mapper, deterministic IDs, private HTML/403 hint PASS';
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('v6-manager-pipeline-audit-and-a6-noti', () => {
  const now = new Date(2026, 11, 24, 12, 0, 0);
  const at = (day: number) => new Date(2026, 11, day, 10, 0, 0).toISOString();
  const deal = (id: string, patch: Partial<Deal>): Deal => ({
    ...INITIAL_DEALS[0],
    id,
    company: `Company ${id}`,
    owner: 'A',
    stage: 'proposal',
    value: 100000,
    lastContactDate: '2026-12-19',
    updatedAt: at(19),
    activities: [],
    nextFollowUpDate: '2026-12-28',
    isOverdue: false,
    notes: '',
    objection: '',
    painPoints: [],
    ...patch,
  });
  const meeting = (dealId: string, day: number): MeetingRecord => ({
    id: `m-${dealId}`,
    dealId,
    repId: 'rep-a',
    stage: 'proposal',
    recordedAt: at(day),
    mom: { summary: '', painPoints: [], decisionMakers: [], nextSteps: [] },
    objections: [{ text: 'ราคาแพงไป', category: 'price' }],
    stuckQuestions: [{ question: 'เชื่อมระบบบัญชีได้ไหม', answered: false }],
    skills: { discovery: 80, objection: 50, closing: 70, rapport: 90 },
  });

  const deals = [
    deal('d5', {}), // met exactly 5 days ago, nothing since
    deal('d4', { lastContactDate: '2026-12-20', updatedAt: at(20) }), // met 4 days ago
    deal('upd', { activities: [{ id: 'x', at: at(21), kind: 'note', text: 'called' }] }),
    deal('late', { owner: 'B', nextFollowUpDate: '2026-12-20', notes: 'ขอส่วนลด' }),
    deal('won', { owner: 'B', stage: 'won', value: 900000 }),
  ];
  const records = [meeting('d5', 19), meeting('d4', 20), meeting('upd', 19)];
  const repTargets = { A: 500000, B: 1000000, C: 200000 };

  const audit = buildManagerPipelineAudit(deals, records, {
    repTargets,
    teamMap: { A: 'North', B: 'South', C: 'North' },
    now,
  });
  assert.deepEqual(audit.repRows.map((r) => [r.rep, r.gap]), [
    ['A', -500000],
    ['C', -200000],
    ['B', -100000],
  ]);
  assert.deepEqual(audit.teamRows.map((r) => r.team), ['North', 'South']);
  assert.equal(audit.totals.totalOverdue, 1);
  assert.deepEqual(audit.totals.zeroSalesReps, ['A', 'C']);
  assert.equal(audit.repFollowUpDrafts.length, 3);
  const draftA = audit.repFollowUpDrafts.find((d) => d.rep === 'A')!;
  assert.ok(draftA.message.includes('500,000') && draftA.message.includes('2) Company'));
  assert.deepEqual(
    audit.discountReplyStyles.map((s) => s.id),
    ['value_add', 'payment_terms', 'scope_fit']
  );
  assert.ok(audit.discountRequests.some((r) => r.id === 'late'));
  assert.ok(audit.executiveSummary.length >= 3 && audit.executiveSummary.length <= 4);

  const noti = computeA6FollowUpNotifications(deals, records, 5, now);
  const reasonOf = (id: string) => noti.find((n) => n.dealId === id)?.reason;
  assert.equal(reasonOf('d5'), 'post_meeting_no_update');
  assert.equal(reasonOf('d4'), undefined);
  assert.equal(reasonOf('upd'), undefined);
  assert.equal(reasonOf('late'), 'overdue_followup');
  assert.equal(reasonOf('won'), undefined);

  const briefs = buildManagerOneOnOneBriefs(deals, records, repTargets, { now });
  const a = briefs.find((b) => b.rep === 'A')!;
  assert.equal(a.meetingCount, 3);
  assert.equal(a.avgCallScore, 73);
  assert.equal(a.topMissedObjection, 'เชื่อมระบบบัญชีได้ไหม');
  assert.ok(a.strengths.length && a.improvements.length && a.coachingQuestions.length === 3);
  assert.equal(briefs.find((b) => b.rep === 'C')!.avgCallScore, null);

  assert.ok(!FB_PAGE_BOOKMARKLET_JS.includes('%'));
  new Function(FB_PAGE_BOOKMARKLET_JS.slice('javascript:'.length)); // syntax check only

  const preset = INDUSTRY_PRESETS[0];
  const brief = buildPreMeetingResearch({
    company: 'Acme',
    persona: preset.persona,
    preset,
    knowledge: EMPTY_KNOWLEDGE_BASE,
  });
  for (const section of [brief.snapshot, brief.likelyPains, brief.talkingPoints, brief.questionsToAsk]) {
    assert.ok(section.length >= 5, `thin A2 section: ${section.length}`);
    assert.ok(section.every((i) => i.source !== 'hypothesis' || i.needsVerification));
  }
  // (a) PII: bracketed phone and 13-digit Thai ID, grouped or not
  for (const pii of ['(081) 234-5678', '1-2345-67890-12-3', '1234567890123']) {
    const out = scrubPii(`ลูกค้าแจ้ง ${pii} ครับ`);
    assert.equal(/\d{3,}/.test(out), false, `PII survived scrubPii: ${pii} -> ${out}`);
  }

  // (b) A meeting without coaching consent stays out of the 1:1 brief
  const optedOut: MeetingRecord = {
    ...meeting('d5', 19),
    id: 'm-no-coaching',
    skills: { discovery: 0, objection: 0, closing: 0, rapport: 0 },
    stuckQuestions: [{ question: 'คำถามที่ไม่ยินยอมให้ใช้โค้ช', answered: false }],
    pdpaConsent: {
      recordingConsent: true,
      aiProcessingConsent: true,
      coachingConsent: false,
      noExternalShareConsent: true,
      consentedAt: at(19),
    },
  };
  const consented = buildManagerOneOnOneBriefs(deals, [...records, optedOut], repTargets, { now })
    .find((b) => b.rep === 'A')!;
  assert.equal(consented.meetingCount, 3, 'coachingConsent=false meeting was counted');
  assert.equal(consented.avgCallScore, 73);
  assert.notEqual(consented.topMissedObjection, 'คำถามที่ไม่ยินยอมให้ใช้โค้ช');

  // (c) Thai CSV headers
  const parsed = parsePipelineCsvToAuditInput(
    [
      'ทีม,เซล,เป้า,ยอดจริง,สถานะ,บริษัท,หมายเหตุ',
      'เหนือ,สมชาย,500000,120000,ปิดการขาย,บริษัท เอ จำกัด,ชำระแล้ว',
      'ใต้,วิภา,300000,0,เสนอราคา,บริษัท บี จำกัด,ขอส่วนลด',
    ].join('\n')
  );
  assert.deepEqual(parsed.deals.map((d) => d.company), ['บริษัท เอ จำกัด', 'บริษัท บี จำกัด']);
  assert.deepEqual(parsed.deals.map((d) => d.owner), ['สมชาย', 'วิภา']);
  assert.deepEqual(parsed.deals.map((d) => d.stage), ['won', 'proposal']);
  assert.deepEqual(parsed.repTargets, { สมชาย: 500000, วิภา: 300000 });
  assert.deepEqual(parsed.teamMap, { สมชาย: 'เหนือ', วิภา: 'ใต้' });
  const csvAudit = buildManagerPipelineAudit(parsed.deals, [], {
    repTargets: parsed.repTargets,
    teamMap: parsed.teamMap,
    now,
  });
  assert.equal(csvAudit.repRows.find((r) => r.rep === 'สมชาย')?.actual, 120000);

  return 'gap sort, drafts, 3 reply styles, +5-day rule, 1:1 briefs, bookmarklet syntax, A2 depth, PII, coaching consent, Thai CSV PASS';
});

for (const runAsync of asyncTests) {
  await runAsync();
}

let failed = 0;
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'} | ${r.id} | ${r.detail}`);
  if (!r.ok) failed++;
}
process.exit(failed > 0 ? 1 : 0);
