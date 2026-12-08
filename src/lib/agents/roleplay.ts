import { selectObjections, selectStuckQuestions } from '../selectors';
import {
  OBJECTION_CATEGORY_LABELS,
  type BuyerSeniorityId,
  type CoachingPlan,
  type Deal,
  type IndustryPreset,
  type MeetingRecord,
  type MeetingSkillKey,
  type MeetingStage,
  type ObjectionCategory,
  type RolePlayRematch,
} from '../types';
import { SKILL_SHORT_LABELS } from './coaching';
import { formatBangkokDate } from './winloss';

export type ScenarioDrillMode = 'discovery' | 'cold15' | 'leader_benchmark';

export interface RoleplayHubScenario {
  id: string;
  caseNumber: number;
  /** Strictly PDPA-anonymized label — NEVER contains raw company or personal contact names */
  anonymizedLabel: string;
  segmentTag: string;
  pdpaBadge: string;
  recordId: string;
  recordedAt: string;
  recordedAtBangkok: string;
  stage: MeetingStage;
  stageLabel: string;
  buyerLevel: BuyerSeniorityId;
  recommendedMode: ScenarioDrillMode;
  objectionCategory: ObjectionCategory;
  objectionCategoryLabel: string;
  objectionToPractice: string;
  scenarioContext: string;
  targetSkill: MeetingSkillKey;
  targetSkillScore: number;
  targetSkillLabel: string;
  rebuttalCoachHint: string;
}

const GENERIC_COMPANY_STOPWORDS = new Set([
  'บริษัท',
  'จำกัด',
  'มหาชน',
  'ห้างหุ้นส่วนจำกัด',
  'หจก',
  'บจก',
  'บมจ',
  'กรุ๊ป',
  'คลินิก',
  'เซ็นเตอร์',
  'สาขา',
  'พาร์ทเนอร์',
  'เอ็นจิเนียริ่ง',
  'เทรดดิ้ง',
  'แอนด์',
  'ซัพพลาย',
  'แพ็คเกจจิ้ง',
  'ออโต้พาร์ท',
  'โซลาร์',
  'โลจิสติกส์',
  'เอสเธติก',
  'เวลเนส',
  'บิวตี้',
  'เชียงใหม่',
  'ทองหล่อ',
]);

