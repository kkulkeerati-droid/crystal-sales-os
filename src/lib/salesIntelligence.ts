import { STAGE_WEIGHTS, dealAgeDays } from './forecast';
import { localTodayIsoDate } from './formatters';
import type {
  CallScorecardMetrics,
  Deal,
  ForecastCategory,
  MeddicFlags,
  StakeholderRole,
} from './types';

export const STAKEHOLDER_ROLE_LABELS: Record<StakeholderRole, string> = {
  owner: 'เจ้าของงบประมาณ',
  specifier: 'ผู้กำหนดสเปก/วิศวกร',
  purchasing: 'ฝ่ายจัดซื้อ',
  approver: 'ผู้บริหารอนุมัติ',
  dealer: 'ดีลเลอร์/พาร์ทเนอร์',
};

export const MEDDIC_LABELS: Record<
  keyof MeddicFlags,
  { short: string; label: string; hint: string }
> = {
  metrics: {
    short: 'M',
    label: 'ตัวชี้วัดผลลัพธ์ (Metrics)',
    hint: 'ระบุตัวเลข ROI ลดต้นทุน หรือเวลาที่ลูกค้าต้องการประหยัดได้ชัดเจน',
  },
  economicBuyer: {
    short: 'E',
    label: 'ผู้มีอำนาจอนุมัติงบ (Economic Buyer)',
    hint: 'เข้าถึงหรือรู้จักเจ้าของงบประมาณที่มีสิทธิ์ลงนามจริง',
  },
  decisionCriteria: {
    short: 'D',
    label: 'เกณฑ์การตัดสินใจ (Decision Criteria)',
    hint: 'ทราบเกณฑ์เปรียบเทียบด้านเทคนิค ราคา และบริการที่ใช้ตัดสินใจ',
  },
  decisionProcess: {
    short: 'D',
    label: 'ขั้นตอนการตัดสินใจ (Decision Process)',
    hint: 'ทราบลำดับการอนุมัติ ฝ่ายที่เกี่ยวข้อง และกรอบเวลาปิดดีล',
  },
  identifyPain: {
    short: 'I',
    label: 'ปัญหาหลักที่ต้องแก้ (Identify Pain)',
    hint: 'ลูกค้ายอมรับความเสียหายหากไม่แก้ปัญหานี้ในรอบปัจจุบัน',
  },
  champion: {
    short: 'C',
    label: 'ผู้สนับสนุนภายใน (Champion)',
    hint: 'มีคนฝั่งลูกค้าที่ช่วยผลักดันและให้ข้อมูลการตัดสินใจภายใน',
  },
  paperProcess: {
    short: 'P',
    label: 'ขั้นตอนเอกสาร/สัญญา (Paper Process)',
    hint: 'ทราบขั้นตอนตรวจสัญญา PO ภ.พ.20 และเครดิตเทอมของฝ่ายจัดซื้อ',
  },
};

export type DealHealthRiskKind =
  | 'healthy'
  | 'logging_gap'
  | 'neglected_deal'
  | 'single_threaded'
  | 'velocity_slip';

export interface DealHealthResult {
  score: number;
  riskKind: DealHealthRiskKind;
  riskLabel: string;
  reasons: string[];
}

export interface ForecastGridResult {
  commit: number;
  bestCase: number;
  pipeline: number;
  aiPredicted: number;
  closedWon: number;
  atRiskValue: number;
}

export interface ThaiFollowUpScript {
  title: string;
  message: string;
  whatsappUrl: string;
  rulesApplied: string[];
}

export interface MutualActionStep {
  step: number;
  title: string;
  owner: 'เซลส์' | 'ลูกค้า' | 'ร่วมกัน';
  targetDate: string;
  deliverable: string;
}

export interface NoDiscountTradeoff {
  ask: string;
  give: string;
  script: string;
}

