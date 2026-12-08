import {
  filterMeetingRecords,
  isKnowledgeBaseEmpty,
  selectObjections,
  selectStuckQuestions,
} from '../selectors';
import type {
  BusinessInsight,
  BusinessInsightArea,
  ConfidenceLevel,
  Deal,
  KnowledgeBase,
  MeetingRecord,
  MeetingStage,
} from '../types';
import { formatBangkokDate, type InsightsTimeWindow } from './winloss';

export const BUSINESS_ADVISOR_MIN_SAMPLE = 3;

export interface BusinessAdvisorFilter {
  days?: InsightsTimeWindow | number;
  stage?: MeetingStage | 'all';
  query?: string;
  now?: Date;
}

export interface BusinessQuoteDetail {
  text: string;
  recordId: string;
  dealId: string;
  company: string;
  stage: MeetingStage;
  recordedAt: string;
  recordedAtBangkok: string;
}

export interface EnrichedBusinessInsight extends BusinessInsight {
  quoteDetails: BusinessQuoteDetail[];
}

export interface BusinessPillarSlot {
  cards: EnrichedBusinessInsight[];
  count: number;
  insufficient: boolean;
}

export type BusinessAdvisorOutput = Record<
  BusinessInsightArea,
  BusinessPillarSlot
>;

export const BUSINESS_PILLAR_META: Record<
  BusinessInsightArea,
  {
    area: BusinessInsightArea;
    titleEn: string;
    titleTh: string;
    signalHint: string;
  }
> = {
  product: {
    area: 'product',
    titleEn: 'Product',
    titleTh: 'สินค้าและฟีเจอร์',
    signalHint: 'ข้อโต้แย้งด้านฟีเจอร์/สเปก + คำถามที่เซลส์ติดในห้องประชุม',
  },
  service: {
    area: 'service',
    titleEn: 'Service',
    titleTh: 'บริการและ Onboarding',
    signalHint: 'ความน่าเชื่อถือ การโอนย้ายข้อมูล การดูแลหลังขาย และจังหวะขึ้นระบบ',
  },
  pricing: {
    area: 'pricing',
    titleEn: 'Pricing',
    titleTh: 'ราคาและเงื่อนไขชำระเงิน',
    signalHint: 'ข้อโต้แย้งราคา การเทียบคู่แข่ง ส่วนลดใบเสนอราคา และเครดิตเทอม',
  },
  promotion: {
    area: 'promotion',
    titleEn: 'Promotion',
    titleTh: 'โปรโมชันและตัวเร่งปิดดีล',
    signalHint: 'จังหวะงบประมาณ สิทธิ์ทดลอง Sandbox ของแถมปิดดีล และดีลค้างติดตาม',
  },
};

interface SignalMatch {
  record: MeetingRecord;
  quoteText: string;
}

function computeTrend(
  records: MeetingRecord[],
  nowMs: number
): 'up' | 'stable' | 'down' {
  if (records.length < 2) return 'stable';
  const sevenDaysMs = 5 * 86_400_000;
  let recent = 0;
  let older = 0;
  for (const rec of records) {
    const ms = Date.parse(rec.recordedAt);
    if (!Number.isNaN(ms) && nowMs - ms <= sevenDaysMs) {
      recent += 1;
    } else {
      older += 1;
    }
  }
  if (recent > older) return 'up';
  if (recent < older) return 'down';
  return 'stable';
}

function computeConfidence(count: number, kbEmpty: boolean): ConfidenceLevel {
  if (count >= 5 && !kbEmpty) return 'high';
  if (count >= 4) return 'high';
  if (count >= 3) return 'medium';
  return 'low';
}

function dedupeSignalsByRecord(signals: SignalMatch[]): SignalMatch[] {
  const byRecord = new Map<string, SignalMatch>();
  for (const sig of signals) {
    if (!byRecord.has(sig.record.id)) {
      byRecord.set(sig.record.id, sig);
    }
  }
  return Array.from(byRecord.values()).sort(
    (a, b) => Date.parse(b.record.recordedAt) - Date.parse(a.record.recordedAt)
  );
}

