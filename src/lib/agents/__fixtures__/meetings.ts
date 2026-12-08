import { localTodayIsoDate } from '../../formatters';
import { INITIAL_DEALS, TEAM_REPS } from '../../mock-data';
import {
  buildDefaultCoachingPlan,
  buildInitialCoachingPlans,
  buildInitialDealOutcomes,
  buildInitialMeetingRecords,
} from '../../seedMeetings';
import type {
  CaseStudy,
  CoachingPlan,
  Deal,
  DealOutcome,
  KnowledgeBase,
  MeetingRecord,
  ProductFile,
  TeamRep,
} from '../../types';

export interface AgentsHubFixture {
  now: Date;
  deals: Deal[];
  reps: TeamRep[];
  meetingRecords: MeetingRecord[];
  outcomes: DealOutcome[];
  coachingPlans: CoachingPlan[];
  knowledge: KnowledgeBase;
}

function offsetIso(daysAgo: number, baseDate: Date): string {
  return new Date(baseDate.getTime() - daysAgo * 86_400_000).toISOString();
}

function buildRelativeDeals(baseDate: Date): Deal[] {
  return INITIAL_DEALS.map((deal, idx) => ({
    ...deal,
    lastContactDate: localTodayIsoDate(-(idx + 1), baseDate),
    nextFollowUpDate: localTodayIsoDate(idx % 3 === 0 ? -2 : idx + 2, baseDate),
    createdAt: offsetIso(20 + idx * 2, baseDate),
    updatedAt: offsetIso(idx + 1, baseDate),
    activities: (deal.activities ?? []).map((act, actIdx) => ({
      ...act,
      at: offsetIso(idx + actIdx + 1, baseDate),
    })),
  }));
}

export function buildSampleKnowledgeBase(baseDate: Date = new Date()): KnowledgeBase {
  const safeBase =
    baseDate instanceof Date && !Number.isNaN(baseDate.getTime())
      ? baseDate
      : new Date();

  const productFiles: ProductFile[] = [
    {
      id: 'pf-fixture-01',
      name: 'คู่มือการเชื่อมต่อ ERP & Data Security Spec.md',
      text: [
        'รองรับการส่งออก CSV/JSON มาตรฐานสำหรับนำเข้า SAP B1, Express และระบบบัญชีไทยภายใน 1 คลิก',
        'ระบบ Offline Draft Queue เก็บข้อมูลชั่วคราวในเบราว์เซอร์เมื่ออินเทอร์เน็ตสาขาหลุด และซิงก์ต่อได้ทันทีโดยข้อมูลไม่สูญหาย',
        'ข้อมูลเสียงและสรุปประชุมจัดเก็บตามมาตรฐาน PDPA พร้อมสิทธิ์ลบข้อมูลทั้งหมดและแจ้งเตือนความยินยอมก่อนบันทึก',
      ].join('\n'),
      addedAt: offsetIso(5, safeBase),
    },
    {
      id: 'pf-fixture-02',
      name: 'ตารางเปรียบเทียบแพ็กเกจ Pro Team & SLA Onboarding.txt',
      text: [
        'แผน Assisted Onboarding 14 วัน: ทีม Customer Success นำเข้าไฟล์ Excel เดิมให้ครบภายใน 48 ชั่วโมงโดยไม่กระทบงานหน้าบ้าน',
        'นโยบายราคา: งดลดราคาเกิน 10% แต่สามารถอนุมัติเครดิตเทอม 45 วัน พร้อมแถม Workshop อบรมทีมขาย 2 วัน',
      ].join('\n'),
      addedAt: offsetIso(3, safeBase),
    },
  ];

  const caseStudies: CaseStudy[] = [
    {
      id: 'cs-fixture-01',
      customer: 'กลุ่มธุรกิจขนส่งสินค้าควบคุมอุณหภูมิ (ทีมขาย 20 คน)',
      industry: 'โลจิสติกส์และซัพพลายเชน',
      problem: 'เซลส์ภาคสนามบันทึกข้อมูลแยกใน Excel ทำให้สรุปยอดไม่ทันประชุมวันจันทร์',
      solution: 'ใช้ระบบอัดเสียงสรุปหลังจบสาย 15 วินาที (A4 Hub) เชื่อมต่อ Auto-CRM (A5)',
      result: 'ทีมใช้งานจริงครบ 100% ในสัปดาห์แรก ลดเวลาทำรายงานลง 6 ชั่วโมงต่อคนต่อสัปดาห์',
      productIds: ['onboarding-cs', 'pro-team'],
    },
    {
      id: 'cs-fixture-02',
      customer: 'คลินิกเวชกรรมความงาม 3 สาขาในหัวเมืองใหญ่',
      industry: 'คลินิกความงามและสุขภาพ',
      problem: 'แอดมินตอบแชทช่วงค่ำไม่ทันและฐานข้อมูลแยกสาขาทำให้ยิงแอดซ้ำซ้อน',
      solution: 'รวมศูนย์ข้อมูลลูกค้าทุกสาขาและตั้งระบบแจ้งเตือนติดตามเคสความสนใจสูงอัตโนมัติ',
      result: 'กู้เคสตกหล่นช่วงค่ำกลับมาได้เฉลี่ย 4 เคสต่อเดือน คืนทุนค่าซอฟต์แวร์ทั้งปีในเดือนแรก',
      productIds: ['clinic-sync', 'case-clinic'],
    },
  ];

  return {
    websiteUrl: 'https://crystalsalesos.example.com',
    fanpageUrl: 'https://facebook.com/crystalsalesos',
    productFiles,
    caseStudies,
  };
}