export const NO_DISCOUNT_TRADEOFFS: readonly NoDiscountTradeoff[] = [
  {
    ask: 'ขยายสัญญารายปีหรือเพิ่มรอบชำระ',
    give: 'คงสิทธิ์ราคาพิเศษ 5-8% หรือแถมโมดูลฝึกอบรมทีม',
    script:
      'หากบริษัทสะดวกปรับเป็นสัญญารายปีแทนรายเดือน ทางเราช่วยจัดเรตราคาพิเศษพร้อมสิทธิ์อบรมทีมใช้งานฟรีได้ครับ',
  },
  {
    ask: 'ชำระมัดจำเร็วขึ้นหรือชำระครั้งเดียว',
    give: 'เพิ่มชั่วโมง Support และจัดลำดับติดตั้งเร่งด่วน',
    script:
      'ถ้าทางฝ่ายบัญชีสามารถอนุมัติชำระภายใน 7 วัน ทางเราขออนุญาตแลกเป็นสิทธิ์จัดคิวติดตั้งด่วนและทีมดูแลใกล้ชิดแทนการลดราคาครับ',
  },
  {
    ask: 'ร่วมทำ Case Study หรือแนะนำพาร์ทเนอร์',
    give: 'มอบส่วนลดโครงการนำร่องหรือเครดิตการใช้งานเพิ่ม',
    script:
      'หากใช้งานครบ 60 วันแล้วเห็นผลลัพธ์ตามเป้า และสะดวกแชร์รีวิวสั้น ๆ ทางเราเสนอเครดิตใช้งานเพิ่มเติมในรอบถัดไปได้ครับ',
  },
  {
    ask: 'ปรับขอบเขตเฟสแรกให้พอดีงบ',
    give: 'คงมาตรฐานคุณภาพและเก็บฟีเจอร์รองไว้เฟส 2',
    script:
      'เพื่อรักษางบประมาณปัจจุบัน เราสามารถแบ่งเปิดใช้งานเฉพาะฟีเจอร์หลักที่สร้างผลลัพธ์เร็วที่สุดในเฟส 1 และค่อยขยายในเฟส 2 ได้ครับ',
  },
] as const;

const DAY_MS = 86_400_000;

function safeMoney(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function parseDateMs(raw?: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    const dt = new Date(
      Number(dateOnly[1]),
      Number(dateOnly[2]) - 1,
      Number(dateOnly[3])
    );
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }
  const ms = Date.parse(trimmed);
  return Number.isNaN(ms) ? null : ms;
}

function daysBetween(fromMs: number | null, toMs: number): number {
  if (fromMs === null) return 0;
  const diff = toMs - fromMs;
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.floor(diff / DAY_MS);
}

function getNowMs(now?: Date): number {
  return now instanceof Date && !Number.isNaN(now.getTime())
    ? now.getTime()
    : Date.now();
}

function countMeddic(flags?: MeddicFlags): number {
  if (!flags) return 0;
  let count = 0;
  if (flags.metrics) count += 1;
  if (flags.economicBuyer) count += 1;
  if (flags.decisionCriteria) count += 1;
  if (flags.decisionProcess) count += 1;
  if (flags.identifyPain) count += 1;
  if (flags.champion) count += 1;
  if (flags.paperProcess) count += 1;
  return count;
}

function countBant(deal: Deal): number {
  const bant = deal.bant;
  if (!bant) return 0;
  let count = 0;
  if (bant.budget) count += 1;
  if (bant.authority) count += 1;
  if (bant.need) count += 1;
  if (bant.timeline) count += 1;
  return count;
}

function addLocalDaysIso(base: Date, days: number): string {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  copy.setDate(copy.getDate() + days);
  return localTodayIsoDate(0, copy);
}

