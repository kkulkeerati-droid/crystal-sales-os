import { isKnowledgeBaseEmpty } from '@/lib/selectors';
import type {
  BusinessPersona,
  ConfidenceLevel,
  Deal,
  IndustryPreset,
  KnowledgeBase,
  ProposalTierTemplate,
} from '@/lib/types';

export type TierKey = ProposalTierTemplate['key'];

export interface MatchedProductItem {
  id: string;
  name: string;
  tierKey?: TierKey;
  source: 'kb' | 'preset';
  reason: string;
  confidence: ConfidenceLevel;
  score: number;
  snippet?: string;
}

export interface MatchedCaseStudyItem {
  id: string;
  customer: string;
  industry?: string;
  problem: string;
  solution: string;
  result: string;
  source: 'kb' | 'preset';
  reason: string;
  confidence: ConfidenceLevel;
  score: number;
}

export interface MatchProductsAndCaseStudiesInput {
  painPoints: string[];
  deal?: Deal | null;
  notes?: string;
  persona: BusinessPersona;
  preset: IndustryPreset;
  knowledge: KnowledgeBase;
}

export interface ProductMatchResult {
  kbEmpty: boolean;
  products: MatchedProductItem[];
  caseStudies: MatchedCaseStudyItem[];
  recommendedTierKey: TierKey;
  recommendedTierName: string;
  recommendedTierReason: string;
  topCaseStudy: MatchedCaseStudyItem | null;
}

const STOP_WORDS = new Set([
  'และ',
  'หรือ',
  'ที่',
  'ใน',
  'ของ',
  'ให้',
  'ได้',
  'มี',
  'ไม่',
  'การ',
  'ความ',
  'กับ',
  'เป็น',
  'จาก',
  'นี้',
  'นั้น',
  'ว่า',
  'จะ',
  'ต้อง',
  'ยัง',
  'แล้ว',
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
]);