/**
 * Full demo/test scenario wrapping Phase 0 seed records (n >= 5 meetings, 6 outcomes: 3 won + 3 lost).
 */
export function createFullHubFixture(now: Date = new Date()): AgentsHubFixture {
  const safeNow =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const deals = buildRelativeDeals(safeNow);
  const meetingRecords = buildInitialMeetingRecords(safeNow);
  const outcomes = buildInitialDealOutcomes(safeNow);
  const coachingPlans = buildInitialCoachingPlans(
    meetingRecords,
    safeNow.toISOString()
  );
  const knowledge = buildSampleKnowledgeBase(safeNow);

  return {
    now: safeNow,
    deals,
    reps: [...TEAM_REPS],
    meetingRecords,
    outcomes,
    coachingPlans,
    knowledge,
  };
}

/**
 * Narrow-filter edge fixture (< 3 records and < 3 outcomes) for testing n < 3 honesty guards in A6 & A8.
 */
export function createNarrowEdgeFixture(
  now: Date = new Date()
): AgentsHubFixture {
  const full = createFullHubFixture(now);
  const narrowRecords = full.meetingRecords.slice(0, 2);
  const narrowOutcomes = [
    full.outcomes.find((o) => o.result === 'won') ?? full.outcomes[0],
    full.outcomes.find((o) => o.result === 'lost') ?? full.outcomes[3],
  ].filter((item): item is DealOutcome => Boolean(item));

  const coachingPlans = TEAM_REPS.map((rep) =>
    buildDefaultCoachingPlan(rep.id, narrowRecords, full.now.toISOString())
  );

  return {
    ...full,
    meetingRecords: narrowRecords,
    outcomes: narrowOutcomes,
    coachingPlans,
  };
}

/**
 * Empty hub fixture (0 meetings, 0 outcomes, empty Knowledge Base) for zero-state verification.
 */
export function createEmptyHubFixture(now: Date = new Date()): AgentsHubFixture {
  const safeNow =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  return {
    now: safeNow,
    deals: buildRelativeDeals(safeNow).map((d) =>
      d.stage === 'won' || d.stage === 'lost' ? { ...d, stage: 'discovery' } : d
    ),
    reps: [...TEAM_REPS],
    meetingRecords: [],
    outcomes: [],
    coachingPlans: [],
    knowledge: {
      websiteUrl: '',
      fanpageUrl: '',
      productFiles: [],
      caseStudies: [],
    },
  };
}

/**
 * PDPA stress-test fixture embedding company names, honorific personal names, phone numbers, and emails
 * inside A4 objections and MoM summaries to verify 100% A10 anonymization.
 */
export function createPdpaSensitiveFixture(
  now: Date = new Date()
): AgentsHubFixture {
  const full = createFullHubFixture(now);
  const extraRecord: MeetingRecord = {
    id: 'rec-pdpa-edge-01',
    dealId: 'deal-02',
    repId: 'rep-praew',
    stage: 'proposal',
    recordedAt: offsetIso(1, full.now),
    durationMin: 31,
    mom: {
      summary:
        'ประชุมร่วมกับ พญ.ณัฐธิดา สุขเจริญ และ คุณกิตติพงษ์ วัฒนา ที่ ออราเคิล เอสเธติก คลินิก (สาขาทองหล่อ) และ บริษัท สยามโลจิสติกส์ กรุ๊ป จำกัด',
      painPoints: [
        'พญ.ณัฐธิดา สุขเจริญ กังวลว่าทีมแอดมินของ ออราเคิล เอสเธติก คลินิก จะคีย์ข้อมูลซ้ำซ้อน',
      ],
      budget: '320,000 บาท/ปี',
      decisionMakers: ['พญ.ณัฐธิดา สุขเจริญ', 'นพ.ธีรภัทร วงศ์สวัสดิ์'],
      nextSteps: ['ส่งใบเสนอราคาไปที่ dr.nat@oracleclinic.th โทร 089-771-2340'],
    },
    objections: [
      {
        text: 'พญ.ณัฐธิดา สุขเจริญ จาก ออราเคิล เอสเธติก คลินิก (สาขาทองหล่อ) และ บริษัท ไทยฟู้ดส์ พาร์ทเนอร์ จำกัด แจ้งว่าราคาสูงกว่าเจ้าเดิม 25% ติดต่อ 089-771-2340',
        category: 'price',
        productId: 'pro-team',
      },
    ],
    stuckQuestions: [
      {
        question: 'คุณวิชัย เกรียงไกร ถามว่าระบบส่งออกข้อมูลให้ บริษัท ไทยฟู้ดส์ พาร์ทเนอร์ จำกัด อัตโนมัติได้ไหม',
        productId: 'crm-export',
        answered: false,
      },
    ],
    skills: {
      discovery: 72,
      objection: 61,
      closing: 64,
      rapport: 80,
    },
  };

  return {
    ...full,
    meetingRecords: [extraRecord, ...full.meetingRecords],
  };
}