export function computeDealHealthScore(
  deal: Deal,
  now: Date = new Date()
): DealHealthResult {
  if (deal.stage === 'won') {
    return {
      score: 100,
      riskKind: 'healthy',
      riskLabel: 'ปิดการขายสำเร็จ',
      reasons: ['ดีลอยู่ในสถานะปิดชนะเรียบร้อยแล้ว'],
    };
  }
  if (deal.stage === 'lost') {
    return {
      score: 0,
      riskKind: 'healthy',
      riskLabel: 'ปิดดีลไม่สำเร็จ',
      reasons: ['ดีลถูกบันทึกเป็นแพ้แล้ว'],
    };
  }

  const nowMs = getNowMs(now);
  const reasons: string[] = [];
  let score = 100;

  // 1. Qualification completeness (MEDDIC preferred, BANT fallback)
  if (deal.meddic) {
    const done = countMeddic(deal.meddic);
    const missing = 7 - done;
    if (missing > 0) {
      score -= Math.round((missing / 7) * 30);
      reasons.push(`ข้อมูล MEDDIC ยังไม่ครบ (${done}/7 ข้อ)`);
    }
  } else if (deal.bant) {
    const done = countBant(deal);
    const missing = 4 - done;
    if (missing > 0) {
      score -= Math.round((missing / 4) * 24);
      reasons.push(`ข้อมูล BANT ยังไม่ครบ (${done}/4 ข้อ)`);
    }
  } else {
    score -= 22;
    reasons.push('ยังไม่มีการคัดกรอง MEDDIC หรือ BANT');
  }

  // 2. Stakeholder depth
  const stakeholders = Array.isArray(deal.stakeholders) ? deal.stakeholders : [];
  const stakeholderCount = stakeholders.length;
  const isLateStage =
    deal.stage === 'proposal' || deal.stage === 'negotiation';
  const isSingleThreaded = isLateStage && stakeholderCount < 2;
  if (isSingleThreaded) {
    score -= 22;
    reasons.push(
      `ติดต่อผู้เกี่ยวข้องน้อยกว่า 2 คนในขั้นเสนอราคา/เจรจา (ปัจจุบัน ${stakeholderCount} คน)`
    );
  }
  const hasBlocker = stakeholders.some((s) => s.stance === 'blocker');
  const hasChampion = stakeholders.some((s) => s.stance === 'champion');
  if (hasBlocker && !hasChampion) {
    score -= 10;
    reasons.push('พบผู้คัดค้านในดีลแต่ยังไม่มีผู้สนับสนุนภายใน (Champion)');
  }

  // 3. Activity logging gap vs neglected deal
  const isActiveStage =
    deal.stage === 'discovery' ||
    deal.stage === 'proposal' ||
    deal.stage === 'negotiation';
  const hasActivities =
    Array.isArray(deal.activities) && deal.activities.length > 0;
  const isLoggingGap = isActiveStage && !hasActivities;

  const contactMs =
    parseDateMs(deal.lastContactDate) ??
    parseDateMs(deal.updatedAt) ??
    parseDateMs(deal.createdAt);
  const idleDays =
    contactMs !== null ? daysBetween(contactMs, nowMs) : dealAgeDays(deal, now);

  const followUpMs = parseDateMs(deal.nextFollowUpDate);
  const isFollowUpPast =
    followUpMs !== null && nowMs - followUpMs >= DAY_MS;
  const isNeglectedDeal = Boolean(deal.isOverdue || isFollowUpPast || idleDays > 10);

  if (isNeglectedDeal) {
    score -= 26;
    if (deal.isOverdue || isFollowUpPast) {
      reasons.push('เลยกำหนดวันติดตามลูกค้าแล้ว');
    } else {
      reasons.push(`ไม่มีการเคลื่อนไหวหรือติดต่อกับลูกค้า ${idleDays} วัน`);
    }
  } else if (idleDays > 5) {
    score -= 8;
    reasons.push(`เริ่มห่างการติดต่อ (${idleDays} วัน)`);
  }

  if (isLoggingGap) {
    score -= 18;
    reasons.push('ดีลอยู่ระหว่างดำเนินการแต่ยังไม่มีบันทึกกิจกรรม');
  }

  // 4. Velocity check (> 56 days / 8 weeks)
  const createdMs = parseDateMs(deal.createdAt);
  const velocityDays = createdMs !== null ? daysBetween(createdMs, nowMs) : 0;
  const isVelocitySlip = velocityDays > 56;
  if (isVelocitySlip) {
    score -= 20;
    reasons.push(`อายุการขายเกิน 8 สัปดาห์ (${velocityDays} วัน)`);
  }

  // Determine primary riskKind cleanly
  let riskKind: DealHealthRiskKind = 'healthy';
  let riskLabel = 'ดีลสุขภาพดี';

  if (isNeglectedDeal) {
    riskKind = 'neglected_deal';
    riskLabel = 'ดีลถูกปล่อยค้าง';
  } else if (isLoggingGap && stakeholderCount >= 2) {
    riskKind = 'logging_gap';
    riskLabel = 'ยังไม่บันทึกกิจกรรม';
  } else if (isSingleThreaded) {
    riskKind = 'single_threaded';
    riskLabel = 'ติดต่อคนเดียวเสี่ยงหลุด';
  } else if (isLoggingGap) {
    riskKind = 'logging_gap';
    riskLabel = 'ยังไม่บันทึกกิจกรรม';
  } else if (isVelocitySlip) {
    riskKind = 'velocity_slip';
    riskLabel = 'ดีลลากยาวเกิน 8 สัปดาห์';
  }

  const finalScore = clampScore(score);
  if (reasons.length === 0) {
    reasons.push('ข้อมูลครบถ้วน มีผู้เกี่ยวข้องเพียงพอ และติดตามสม่ำเสมอ');
  }

  return {
    score: finalScore,
    riskKind,
    riskLabel,
    reasons,
  };
}