function buildQuotes(
  signals: SignalMatch[],
  dealMap: Map<string, Deal>,
  maxQuotes = 2
): {
  quotes: Array<{ text: string; recordId: string }>;
  quoteDetails: BusinessQuoteDetail[];
} {
  const picked = signals.slice(0, maxQuotes);
  const quoteDetails: BusinessQuoteDetail[] = picked.map((item) => {
    const deal = dealMap.get(item.record.dealId);
    return {
      text: item.quoteText,
      recordId: item.record.id,
      dealId: item.record.dealId,
      company: deal?.company ?? `ดีล ${item.record.dealId}`,
      stage: item.record.stage,
      recordedAt: item.record.recordedAt,
      recordedAtBangkok: formatBangkokDate(item.record.recordedAt),
    };
  });

  return {
    quotes: quoteDetails.map((q) => ({ text: q.text, recordId: q.recordId })),
    quoteDetails,
  };
}

export function filterRecordsForAdvisor(
  meetingRecords: MeetingRecord[],
  deals: Deal[],
  filter: BusinessAdvisorFilter = {}
): MeetingRecord[] {
  // First apply time window and stage via Phase 0 selector
  const stageAndTimeFiltered = filterMeetingRecords(meetingRecords, {
    days: filter.days,
    stage: filter.stage,
    now: filter.now,
  });

  const q = filter.query?.trim().toLowerCase() ?? '';
  if (!q) return stageAndTimeFiltered;

  const dealMap = new Map(deals.map((d) => [d.id, d]));
  const baseIdMatch = new Set(
    filterMeetingRecords(stageAndTimeFiltered, {
      query: q,
      now: filter.now,
    }).map((r) => r.id)
  );

  return stageAndTimeFiltered.filter((rec) => {
    if (baseIdMatch.has(rec.id)) return true;
    const deal = dealMap.get(rec.dealId);
    if (!deal) return false;
    const dealHaystack = [
      deal.company,
      deal.owner,
      deal.source,
      deal.contactRole,
    ]
      .join(' ')
      .toLowerCase();
    return dealHaystack.includes(q);
  });
}