const GENERIC_ROLE_STOPWORDS = new Set([
  'หัวหน้าฝ่าย',
  'ผู้จัดการ',
  'ผู้จัดการฝ่ายจัดซื้อ',
  'ฝ่ายจัดซื้อ',
  'เจ้าของคลินิก',
  'ฝ่ายปฏิบัติการ',
  'หัวหน้าทีม',
  'ผู้บริหาร',
  'director',
  'manager',
  'operations',
  'medical',
  'owner',
  'head',
  'sales',
  'clinic',
  'purchasing',
  'commercial',
  'coordinator',
]);

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectKnownPiiTokens(
  deals: Deal[],
  meetingRecords: MeetingRecord[]
): Array<{ token: string; replacement: string }> {
  const entries = new Map<string, string>();

  const registerToken = (raw: string, replacement: string, minLen = 3) => {
    const clean = raw.trim();
    if (clean.length < minLen) return;
    const lower = clean.toLowerCase();
    if (
      GENERIC_COMPANY_STOPWORDS.has(lower) ||
      GENERIC_ROLE_STOPWORDS.has(lower)
    ) {
      return;
    }
    if (!entries.has(clean)) {
      entries.set(clean, replacement);
    }
  };

  for (const deal of deals) {
    if (deal.company) {
      registerToken(deal.company, 'องค์กรลูกค้า [ปกปิดตาม PDPA]', 4);
      // Strip parenthetical branch notes e.g. "(สาขาทองหล่อ)"
      const withoutParen = deal.company.replace(/\([^)]*\)/g, '').trim();
      registerToken(withoutParen, 'องค์กรลูกค้า [ปกปิดตาม PDPA]', 4);

      const strippedCore = withoutParen
        .replace(/^(?:บริษัท|บจก\.|บมจ\.|หจก\.|ห้างหุ้นส่วนจำกัด)\s*/g, '')
        .replace(/\s*(?:จำกัด(?:\s*\(มหาชน\))?|กรุ๊ป)$/g, '')
        .trim();
      registerToken(strippedCore, 'องค์กรลูกค้า', 4);

      // Register distinctive multi-word and single-word proper brand tokens
      const words = strippedCore
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 3);

      for (let i = 0; i < words.length - 1; i += 1) {
        registerToken(`${words[i]} ${words[i + 1]}`, 'องค์กรลูกค้า', 5);
      }
      for (const word of words) {
        if (word.length >= 3 && !GENERIC_COMPANY_STOPWORDS.has(word.toLowerCase())) {
          registerToken(word, 'องค์กรลูกค้า', 3);
        }
      }
    }

    if (deal.contactName) {
      registerToken(deal.contactName, 'ผู้ตัดสินใจฝั่งลูกค้า', 3);
      const noTitle = deal.contactName
        .replace(
          /^(?:คุณหมอ|คุณ|พญ\.|นพ\.|ทพญ\.|ทพ\.|ภก\.|ภญ\.|ดร\.|ผศ\.|รศ\.|ศ\.|นาย|นางสาว|นาง)\s*/g,
          ''
        )
        .trim();
      registerToken(noTitle, 'ผู้ตัดสินใจฝั่งลูกค้า', 3);
      for (const part of noTitle.split(/\s+/)) {
        if (part.length >= 3) {
          registerToken(part, 'ผู้ตัดสินใจฝั่งลูกค้า', 3);
        }
      }
    }

    if (deal.email) {
      registerToken(deal.email, '[ปกปิดอีเมล]', 4);
    }
    if (deal.phone) {
      registerToken(deal.phone, '[ปกปิดเบอร์โทร]', 6);
    }
  }

  for (const rec of meetingRecords) {
    for (const dm of rec.mom.decisionMakers) {
      const beforeParen = dm.split('(')[0]?.trim() ?? '';
      if (
        /^(?:คุณหมอ|คุณ|พญ\.|นพ\.|ทพญ\.|ทพ\.|ภก\.|ภญ\.|ดร\.|นาย|นางสาว|นาง)/.test(
          beforeParen
        )
      ) {
        registerToken(beforeParen, 'ผู้ตัดสินใจฝั่งลูกค้า', 3);
        const bare = beforeParen
          .replace(
            /^(?:คุณหมอ|คุณ|พญ\.|นพ\.|ทพญ\.|ทพ\.|ภก\.|ภญ\.|ดร\.|นาย|นางสาว|นาง)\s*/g,
            ''
          )
          .trim();
        registerToken(bare, 'ผู้ตัดสินใจฝั่งลูกค้า', 3);
        for (const part of bare.split(/\s+/)) {
          if (part.length >= 3) {
            registerToken(part, 'ผู้ตัดสินใจฝั่งลูกค้า', 3);
          }
        }
      }
    }
  }

  // Sort longest tokens first so full phrases replace before sub-tokens
  return Array.from(entries.entries())
    .map(([token, replacement]) => ({ token, replacement }))
    .sort((a, b) => b.token.length - a.token.length);
}

/**
 * Scrubs all company names, personal contact names (คุณ..., พญ...., นพ...., etc.),
 * branch tags, emails, and phone numbers for PDPA-compliant Role-Play training.
 */