export function selectWeeklyInspectionDeals(
  deals: Deal[],
  limit = 8,
  now: Date = new Date()
): Array<{ deal: Deal; health: DealHealthResult }> {
  const safeLimit = Math.max(0, Math.floor(limit));
  const safeList = Array.isArray(deals) ? deals : [];
  return safeList
    .filter((deal) => deal && deal.stage !== 'won' && deal.stage !== 'lost')
    .map((deal) => ({ deal, health: computeDealHealthScore(deal, now) }))
    .sort(
      (a, b) =>
        a.health.score - b.health.score ||
        safeMoney(b.deal.value) - safeMoney(a.deal.value)
    )
    .slice(0, safeLimit);
}

function inferForecastCategory(deal: Deal): ForecastCategory {
  if (
    deal.forecastCategory === 'commit' ||
    deal.forecastCategory === 'best_case' ||
    deal.forecastCategory === 'pipeline'
  ) {
    return deal.forecastCategory;
  }
  if (deal.stage === 'negotiation') return 'commit';
  if (deal.stage === 'proposal') return 'best_case';
  return 'pipeline';
}

export function computeForecastGrid(
  deals: Deal[],
  now: Date = new Date()
): ForecastGridResult {
  let commit = 0;
  let bestCase = 0;
  let pipeline = 0;
  let openAiPredicted = 0;
  let closedWon = 0;
  let atRiskValue = 0;

  const safeList = Array.isArray(deals) ? deals : [];
  for (const deal of safeList) {
    if (!deal || deal.stage === 'lost') continue;
    const value = safeMoney(deal.value);
    if (deal.stage === 'won') {
      closedWon += value;
      continue;
    }

    const category = inferForecastCategory(deal);
    if (category === 'commit') commit += value;
    else if (category === 'best_case') bestCase += value;
    else pipeline += value;

    const health = computeDealHealthScore(deal, now);
    const stageWeight = STAGE_WEIGHTS[deal.stage] ?? 0.1;
    const healthFactor = 0.4 + 0.6 * (health.score / 100);
    openAiPredicted += value * stageWeight * healthFactor;

    if (health.riskKind !== 'healthy' || health.score < 60) {
      atRiskValue += value;
    }
  }

  return {
    commit: Math.round(commit),
    bestCase: Math.round(bestCase),
    pipeline: Math.round(pipeline),
    aiPredicted: Math.round(closedWon + openAiPredicted),
    closedWon: Math.round(closedWon),
    atRiskValue: Math.round(atRiskValue),
  };
}

const REP_SPEAKER_RE =
  /^(?:เซลส์|ผู้ขาย|พนักงานขาย|ทีมขาย|ตัวแทน|rep|sales|seller|agent|me)\s*[:：\-]\s*(.*)$/i;