function tokenizeSignals(texts: string[]): string[] {
  const joined = texts.join(' ').toLowerCase();
  const rawTokens = joined
    .split(/[\s,.;:!?()[\]{}/"'|+-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return Array.from(new Set(rawTokens));
}

function scoreOverlap(
  signalTokens: string[],
  targetText: string
): { score: number; matchedKeywords: string[] } {
  const lowerTarget = targetText.toLowerCase();
  const matchedKeywords: string[] = [];
  for (const token of signalTokens) {
    if (lowerTarget.includes(token)) {
      matchedKeywords.push(token);
    }
  }
  return {
    score: matchedKeywords.length,
    matchedKeywords: matchedKeywords.slice(0, 3),
  };
}

function chooseRecommendedTier(
  deal: Deal | null | undefined,
  signalText: string,
  preset: IndustryPreset
): { key: TierKey; reason: string; confidence: ConfidenceLevel } {
  const lower = signalText.toLowerCase();
  const baseline = Math.max(1, preset.defaultDealValue || 250000);
  const enterpriseSignal =
    /enterprise|erp|sap|หลายสาขา|สาขา|บอร์ด|จัดซื้อ|custom|api|sla|20\s*คน|30\s*คน|โรงงาน|องค์กรใหญ่/.test(
      lower
    );
  const starterSignal =
    /ทีมเล็ก|เริ่มต้น|ทดลอง|5\s*คน|ประหยัด|เบื้องต้น|งบจำกัด|startup|sme/.test(
      lower
    );

  if (
    (deal && deal.value >= baseline * 1.35) ||
    (enterpriseSignal && !starterSignal)
  ) {
    const reason =
      deal && deal.value >= baseline * 1.35
        ? `มูลค่าดีลสูงกว่าค่าเฉลี่ยกลุ่มธุรกิจ (${preset.label}) และมีความต้องการระดับองค์กร`
        : 'บริบทลูกค้ามีหลายฝ่าย/สาขาหรือขอเชื่อมต่อระบบเฉพาะ เหมาะกับแพ็กเกจองค์กร';
    return { key: 'enterprise', reason, confidence: deal ? 'high' : 'medium' };
  }

  if ((deal && deal.value > 0 && deal.value < baseline * 0.65) || starterSignal) {
    const reason = starterSignal
      ? 'ขนาดทีมและโจทย์เริ่มต้นเหมาะกับแพ็กเกจเริ่มต้นเพื่อลดภาระการเรียนรู้ช่วงแรก'
      : `ขนาดงบประมาณประเมินเหมาะกับแพ็กเกจเริ่มต้นของกลุ่ม ${preset.label}`;
    return { key: 'standard', reason, confidence: deal ? 'high' : 'medium' };
  }

  return {
    key: 'recommended',
    reason: deal?.painPoints?.[0]
      ? `ครอบคลุมการแก้ปัญหา "${deal.painPoints[0].slice(0, 56)}" และคุ้มทุนเร็วที่สุดในกลุ่ม ${preset.label}`
      : preset.productSuggestion.fitReason,
    confidence: deal || signalText.trim().length > 10 ? 'high' : 'medium',
  };
}

export function matchProductsAndCaseStudies(
  input: MatchProductsAndCaseStudiesInput
): ProductMatchResult {
  const { painPoints, deal, notes, persona, preset, knowledge } = input;
  const kbEmpty = isKnowledgeBaseEmpty(knowledge);

  const combinedSignals = [
    ...painPoints,
    ...(deal?.painPoints ?? []),
    deal?.objection ?? '',
    deal?.preMeetingBrief ?? '',
    deal?.notes ?? '',
    notes ?? '',
    persona.productService,
    persona.uniqueValue,
  ].filter((s) => s && s.trim().length > 0);

  const signalTokens = tokenizeSignals(combinedSignals);
  const signalText = combinedSignals.join(' ');
  const tierRec = chooseRecommendedTier(deal, signalText, preset);

  // 1. Score Knowledge Base product files
  const kbProducts: MatchedProductItem[] = (knowledge.productFiles ?? []).map(
    (pf, index) => {
      const overlap = scoreOverlap(signalTokens, `${pf.name} ${pf.text}`);
      const confidence: ConfidenceLevel =
        overlap.score >= 3 ? 'high' : overlap.score >= 1 ? 'medium' : 'low';
      const reason =
        overlap.matchedKeywords.length > 0
          ? `ตรงคำสำคัญจากปัญหาลูกค้า (${overlap.matchedKeywords.join(', ')}) ในเอกสารสินค้า "${pf.name}"`
          : `เอกสารสินค้าจากคลัง KB (${pf.name}) พร้อมใช้อ้างอิงสเปกในรอบเสนอราคา`;
      return {
        id: pf.id,
        name: pf.name,
        source: 'kb',
        reason,
        confidence,
        score:
          (overlap.score > 0 ? 55 : 25) +
          overlap.score * 15 +
          (10 - Math.min(9, index)),
        snippet: pf.text.slice(0, 140),
      };
    }
  );

  // 2. Score Preset Proposal Tiers (always available as structured 3-tier mapping)
  const tierProducts: MatchedProductItem[] = preset.proposalTiers.map((tier) => {
    const overlap = scoreOverlap(
      signalTokens,
      `${tier.name} ${tier.deliverables.join(' ')}`
    );
    const isRecommended = tier.key === tierRec.key;
    const confidence: ConfidenceLevel = isRecommended
      ? tierRec.confidence
      : overlap.score >= 2
      ? 'medium'
      : 'low';
    const reason = isRecommended
      ? tierRec.reason
      : overlap.matchedKeywords.length > 0
      ? `ขอบเขตส่งมอบตรงกับประเด็น ${overlap.matchedKeywords.join(', ')} (${tier.timeline})`
      : `ทางเลือกแพ็กเกจระดับ ${tier.key} (${tier.timeline}) สำหรับเทียบงบประมาณให้ลูกค้า`;
    return {
      id: `preset-tier-${tier.key}`,
      name: tier.name,
      tierKey: tier.key,
      source: 'preset',
      reason,
      confidence,
      score: (isRecommended ? 50 : 10) + overlap.score * 5,
      snippet: tier.deliverables.slice(0, 2).join(' · '),
    };
  });

  const products = [...kbProducts, ...tierProducts].sort(
    (a, b) => b.score - a.score
  );

  // 3. Score Knowledge Base Case Studies
  const kbCaseStudies: MatchedCaseStudyItem[] = (knowledge.caseStudies ?? []).map(
    (cs, index) => {
      const overlap = scoreOverlap(
        signalTokens,
        `${cs.customer} ${cs.industry ?? ''} ${cs.problem} ${cs.solution} ${cs.result}`
      );
      const confidence: ConfidenceLevel =
        overlap.score >= 2 ? 'high' : overlap.score >= 1 ? 'medium' : 'low';
      const reason =
        overlap.matchedKeywords.length > 0
          ? `เคส ${cs.customer} แก้โจทย์คล้ายกัน (${overlap.matchedKeywords.join(', ')}) — ผลลัพธ์: ${cs.result}`
          : `เคสอ้างอิงจากคลัง KB (${cs.customer}${cs.industry ? ` · ${cs.industry}` : ''}) ใช้ยืนยันผลลัพธ์จริง`;
      return {
        id: cs.id,
        customer: cs.customer,
        industry: cs.industry,
        problem: cs.problem,
        solution: cs.solution,
        result: cs.result,
        source: 'kb',
        reason,
        confidence,
        score: 40 + overlap.score * 12 + (10 - Math.min(9, index)),
      };
    }
  );

  // 4. Preset fallback Case Study when KB has no case studies
  const fallbackCaseStudy: MatchedCaseStudyItem = {
    id: `preset-case-${preset.id}`,
    customer: preset.productSuggestion.caseStudyTitle,
    industry: preset.label,
    problem: preset.coldEmail.hookPainFallback,
    solution: preset.productSuggestion.recommendedName,
    result: preset.productSuggestion.caseStudyOutcome,
    source: 'preset',
    reason:
      knowledge.caseStudies.length === 0
        ? `ยังไม่มี Case Study ในคลัง KB จึงใช้เคสมาตรฐานกลุ่ม ${preset.label} เป็นข้อมูลอ้างอิงชั่วคราว`
        : `เคสมาตรฐานประกอบสำหรับกลุ่ม ${preset.label}`,
    confidence: 'medium',
    score: 15,
  };

  const caseStudies =
    kbCaseStudies.length > 0
      ? [...kbCaseStudies].sort((a, b) => b.score - a.score)
      : [fallbackCaseStudy];

  const recommendedTierTemplate =
    preset.proposalTiers.find((t) => t.key === tierRec.key) ??
    preset.proposalTiers[1] ??
    preset.proposalTiers[0];

  return {
    kbEmpty,
    products,
    caseStudies,
    recommendedTierKey: tierRec.key,
    recommendedTierName:
      recommendedTierTemplate?.name ?? preset.productSuggestion.recommendedName,
    recommendedTierReason: tierRec.reason,
    topCaseStudy: caseStudies[0] ?? null,
  };
}