export function anonymizeTextForPdpa(
  input: string,
  deals: Deal[] = [],
  meetingRecords: MeetingRecord[] = []
): string {
  if (!input) return '';
  let out = input;

  // 1. Emails & Thai phone numbers (+66 / 0xx-xxx-xxxx / dotted / space)
  out = out.replace(
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    '[ปกปิดอีเมล]'
  );
  out = out.replace(
    /(?:\+66[\s.-]?|(?<!\d)0)\d{1,2}[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g,
    '[ปกปิดเบอร์โทร]'
  );

  // 2. Registered company patterns (บริษัท ... จำกัด (มหาชน), หจก. ...)
  out = out.replace(
    /(?:บริษัท|บจก\.|บมจ\.|หจก\.|ห้างหุ้นส่วนจำกัด)\s*[^\s,.;()]+(?:\s+[^\s,.;()]+){0,5}?(?:\s*จำกัด(?:\s*\(มหาชน\))?)?/g,
    'องค์กรลูกค้า [ปกปิดตาม PDPA]'
  );

  // 3. Branch parentheticals e.g. (สาขาทองหล่อ)
  out = out.replace(/\(\s*สาขา[^)]+\)/g, '');

  // 4. Known entity tokens from workspace deals & meeting records
  const knownTokens = collectKnownPiiTokens(deals, meetingRecords);
  for (const { token, replacement } of knownTokens) {
    const pattern = new RegExp(escapeRegExp(token), 'gi');
    out = out.replace(pattern, replacement);
  }

  // 5. Thai honorifics + personal names (คุณ..., พญ...., นพ...., ดร....)
  out = out.replace(
    /(?:คุณหมอ|พญ\.|นพ\.|ทพญ\.|ทพ\.|ภก\.|ภญ\.|ดร\.|ผศ\.|รศ\.|ศ\.|นางสาว)\s*[ก-๙A-Za-z]+(?:\s+[ก-๙A-Za-z]+)?/g,
    'ผู้ตัดสินใจฝั่งลูกค้า'
  );
  out = out.replace(
    /คุณ\s*(?!ภาพ|สมบัติ|ค่า|ประโยชน์|ผู้|ลูกค้า|ช่วย)[ก-๙A-Za-z]{2,}(?:\s+[ก-๙A-Za-z]{2,})?/g,
    'ผู้ตัดสินใจฝั่งลูกค้า'
  );

  // Collapse repeated placeholders or extra whitespace cleanly
  out = out
    .replace(/(?:องค์กรลูกค้า(?:\s*\[ปกปิดตาม PDPA\])?\s*){2,}/g, 'องค์กรลูกค้า ')
    .replace(/(?:ผู้ตัดสินใจฝั่งลูกค้า\s*){2,}/g, 'ผู้ตัดสินใจฝั่งลูกค้า ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return out;
}

function inferAnonymizedSegment(
  deal: Deal | undefined,
  record: MeetingRecord,
  presetLabel: string
): { segmentTag: string; tierTag: string } {
  const hint = [
    deal?.company ?? '',
    deal?.contactRole ?? '',
    record.mom.summary,
    ...record.mom.painPoints,
  ]
    .join(' ')
    .toLowerCase();

  const val = deal?.value ?? 0;
  const tierTag =
    val >= 500_000
      ? 'องค์กรขนาดใหญ่ (Enterprise)'
      : val >= 220_000
      ? 'องค์กรระดับกลาง (B2B)'
      : 'ธุรกิจบริการหลายสาขา (SME)';

  if (/โลจิสติกส์|ขนส่ง|คลังสินค้า|ซัพพลาย/.test(hint)) {
    return { segmentTag: 'อุตสาหกรรมโลจิสติกส์ · B2B', tierTag };
  }
  if (/คลินิก|ศัลยกรรม|ความงาม|แพทย์|เวลเนส|his/.test(hint)) {
    return { segmentTag: 'ธุรกิจคลินิกและสุขภาพ · Multi-Branch', tierTag };
  }
  if (/ฟู้ด|อาหาร|โรงงาน|สายการผลิต|oem|แพ็คเกจจิ้ง/.test(hint)) {
    return { segmentTag: 'อุตสาหกรรมการผลิตและ OEM · Enterprise', tierTag };
  }
  if (/ออโต้|อะไหล่|รถยนต์|ดีลเลอร์/.test(hint)) {
    return { segmentTag: 'กลุ่มอะไหล่ยานยนต์และดีลเลอร์ · B2B', tierTag };
  }
  if (/โซลาร์|พลังงาน|วิศวกรรม/.test(hint)) {
    return { segmentTag: 'ธุรกิจวิศวกรรมและพลังงาน · B2B', tierTag };
  }

  return { segmentTag: `${presetLabel} · B2B`, tierTag };
}

function inferBuyerLevel(
  category: ObjectionCategory,
  stage: MeetingStage
): BuyerSeniorityId {
  if (category === 'price' || category === 'competitor') {
    return stage === 'proposal' ? 'procurement' : 'c_level';
  }
  if (category === 'product') {
    return stage === 'first' ? 'staff' : 'manager';
  }
  if (category === 'trust') {
    return 'c_level';
  }
  return 'manager';
}

function buildRebuttalHint(
  category: ObjectionCategory,
  preset: IndustryPreset
): string {
  switch (category) {
    case 'price':
      return `รับฟังเรื่องงบประมาณ แล้วเทียบจุดคุ้มทุน (${preset.coldEmail.roiMetricText}) คู่เงื่อนไข ${preset.paymentTerms} (${preset.taxBadge}) แทนการลดราคาตรง ๆ`;
    case 'competitor':
      return `หลีกเลี่ยงการโจมตีคู่แข่ง ชูจุดต่างด้านความคุ้มค่าระยะยาวและผลลัพธ์จาก ${preset.productSuggestion.caseStudyTitle}`;
    case 'trust':
      return 'ย้ำแผน Assisted Onboarding 14 วัน (ทีม CS ช่วยโอนข้อมูลเดิม) พร้อมยกตัวอย่างเคสธุรกิจขนาดใกล้เคียงที่ใช้งานจริงสำเร็จ';
    case 'timing':
      return 'เสนอเปิด Sandbox ทดลองใช้งาน 7 วันโดยไม่มีค่าใช้จ่าย เพื่อให้ลูกค้ามีตัวเลขผลลัพธ์จริงไปขออนุมัติงบรอบถัดไป';
    case 'product':
      return 'สาธิตหน้าจอภาษาไทยที่ทีมหน้างานใช้เวลาไม่เกิน 15 วินาทีต่อสาย และยืนยันขอบเขตสเปกตามเอกสารในคลัง KB';
    default:
      return 'ทวนความกังวลของลูกค้า ตั้งคำถามปลายเปิดขุดผลกระทบเชิงตัวเลข แล้วปิดด้วยวันนัดขั้นตอนถัดไปที่ชัดเจน';
  }
}

export function buildRoleplayScenariosFromHub(params: {
  meetingRecords: MeetingRecord[];
  coachingPlans: CoachingPlan[];
  deals: Deal[];
  activePreset: IndustryPreset;
}): RoleplayHubScenario[] {
  const { meetingRecords, coachingPlans, deals, activePreset } = params;
  if (meetingRecords.length === 0) return [];

  const dealMap = new Map<string, Deal>(deals.map((d) => [d.id, d]));
  const recordMap = new Map<string, MeetingRecord>(
    meetingRecords.map((r) => [r.id, r])
  );
  const planMap = new Map<string, CoachingPlan>(
    coachingPlans.map((p) => [p.repId, p])
  );

  const allObjections = selectObjections(meetingRecords).sort(
    (a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)
  );
  const unansweredStuck = selectStuckQuestions(meetingRecords, {
    unansweredOnly: true,
  });

  const scenarios: RoleplayHubScenario[] = [];
  const seenKeys = new Set<string>();

  for (const obj of allObjections) {
    const rec = recordMap.get(obj.recordId);
    if (!rec) continue;

    const cleanObjText = anonymizeTextForPdpa(
      obj.text,
      deals,
      meetingRecords
    );
    const dedupeKey = cleanObjText.toLowerCase().slice(0, 48);
    if (!cleanObjText || seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const deal = dealMap.get(rec.dealId);
    const repPlan = planMap.get(rec.repId);

    // Determine lowest-scoring skill from A7 plan or record.skills
    const skillEntries: Array<[MeetingSkillKey, number]> = [
      ['discovery', rec.skills.discovery],
      ['objection', rec.skills.objection],
      ['closing', rec.skills.closing],
      ['rapport', rec.skills.rapport],
    ];
    skillEntries.sort((a, b) => a[1] - b[1]);
    const targetSkill: MeetingSkillKey =
      repPlan?.focusSkills[0] ?? skillEntries[0][0];
    const targetSkillScore = rec.skills[targetSkill] ?? skillEntries[0][1];

    const { segmentTag, tierTag } = inferAnonymizedSegment(
      deal,
      rec,
      activePreset.label
    );
    const caseNumber = scenarios.length + 1;
    const anonymizedLabel = `เคสจำลอง #${caseNumber} (${segmentTag}) [ปกปิดชื่อตาม PDPA]`;

    const rawContext =
      rec.mom.painPoints[0] || rec.mom.summary || 'ลูกค้ากำลังเปรียบเทียบความคุ้มค่าก่อนตัดสินใจ';
    const scenarioContext = `${tierTag} — ${anonymizeTextForPdpa(
      rawContext,
      deals,
      meetingRecords
    )}`;

    const recommendedMode: ScenarioDrillMode =
      targetSkill === 'rapport' && rec.stage === 'first'
        ? 'cold15'
        : 'discovery';

    scenarios.push({
      id: `a10-hub-${rec.id}-${caseNumber}`,
      caseNumber,
      anonymizedLabel,
      segmentTag,
      pdpaBadge: 'ปกปิดชื่อตาม PDPA',
      recordId: rec.id,
      recordedAt: rec.recordedAt,
      recordedAtBangkok: formatBangkokDate(rec.recordedAt),
      stage: rec.stage,
      stageLabel:
        rec.stage === 'proposal' ? 'Proposal Meeting' : 'First Meeting',
      buyerLevel: inferBuyerLevel(obj.category, rec.stage),
      recommendedMode,
      objectionCategory: obj.category,
      objectionCategoryLabel: OBJECTION_CATEGORY_LABELS[obj.category],
      objectionToPractice: cleanObjText,
      scenarioContext,
      targetSkill,
      targetSkillScore,
      targetSkillLabel: `จุดอ่อน A7: ${SKILL_SHORT_LABELS[targetSkill]} (${targetSkillScore}/100)`,
      rebuttalCoachHint: buildRebuttalHint(obj.category, activePreset),
    });

    if (scenarios.length >= 6) break;
  }

  // If fewer than 4 objection scenarios, supplement with unanswered stuckQuestions from A4
  for (const sq of unansweredStuck) {
    if (scenarios.length >= 6) break;
    const rec = recordMap.get(sq.recordId);
    if (!rec) continue;
    const cleanQ = anonymizeTextForPdpa(sq.question, deals, meetingRecords);
    const dedupeKey = cleanQ.toLowerCase().slice(0, 48);
    if (!cleanQ || seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const deal = dealMap.get(rec.dealId);
    const { segmentTag, tierTag } = inferAnonymizedSegment(
      deal,
      rec,
      activePreset.label
    );
    const caseNumber = scenarios.length + 1;

    scenarios.push({
      id: `a10-stuck-${rec.id}-${caseNumber}`,
      caseNumber,
      anonymizedLabel: `เคสจำลอง #${caseNumber} (${segmentTag}) [ปกปิดชื่อตาม PDPA]`,
      segmentTag,
      pdpaBadge: 'ปกปิดชื่อตาม PDPA',
      recordId: rec.id,
      recordedAt: rec.recordedAt,
      recordedAtBangkok: formatBangkokDate(rec.recordedAt),
      stage: rec.stage,
      stageLabel:
        rec.stage === 'proposal' ? 'Proposal Meeting' : 'First Meeting',
      buyerLevel: 'manager',
      recommendedMode: 'discovery',
      objectionCategory: 'product',
      objectionCategoryLabel: OBJECTION_CATEGORY_LABELS.product,
      objectionToPractice: cleanQ,
      scenarioContext: `${tierTag} — คำถามสเปกที่ค้างจากห้องประชุมจริง`,
      targetSkill: 'objection',
      targetSkillScore: rec.skills.objection,
      targetSkillLabel: `จุดอ่อน A7: Objection (${rec.skills.objection}/100)`,
      rebuttalCoachHint: buildRebuttalHint('product', activePreset),
    });
  }

  return scenarios;
}

export function scenarioToRematchContext(
  scenario: RoleplayHubScenario
): RolePlayRematch {
  return {
    company: scenario.anonymizedLabel,
    buyerLevel: scenario.buyerLevel,
    scenario: `${scenario.scenarioContext} · ${scenario.targetSkillLabel}`,
    objectionToPractice: scenario.objectionToPractice,
    source: 'record',
  };
}

/**
 * Verification helper to assert zero raw customer company names or personal names leak into A10 scenarios.
 */
export function verifyScenariosPdpaAnonymized(
  scenarios: RoleplayHubScenario[],
  deals: Deal[],
  meetingRecords: MeetingRecord[]
): { clean: boolean; leaks: string[] } {
  const leaks: string[] = [];
  const forbidden: string[] = [];

  for (const d of deals) {
    if (d.company.trim()) forbidden.push(d.company.trim());
    if (d.contactName.trim()) {
      forbidden.push(d.contactName.trim());
      const bare = d.contactName
        .replace(
          /^(?:คุณหมอ|คุณ|พญ\.|นพ\.|ทพญ\.|ทพ\.|ภก\.|ภญ\.|ดร\.|นาย|นางสาว|นาง)\s*/g,
          ''
        )
        .trim();
      const firstName = bare.split(/\s+/)[0];
      if (firstName && firstName.length >= 3) forbidden.push(firstName);
    }
  }

  for (const r of meetingRecords) {
    for (const dm of r.mom.decisionMakers) {
      const beforeParen = dm.split('(')[0]?.trim() ?? '';
      if (
        /^(?:คุณหมอ|คุณ|พญ\.|นพ\.|ทพญ\.|ทพ\.|ภก\.|ภญ\.|ดร\.)/.test(
          beforeParen
        )
      ) {
        forbidden.push(beforeParen);
      }
    }
  }

  for (const sc of scenarios) {
    const combined = [
      sc.anonymizedLabel,
      sc.objectionToPractice,
      sc.scenarioContext,
    ].join(' ');

    if (/(?:บริษัท\s+[^\s]+\s+จำกัด|พญ\.|นพ\.|คุณ[ก-๙]{3,})/.test(combined)) {
      leaks.push(`${sc.id}: pattern match in "${combined}"`);
    }

    for (const term of forbidden) {
      if (term.length >= 3 && combined.toLowerCase().includes(term.toLowerCase())) {
        leaks.push(`${sc.id}: leaked "${term}"`);
      }
    }
  }

  return { clean: leaks.length === 0, leaks };
}