const CUSTOMER_SPEAKER_RE =
  /^(?:ลูกค้า|ผู้ซื้อ|ฝั่งลูกค้า|คุณลูกค้า|customer|buyer|client|prospect)\s*[:：\-]\s*(.*)$/i;
const QUESTION_MARKER_RE =
  /(?:[?？]|ไหม|หรือไม่|อย่างไร|อะไร|ยังไง|เท่าไหร่|เมื่อไหร่|ได้บ้าง)/;
const OUTCOME_KEYWORDS = [
  'roi',
  'ผลลัพธ์',
  'ลดต้นทุน',
  'ประหยัดเวลา',
  'ประหยัด',
  'คุ้มค่า',
  'ยอดขาย',
  'เติบโต',
  'คืนทุน',
  'รายได้',
  'กำไร',
  'ลดงาน',
  'เร็วขึ้น',
  'ลดข้อผิดพลาด',
  'เป้าหมาย',
  'payback',
  'saving',
  'outcome',
];
const SPEC_KEYWORDS = [
  'สเปก',
  'ฟีเจอร์',
  'ฟังก์ชัน',
  'โมดูล',
  'เวอร์ชัน',
  'สไลด์',
  'ตาราง',
  'รุ่นย่อย',
  'bandwidth',
  'api',
  'cpu',
  'ram',
  'spec',
  'feature',
];

function countKeywordHits(text: string, keywords: string[]): number {
  const lower = text.toLowerCase();
  let hits = 0;
  for (const kw of keywords) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = lower.match(new RegExp(escaped, 'g'));
    if (matches) hits += matches.length;
  }
  return hits;
}

function countQuestionsInText(text: string): number {
  const segments = text
    .split(/[\n!]+/)
    .flatMap((part) => {
      // Preserve ? as a delimiter so multiple questions in one line are counted separately
      const out: string[] = [];
      const pieces = part.split(/([?？])/);
      for (let i = 0; i < pieces.length; i += 2) {
        const chunk = (pieces[i] ?? '').trim();
        const punct = pieces[i + 1] ?? '';
        if (chunk || punct) out.push(chunk + punct);
      }
      return out;
    })
    .map((s) => s.trim())
    .filter(Boolean);

  let count = 0;
  for (const seg of segments) {
    if (QUESTION_MARKER_RE.test(seg)) {
      count += 1;
    }
  }
  return count;
}

function nonSpaceLength(text: string): number {
  return text.replace(/\s+/g, '').length;
}