export function generateBusinessInsights(params: {
  meetingRecords: MeetingRecord[];
  deals: Deal[];
  knowledge: KnowledgeBase;
  filter?: BusinessAdvisorFilter;
}): BusinessAdvisorOutput {
  const { meetingRecords, deals, knowledge, filter = {} } = params;
  const nowMs =
    filter.now instanceof Date && !Number.isNaN(filter.now.getTime())
      ? filter.now.getTime()
      : Date.now();

  const filteredRecords = filterRecordsForAdvisor(
    meetingRecords,
    deals,
    filter
  );
  const totalFiltered = filteredRecords.length;
  const globalInsufficient = totalFiltered < BUSINESS_ADVISOR_MIN_SAMPLE;
  const kbEmpty = isKnowledgeBaseEmpty(knowledge);

  const dealMap = new Map<string, Deal>(deals.map((d) => [d.id, d]));
  const recordMap = new Map<string, MeetingRecord>(
    filteredRecords.map((r) => [r.id, r])
  );

  // Pull real A4 Hub signals exclusively through Phase 0 selectors
  const productObjections = selectObjections(filteredRecords, 'product');
  const trustObjections = selectObjections(filteredRecords, 'trust');
  const timingObjections = selectObjections(filteredRecords, 'timing');
  const priceObjections = selectObjections(filteredRecords, 'price');
  const competitorObjections = selectObjections(filteredRecords, 'competitor');
  const allStuckQuestions = selectStuckQuestions(filteredRecords, {
    unansweredOnly: false,
  });
  const unansweredStuck = selectStuckQuestions(filteredRecords, {
    unansweredOnly: true,
  });

  // ---------------------------------------------------------------------------
  // 1. PRODUCT PILLAR ('product' objections + stuckQuestions + feature gaps)
  // ---------------------------------------------------------------------------
  const productSignalsRaw: SignalMatch[] = [];
  for (const obj of productObjections) {
    const rec = recordMap.get(obj.recordId);
    if (rec) productSignalsRaw.push({ record: rec, quoteText: obj.text });
  }
  for (const sq of allStuckQuestions) {
    const rec = recordMap.get(sq.recordId);
    if (rec) {
      productSignalsRaw.push({
        record: rec,
        quoteText: `คำถามที่ติดในประชุม: "${sq.question}"`,
      });
    }
  }
  for (const comp of competitorObjections) {
    if (
      /รายงาน|ฟีเจอร์|สเปก|เชื่อม|แพ็กเกจ|ระบบ|report|feature|api|erp/i.test(
        comp.text
      )
    ) {
      const rec = recordMap.get(comp.recordId);
      if (rec) productSignalsRaw.push({ record: rec, quoteText: comp.text });
    }
  }

  const productSignals = dedupeSignalsByRecord(productSignalsRaw);
  const productCount = productSignals.length;
  const productInsufficient =
    globalInsufficient || productCount < BUSINESS_ADVISOR_MIN_SAMPLE;

  const productCards: EnrichedBusinessInsight[] = [];
  if (!productInsufficient) {
    // Primary Product Card: Technical/Integration & Stuck Questions
    const stuckRecordSignals = dedupeSignalsByRecord(
      allStuckQuestions
        .map((sq) => {
          const rec = recordMap.get(sq.recordId);
          return rec
            ? {
                record: rec,
                quoteText: `${sq.answered ? 'คำถามสเปก' : 'คำถามค้างตอบ'}: ${sq.question}`,
              }
            : null;
        })
        .filter((x): x is SignalMatch => Boolean(x))
    );

    if (stuckRecordSignals.length >= BUSINESS_ADVISOR_MIN_SAMPLE) {
      const { quotes, quoteDetails } = buildQuotes(stuckRecordSignals, dealMap);
      const unansweredNum = unansweredStuck.length;
      productCards.push({
        id: 'ins-product-stuck-integration',
        area: 'product',
        finding: `ลูกค้าสอบถามเชิงลึกเรื่องการเชื่อมต่อระบบเดิม ความเสถียรออฟไลน์ และความปลอดภัยข้อมูลใน ${stuckRecordSignals.length} การประชุม (ยังค้างคำตอบมาตรฐาน ${unansweredNum} ข้อ)`,
        evidenceCount: stuckRecordSignals.length,
        recordIds: stuckRecordSignals.map((s) => s.record.id),
        quotes,
        quoteDetails,
        trend: computeTrend(
          stuckRecordSignals.map((s) => s.record),
          nowMs
        ),
        action: kbEmpty
          ? 'เพิ่มเอกสารสเปกการเชื่อมต่อ ERP/HIS, Offline Mode และ PDPA ลงในคลังข้อมูลสินค้า (KB) เพื่อให้ A3 และ A9 นำไปสร้างคำตอบมาตรฐานให้ทีมขาย'
          : `อัปเดตเอกสาร FAQ สเปกเทคนิคในคลัง KB (ปัจจุบันมี ${knowledge.productFiles.length} ไฟล์) และส่งเข้าแบบทดสอบ A9 Quiz ให้ทีมขายตอบได้แม่นยำก่อนเข้าห้องประชุม`,
        confidence: computeConfidence(stuckRecordSignals.length, kbEmpty),
      });
    }

    // Secondary or Fallback Consolidated Product Card: Usability & Domain Fit
    const uxSignals = dedupeSignalsByRecord([
      ...productObjections
        .map((o) => {
          const rec = recordMap.get(o.recordId);
          return rec ? { record: rec, quoteText: o.text } : null;
        })
        .filter((x): x is SignalMatch => Boolean(x)),
      ...competitorObjections
        .map((o) => {
          const rec = recordMap.get(o.recordId);
          return rec ? { record: rec, quoteText: o.text } : null;
        })
        .filter((x): x is SignalMatch => Boolean(x)),
    ]);

    if (uxSignals.length >= BUSINESS_ADVISOR_MIN_SAMPLE) {
      const { quotes, quoteDetails } = buildQuotes(uxSignals, dealMap);
      productCards.push({
        id: 'ins-product-domain-usability',
        area: 'product',
        finding: `ทีมหน้างานและผู้ตัดสินใจใน ${uxSignals.length} การประชุมกังวลเรื่องความง่ายของหน้าจอภาษาไทยและรายงานเฉพาะกลุ่มธุรกิจเทียบกับคู่แข่ง`,
        evidenceCount: uxSignals.length,
        recordIds: uxSignals.map((s) => s.record.id),
        quotes,
        quoteDetails,
        trend: computeTrend(
          uxSignals.map((s) => s.record),
          nowMs
        ),
        action:
          'เตรียมชุด Demo หน้าจอภาษาไทย 15 นาทีพร้อมตัวอย่างรายงานแยกสายธุรกิจ เพื่อลดความกังวลด้านการใช้งานยากตั้งแต่รอบ First Meeting',
        confidence: computeConfidence(uxSignals.length, kbEmpty),
      });
    } else if (productCards.length === 0) {
      const { quotes, quoteDetails } = buildQuotes(productSignals, dealMap);
      productCards.push({
        id: 'ins-product-consolidated',
        area: 'product',
        finding: `พบข้อกังวลด้านความพร้อมของฟีเจอร์และคำถามสเปกสินค้าที่ต้องการคำยืนยันชัดเจนใน ${productCount} การประชุม`,
        evidenceCount: productCount,
        recordIds: productSignals.map((s) => s.record.id),
        quotes,
        quoteDetails,
        trend: computeTrend(
          productSignals.map((s) => s.record),
          nowMs
        ),
        action:
          'รวบรวมคำถามสเปกที่พบบ่อยจัดทำเป็นใบสรุป 1 หน้าในคลัง KB และซ้อมตอบผ่าน A9 Product Quiz',
        confidence: computeConfidence(productCount, kbEmpty),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. SERVICE PILLAR ('trust' + 'timing' objections & onboarding/support pains)
  // ---------------------------------------------------------------------------
  const serviceSignalsRaw: SignalMatch[] = [];
  for (const obj of [...trustObjections, ...timingObjections]) {
    const rec = recordMap.get(obj.recordId);
    if (rec) serviceSignalsRaw.push({ record: rec, quoteText: obj.text });
  }
  for (const rec of filteredRecords) {
    const onboardingPain = rec.mom.painPoints.find((p) =>
      /ย้ายข้อมูล|โอนข้อมูล|แอดมิน|ลาออก|คีย์ข้อมูล|ส่งมอบ|สาขา|อบรม/i.test(p)
    );
    if (onboardingPain) {
      serviceSignalsRaw.push({ record: rec, quoteText: onboardingPain });
    } else if (
      /onboarding|sla|workshop|support|โอนข้อมูล|คู่มือ/i.test(rec.mom.summary)
    ) {
      serviceSignalsRaw.push({ record: rec, quoteText: rec.mom.summary });
    }
  }

  const serviceSignals = dedupeSignalsByRecord(serviceSignalsRaw);
  const serviceCount = serviceSignals.length;
  const serviceInsufficient =
    globalInsufficient || serviceCount < BUSINESS_ADVISOR_MIN_SAMPLE;

  const serviceCards: EnrichedBusinessInsight[] = [];
  if (!serviceInsufficient) {
    const { quotes, quoteDetails } = buildQuotes(serviceSignals, dealMap);
    const caseCount = knowledge.caseStudies?.length ?? 0;
    serviceCards.push({
      id: 'ins-service-onboarding-sla',
      area: 'service',
      finding: `ลูกค้าใน ${serviceCount} การประชุมต้องการความมั่นใจเรื่องการโอนข้อมูลเดิม การดูแลทีมหน้างานช่วงเปลี่ยนผ่าน และเคสอ้างอิงในกลุ่มธุรกิจใกล้เคียง`,
      evidenceCount: serviceCount,
      recordIds: serviceSignals.map((s) => s.record.id),
      quotes,
      quoteDetails,
      trend: computeTrend(
        serviceSignals.map((s) => s.record),
        nowMs
      ),
      action:
        caseCount > 0
          ? `ชูแผน Assisted Onboarding 14 วัน (ทีม CS โอนไฟล์เดิมใน 48 ชม.) คู่กับ Case Study ในคลัง KB (${caseCount} เคส) ทุกครั้งก่อนส่งใบเสนอราคา`
          : 'กำหนดมาตรฐาน SLA Onboarding 14 วันแบบประกบคู่ และเพิ่ม Case Study ลูกค้าที่ใช้จริงลงในคลัง KB เพื่อสร้างความเชื่อมั่น',
      confidence: computeConfidence(serviceCount, kbEmpty),
    });
  }

  // ---------------------------------------------------------------------------
  // 3. PRICING PILLAR ('price' + 'competitor' objections & quote discounts)
  // ---------------------------------------------------------------------------
  const pricingSignalsRaw: SignalMatch[] = [];
  for (const obj of [...priceObjections, ...competitorObjections]) {
    const rec = recordMap.get(obj.recordId);
    if (rec) pricingSignalsRaw.push({ record: rec, quoteText: obj.text });
  }
  for (const rec of filteredRecords) {
    const deal = dealMap.get(rec.dealId);
    if (deal?.discountPct && deal.discountPct > 0) {
      pricingSignalsRaw.push({
        record: rec,
        quoteText: `เจรจาส่วนลดใบเสนอราคา ${deal.discountPct}% (${rec.mom.summary.slice(0, 90)})`,
      });
    }
  }

  const pricingSignals = dedupeSignalsByRecord(pricingSignalsRaw);
  const pricingCount = pricingSignals.length;
  const pricingInsufficient =
    globalInsufficient || pricingCount < BUSINESS_ADVISOR_MIN_SAMPLE;

  const pricingCards: EnrichedBusinessInsight[] = [];
  if (!pricingInsufficient) {
    const { quotes, quoteDetails } = buildQuotes(pricingSignals, dealMap);
    pricingCards.push({
      id: 'ins-pricing-roi-credit-terms',
      area: 'pricing',
      finding: `ผู้ตัดสินใจและฝ่ายจัดซื้อใน ${pricingCount} การประชุมเปรียบเทียบงบรายปีกับเครื่องมือเดิม/ค่าจ้างแอดมิน และต่อรองขอส่วนลด 15% หรือเครดิตเทอม 60 วัน`,
      evidenceCount: pricingCount,
      recordIds: pricingSignals.map((s) => s.record.id),
      quotes,
      quoteDetails,
      trend: computeTrend(
        pricingSignals.map((s) => s.record),
        nowMs
      ),
      action:
        'แนบตารางคำนวณจุดคุ้มทุน (กู้ดีลหลุด 1 เคสต่อเดือนคืนทุนทั้งปี) และใช้เงื่อนไขแลกเปลี่ยนเครดิตเทอม 45 วันคู่กับ Workshop แทนการลดราคาต่ำกว่า Floor',
      confidence: computeConfidence(pricingCount, kbEmpty),
    });
  }

  // ---------------------------------------------------------------------------
  // 4. PROMOTION PILLAR ('price' + 'timing' + stalled/overdue/lost deal patterns)
  // ---------------------------------------------------------------------------
  const promoSignalsRaw: SignalMatch[] = [];
  for (const obj of [...timingObjections, ...priceObjections]) {
    const rec = recordMap.get(obj.recordId);
    if (rec) promoSignalsRaw.push({ record: rec, quoteText: obj.text });
  }
  for (const comp of competitorObjections) {
    if (/โปร|ลด|แถม|ส่วนลด|%|เปิดใหม่/i.test(comp.text)) {
      const rec = recordMap.get(comp.recordId);
      if (rec) promoSignalsRaw.push({ record: rec, quoteText: comp.text });
    }
  }
  for (const rec of filteredRecords) {
    const deal = dealMap.get(rec.dealId);
    if (deal && (deal.isOverdue || deal.stage === 'lost')) {
      promoSignalsRaw.push({
        record: rec,
        quoteText:
          rec.objections[0]?.text ||
          `ดีลชะลอการตัดสินใจ: ${rec.mom.summary.slice(0, 100)}`,
      });
    }
  }

  const promoSignals = dedupeSignalsByRecord(promoSignalsRaw);
  const promoCount = promoSignals.length;
  const promoInsufficient =
    globalInsufficient || promoCount < BUSINESS_ADVISOR_MIN_SAMPLE;

  const promoCards: EnrichedBusinessInsight[] = [];
  if (!promoInsufficient) {
    const { quotes, quoteDetails } = buildQuotes(promoSignals, dealMap);
    promoCards.push({
      id: 'ins-promotion-sandbox-accelerator',
      area: 'promotion',
      finding: `ดีลใน ${promoCount} การประชุมชะลอการปิดจากรอบงบประมาณหรือโปรลดราคาของคู่แข่ง แต่ตอบสนองเชิงบวกต่อสิทธิ์ทดลอง Sandbox และโบนัสบริการเสริม`,
      evidenceCount: promoCount,
      recordIds: promoSignals.map((s) => s.record.id),
      quotes,
      quoteDetails,
      trend: computeTrend(
        promoSignals.map((s) => s.record),
        nowMs
      ),
      action:
        'จัดแคมเปญ Sandbox ทดลองใช้งาน 7 วันเพื่อเก็บตัวเลขจริงไปขออนุมัติงบไตรมาสถัดไป และใช้โปรแถมสิทธิ์อบรมทีม/ฟีเจอร์เสริมสำหรับดีลที่ยืนยัน PO ภายในกำหนด',
      confidence: computeConfidence(promoCount, kbEmpty),
    });
  }

  return {
    product: {
      cards: productCards,
      count: productCount,
      insufficient: productInsufficient,
    },
    service: {
      cards: serviceCards,
      count: serviceCount,
      insufficient: serviceInsufficient,
    },
    pricing: {
      cards: pricingCards,
      count: pricingCount,
      insufficient: pricingInsufficient,
    },
    promotion: {
      cards: promoCards,
      count: promoCount,
      insufficient: promoInsufficient,
    },
  };
}