export function analyzeCallScorecard(transcript: string): CallScorecardMetrics {
  const trimmed = typeof transcript === 'string' ? transcript.trim() : '';
  if (!trimmed) {
    return {
      talkRatioRepPct: 0,
      talkRatioCustomerPct: 0,
      questionCount: 0,
      antiInterrogationScore: 0,
      outcomeVsSpecScore: 0,
      overallScore: 0,
      verdict: 'ยังไม่มีข้อความบทสนทนาสำหรับวิเคราะห์',
    };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  type Turn = { speaker: 'rep' | 'customer'; text: string };
  const turns: Turn[] = [];
  let hasLabeledSpeaker = false;
  let lastSpeaker: 'rep' | 'customer' | null = null;

  for (const line of lines) {
    const repMatch = REP_SPEAKER_RE.exec(line);
    if (repMatch) {
      hasLabeledSpeaker = true;
      lastSpeaker = 'rep';
      turns.push({ speaker: 'rep', text: repMatch[1].trim() });
      continue;
    }
    const custMatch = CUSTOMER_SPEAKER_RE.exec(line);
    if (custMatch) {
      hasLabeledSpeaker = true;
      lastSpeaker = 'customer';
      turns.push({ speaker: 'customer', text: custMatch[1].trim() });
      continue;
    }
    if (lastSpeaker) {
      turns.push({ speaker: lastSpeaker, text: line });
    }
  }

  let repChars = 0;
  let customerChars = 0;
  let repText = '';

  if (hasLabeledSpeaker) {
    for (const turn of turns) {
      const len = nonSpaceLength(turn.text);
      if (turn.speaker === 'rep') {
        repChars += len;
        repText += `${turn.text}\n`;
      } else {
        customerChars += len;
      }
    }
  } else {
    const total = nonSpaceLength(trimmed);
    repChars = Math.round(total * 0.5);
    customerChars = total - repChars;
    repText = trimmed;
  }

  const totalChars = repChars + customerChars;
  const talkRatioRepPct =
    totalChars > 0 ? Math.round((repChars / totalChars) * 100) : 0;
  const talkRatioCustomerPct = totalChars > 0 ? 100 - talkRatioRepPct : 0;

  const questionCount = countQuestionsInText(repText);

  // Track consecutive questions without summary/comment or customer turn
  let currentStreak = 0;
  let maxConsecutiveQuestions = 0;
  const evalTurns = hasLabeledSpeaker
    ? turns
    : lines.map((text) => ({ speaker: 'rep' as const, text }));

  for (const turn of evalTurns) {
    if (turn.speaker === 'customer') {
      currentStreak = 0;
      continue;
    }
    const qInTurn = countQuestionsInText(turn.text);
    if (qInTurn > 0) {
      currentStreak += qInTurn;
      if (currentStreak > maxConsecutiveQuestions) {
        maxConsecutiveQuestions = currentStreak;
      }
    } else if (nonSpaceLength(turn.text) >= 12) {
      // Non-question comment/summary resets interrogation streak
      currentStreak = 0;
    }
  }

  let antiInterrogationScore = 100;
  if (maxConsecutiveQuestions > 3) {
    antiInterrogationScore = 100 - (maxConsecutiveQuestions - 3) * 20;
  } else if (maxConsecutiveQuestions === 3) {
    antiInterrogationScore = 88;
  }
  antiInterrogationScore = clampScore(antiInterrogationScore);

  const outcomeHits = countKeywordHits(repText, OUTCOME_KEYWORDS);
  const specHits = countKeywordHits(repText, SPEC_KEYWORDS);
  let outcomeVsSpecScore = 55 + outcomeHits * 12 - specHits * 10;
  if (outcomeHits > 0 && specHits === 0) {
    outcomeVsSpecScore = Math.max(80, outcomeVsSpecScore);
  }
  outcomeVsSpecScore = clampScore(outcomeVsSpecScore);

  let talkScore = 100;
  if (talkRatioRepPct > 35) {
    if (talkRatioRepPct <= 45) {
      talkScore = 100 - (talkRatioRepPct - 35) * 2;
    } else {
      talkScore = 80 - (talkRatioRepPct - 45) * 2;
    }
  }
  talkScore = clampScore(talkScore);

  let questionScore = 35;
  if (questionCount >= 3) questionScore = 95;
  else if (questionCount === 2) questionScore = 78;
  else if (questionCount === 1) questionScore = 60;

  const overallScore = clampScore(
    talkScore * 0.35 +
      questionScore * 0.15 +
      antiInterrogationScore * 0.25 +
      outcomeVsSpecScore * 0.25
  );

  let verdict: string;
  if (overallScore >= 82) {
    verdict = 'ยอดเยี่ยม: ฟังลูกค้าเป็นหลัก ตั้งคำถามเปิด และเชื่อมโยงผลลัพธ์ทางธุรกิจได้ชัด';
  } else if (maxConsecutiveQuestions > 3) {
    verdict = 'ควรปรับจังหวะ: ยิงคำถามต่อเนื่องเกิน 3 ข้อโดยไม่สรุปความเข้าใจ ควรแทรกข้อสังเกตสั้น ๆ';
  } else if (talkRatioRepPct > 55) {
    verdict = 'ควรลดเวลาพูดของเซลส์: พูดเกินสัดส่วนแนะนำ (ควร <=35%) ลองถามปลายเปิดให้ลูกค้าเล่าเพิ่ม';
  } else if (specHits > outcomeHits) {
    verdict = 'เน้นสเปกมากเกินไป: ควรแปลงฟีเจอร์เป็นผลลัพธ์ ลดต้นทุน หรือ ROI ที่ลูกค้าจะได้รับ';
  } else if (overallScore >= 60) {
    verdict = 'ดีพอใช้: ปรับสมดุลเวลาพูดและเน้นตัวเลขผลลัพธ์เพิ่มจะช่วยปิดดีลเร็วขึ้น';
  } else {
    verdict = 'ต้องฝึกซ้อมเพิ่ม: เพิ่มคำถามคัดกรองปัญหา ฟังลูกค้ามากขึ้น และลดการอ่านสเปก';
  }

  return {
    talkRatioRepPct,
    talkRatioCustomerPct,
    questionCount,
    antiInterrogationScore,
    outcomeVsSpecScore,
    overallScore,
    verdict,
  };
}

export function generateThaiFollowUpScripts(
  deal: Deal,
  mode: 'stalled_quote' | 'gentle_nudge' | 'keep_warm'
): ThaiFollowUpScript {
  const contact = deal.contactName?.trim() || 'คุณลูกค้า';
  const company = deal.company?.trim() || 'บริษัทของคุณ';
  const pain = deal.painPoints?.[0]?.trim() || 'การเพิ่มประสิทธิภาพการทำงานของทีม';
  const quoteRef = deal.quoteNo ? `เลขที่ ${deal.quoteNo}` : 'ฉบับล่าสุด';

  const rulesApplied = [
    'เปิดด้วยคุณค่าและผลลัพธ์ก่อนขาย',
    'ระบุวันและระยะเวลาสนทนาที่ชัดเจน',
    'ให้ทางออกอย่างเกรงใจไม่กดดันคำตอบ',
    mode === 'stalled_quote'
      ? 'บริบทใบเสนอราคาค้าง: สรุปจุดคุ้มค่าและเช็กจุดติดขัด'
      : mode === 'keep_warm'
        ? 'บริบทดูแลความสัมพันธ์ระยะยาว: ไม่เร่งปิดการขาย'
        : 'บริบทติดตามนุ่มนวล: ชวนอัปเดตขั้นตอนถัดไป',
    'หลีกเลี่ยงถ้อยคำทวงคำตอบหรือเร่งเร้า',
  ];

  let title: string;
  let message: string;

  if (mode === 'stalled_quote') {
    title = 'ติดตามใบเสนอราคาแบบเกรงใจ';
    message =
      `สวัสดีครับ${contact} ขออนุญาตส่งสรุปประเด็นที่ช่วยลดปัญหา${pain}สำหรับทีม${company}เพิ่มเติมครับ ` +
      `สำหรับใบเสนอราคา${quoteRef} หากทางทีมมีคำถามเรื่องขอบเขตงานหรือการปรับเฟสให้พอดีงบ ` +
      `ผมขออนุญาตชวนคุยสั้น ๆ 15 นาทีในวันพฤหัสบดีเวลา 10:00 น. หรือวันศุกร์ตามที่สะดวกครับ ` +
      `หากช่วงนี้ทีมยังติดภารกิจหรือขอเลื่อนพิจารณา สามารถแจ้งได้เลยนะครับ ไม่ต้องเกรงใจครับ`;
  } else if (mode === 'keep_warm') {
    title = 'ทักทายรักษาความสัมพันธ์ (Keep Warm)';
    message =
      `สวัสดีครับ${contact} แวะมาอัปเดตตัวอย่างแนวทางการแก้ปัญหา${pain}ที่หลายทีมในกลุ่มธุรกิจเดียวกับ${company}นำไปใช้แล้วเห็นผลครับ ` +
      `เผื่อเป็นข้อมูลไว้ใช้ประกอบแผนงานรอบหน้า หากสะดวกอ่านสรุปสั้น ๆ หรือคุยแลกเปลี่ยน 10 นาทีช่วงวันพุธหน้าบอกได้เสมอครับ ` +
      `ถ้าช่วงนี้ยังไม่ถึงรอบพิจารณา เก็บไว้เป็นข้อมูลอ้างอิงได้เลยนะครับ`;
  } else {
    title = 'ติดตามอัปเดตแบบนุ่มนวล';
    message =
      `สวัสดีครับ${contact} จากที่เราคุยกันเรื่อง${pain}ของทีม${company} ผมเตรียมตัวอย่างผลลัพธ์เบื้องต้นไว้เพื่อให้ทีมนำไปพิจารณาได้ง่ายขึ้นครับ ` +
      `หากสะดวก ผมขอนัดเช็กความคืบหน้าสั้น ๆ 10 นาทีในวันอังคารเวลา 14:00 น. ครับ ` +
      `แต่ถ้าช่วงนี้ยังไม่ใช่จังหวะที่เหมาะ สามารถแจ้งวันที่สะดวกกลับมาได้เลยนะครับ ยินดีปรับตามเวลาของทีมครับ`;
  }

  return {
    title,
    message,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(message)}`,
    rulesApplied,
  };
}

export function buildMutualActionPlan(
  deal: Deal,
  startDate: Date = new Date()
): MutualActionStep[] {
  const base =
    startDate instanceof Date && !Number.isNaN(startDate.getTime())
      ? startDate
      : new Date();
  const company = deal.company?.trim() || 'ลูกค้า';
  const quoteLabel = deal.quoteNo ? ` (${deal.quoteNo})` : '';

  return [
    {
      step: 1,
      title: 'ตรวจสเปก',
      owner: 'ร่วมกัน',
      targetDate: addLocalDaysIso(base, 3),
      deliverable: `ยืนยันขอบเขตงานและเกณฑ์ความสำเร็จร่วมกับทีม${company}`,
    },
    {
      step: 2,
      title: 'อนุมัติงบ/ผู้บริหาร',
      owner: 'ลูกค้า',
      targetDate: addLocalDaysIso(base, 10),
      deliverable: `นำเสนอใบเสนอราคา${quoteLabel}และตัวเลข ROI เพื่อขออนุมัติงบประมาณ`,
    },
    {
      step: 3,
      title: 'ออก PO/มัดจำ',
      owner: 'ลูกค้า',
      targetDate: addLocalDaysIso(base, 17),
      deliverable: 'ส่งเอกสาร ภ.พ.20 ออกใบสั่งซื้อ (PO) และชำระมัดจำตามเงื่อนไข',
    },
    {
      step: 4,
      title: 'ส่งมอบ/ติดตั้ง',
      owner: 'เซลส์',
      targetDate: addLocalDaysIso(base, 28),
      deliverable: 'ติดตั้งระบบ ตั้งค่าเริ่มต้น และฝึกอบรมทีมงานผู้ใช้งานหลัก',
    },
    {
      step: 5,
      title: 'Go-Live',
      owner: 'ร่วมกัน',
      targetDate: addLocalDaysIso(base, 35),
      deliverable: 'เปิดใช้งานจริง ตรวจรับงาน และนัดทบทวนผลลัพธ์รอบแรกหลัง 30 วัน',
    },
  ];
}

export function buildFlowAccountHandoffPacket(
  deal: Deal
): Record<string, unknown> {
  const subtotal = round2(safeMoney(deal.value));
  const vatRate = 7;
  const vatAmount = round2(subtotal * (vatRate / 100));
  const whtApplicable = Boolean(deal.whtApplicable);
  const whtRate = whtApplicable ? 3 : 0;
  const whtAmount = whtApplicable ? round2(subtotal * (whtRate / 100)) : 0;
  const netPayable = round2(subtotal + vatAmount - whtAmount);
  const creditDays =
    typeof deal.creditDays === 'number' &&
    Number.isFinite(deal.creditDays) &&
    deal.creditDays >= 0
      ? Math.round(deal.creditDays)
      : 30;

  return {
    dealId: deal.id,
    company: deal.company?.trim() || '',
    taxId: deal.taxId?.trim() || '',
    pp20Registered: Boolean(deal.pp20Registered),
    creditDays,
    whtApplicable,
    whtRate,
    whtForm: whtApplicable ? '50 ทวิ' : '',
    vatRate,
    subtotal,
    vatAmount,
    whtAmount,
    netPayable,
    eTaxReady: true,
    exportedAt: new Date().toISOString(),
  };
}
