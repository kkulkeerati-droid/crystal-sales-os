import { STAGE_LABELS, localTodayIsoDate } from './formatters';
import { INITIAL_DEALS } from './mock-data';
import type {
  CoachingPlan,
  CrmDraft,
  CrmDraftFieldChange,
  Deal,
  DealOutcome,
  DealStage,
  LeadTemp,
  MeetingRecord,
  MeetingSkillKey,
} from './types';

function daysAgoIso(days: number, baseDate: Date = new Date()): string {
  const safeBase =
    baseDate instanceof Date && !Number.isNaN(baseDate.getTime())
      ? baseDate
      : new Date();
  return new Date(safeBase.getTime() - days * 86_400_000).toISOString();
}

export function buildInitialMeetingRecords(
  now: Date = new Date()
): MeetingRecord[] {
  return [
    {
      id: 'rec-seed-01',
      dealId: 'deal-01',
      repId: 'rep-nat',
      stage: 'proposal',
      recordedAt: daysAgoIso(2, now),
      durationMin: 38,
      mom: {
        summary:
          'นำเสนอแผน Onboarding 14 วันและ SLA การโอนข้อมูลจาก Excel ให้ทีมปฏิบัติการ สยามโลจิสติกส์ พิจารณาเงื่อนไขก่อนเซ็นสัญญา',
        painPoints: [
          'ทีมขาย 18 คนบันทึกข้อมูลแยกกันใน Excel ทำให้สรุป Pipeline ไม่ทันประชุมวันจันทร์',
          'กังวลว่าการย้ายข้อมูลเดิมจะกระทบงานส่งมอบช่วงสิ้นเดือน',
        ],
        budget: '450,000 - 500,000 บาท/ปี',
        decisionMakers: ['คุณกิตติพงษ์ วัฒนา (VP of Operations)', 'หัวหน้าฝ่าย IT'],
        nextSteps: [
          'ฝ่าย IT ส่งไฟล์ตัวอย่าง Excel ภายในวันพฤหัสบดี',
          'นัด Kick-off Onboarding วันจันทร์เวลา 13:30 น.',
        ],
      },
      objections: [
        {
          text: 'กังวลเรื่องเวลา Migrate ข้อมูลจาก Excel เดิมและทีมภาคสนามไม่ยอมใช้งานจริง',
          category: 'trust',
          productId: 'onboarding-cs',
        },
        {
          text: 'ขอเทียบค่าใช้จ่ายรายปีกับการจ้างแอดมินคีย์ข้อมูลเพิ่ม 1 คน',
          category: 'price',
          productId: 'pro-team',
        },
      ],
      stuckQuestions: [
        {
          question: 'รองรับการ Export รายงานยอดขายเข้า ERP SAP B1 โดยตรงหรือไม่',
          productId: 'crm-export',
          answered: false,
        },
      ],
      skills: {
        discovery: 86,
        objection: 84,
        closing: 80,
        rapport: 88,
      },
      transcript:
        'นัท: สำหรับทีม 18 คน ทีม CS ของเราช่วยนำเข้าไฟล์ Excel เดิมให้ครบใน 48 ชั่วโมงครับ คุณกิตติพงษ์: ถ้าโอนเสร็จก่อนปิดงบและเชื่อมต่อรายงานเข้า ERP ได้จะเซ็นอนุมัติทันทีครับ',
    },
    {
      id: 'rec-seed-02',
      dealId: 'deal-02',
      repId: 'rep-praew',
      stage: 'proposal',
      recordedAt: daysAgoIso(3, now),
      durationMin: 29,
      mom: {
        summary:
          'เสนอตาราง ROI เปรียบเทียบค่าซอฟต์แวร์รายปีกับมูลค่าเคสศัลยกรรมที่หลุดช่วง 19.00-22.00 น. ให้ พญ.ณัฐธิดา พิจารณา',
        painPoints: [
          'แอดมินตอบแชทช่วงค่ำช้า ทำให้เสียเคสศัลยกรรมเฉลี่ย 3-4 เคสต่อเดือน',
          'ไม่มีระบบแจ้งเตือน Re-visit ลูกค้าเก่าที่ครบกำหนดฉีดซ้ำ',
        ],
        budget: '300,000 - 350,000 บาท/ปี',
        decisionMakers: ['พญ.ณัฐธิดา สุขเจริญ (Medical Director & Owner)'],
        nextSteps: [
          'ส่งตารางคำนวณจุดคุ้มทุน 1 เคสต่อเดือนให้คุณหมอตรวจคืนนี้',
          'นัดยืนยันแพ็กเกจและสิทธิ์แถม AI Voice Follow-up ใน 2 วัน',
        ],
      },
      objections: [
        {
          text: 'ราคาแพ็กเกจรายปีสูงกว่าเครื่องมือรวมแชทเดิมที่คลินิกจ่ายอยู่เกือบสองเท่า',
          category: 'price',
          productId: 'pro-team',
        },
        {
          text: 'คู่แข่งอีกเจ้ามีโปรลด 20% สำหรับคลินิกเปิดใหม่',
          category: 'competitor',
          productId: 'pro-team',
        },
      ],
      stuckQuestions: [
        {
          question: 'ระบบรองรับการซิงก์คิวนัดหมอเข้ากับโปรแกรม HIS คลินิกได้ไหม',
          productId: 'clinic-sync',
          answered: false,
        },
      ],
      skills: {
        discovery: 78,
        objection: 70,
        closing: 72,
        rapport: 85,
      },
      transcript:
        'พญ.ณัฐธิดา: ราคาสูงกว่าแชทเดิมที่ใช้อยู่พอสมควรนะคะ แพรว: ถ้ากู้เคสศัลยกรรมช่วงค่ำได้เพิ่มแค่เดือนละ 1 เคส มูลค่า 45,000 บาท ก็คุ้มค่าซอฟต์แวร์ทั้งปีแล้วค่ะ',
    },
    {
      id: 'rec-seed-03',
      dealId: 'deal-03',
      repId: 'rep-boss',
      stage: 'proposal',
      recordedAt: daysAgoIso(5, now),
      durationMin: 44,
      mom: {
        summary:
          'ประชุมเจรจารอบจัดซื้อ ไทยฟู้ดส์ พาร์ทเนอร์ ฝ่ายจัดซื้อขอส่วนลด 15% และเครดิตเทอม 60 วัน ทางทีมเสนอแถม Workshop 2 วันแทนการลดราคา',
        painPoints: [
          'ดีล OEM มูลค่าสูงหลุดเพราะติดตามใบเสนอราคาไม่ต่อเนื่อง',
          'บอร์ดต้องการรายงานยอดขายแยกตามสายการผลิตทุกวันจันทร์',
        ],
        budget: '580,000 - 650,000 บาท/ปี',
        decisionMakers: ['คุณวิชัย เกรียงไกร (MD)', 'ผู้จัดการฝ่ายจัดซื้อ'],
        nextSteps: [
          'ส่งข้อเสนอเครดิตเทอม 45 วันพร้อม Workshop อบรมทีมขาย 2 วัน',
          'ติดตามผลอนุมัติ PO ภายในวันศุกร์นี้',
        ],
      },
      objections: [
        {
          text: 'ฝ่ายจัดซื้อขอส่วนลดเพิ่ม 15% และเครดิตเทอม 60 วันตามมาตรฐานโรงงาน',
          category: 'price',
          productId: 'enterprise',
        },
        {
          text: 'คู่แข่งระดับ Global เสนอรายงานแยกสายการผลิตมาในแพ็กเกจเริ่มต้น',
          category: 'competitor',
          productId: 'custom-report',
        },
      ],
      stuckQuestions: [
        {
          question: 'เงื่อนไข PDPA และการเก็บเสียงบันทึกการประชุมบน Cloud อยู่ในภูมิภาคใด',
          productId: 'security-pdpa',
          answered: false,
        },
      ],
      skills: {
        discovery: 76,
        objection: 64,
        closing: 66,
        rapport: 72,
      },
      transcript:
        'ฝ่ายจัดซื้อ: ถ้าลด 15% และให้เครดิต 60 วันไม่ได้ ต้องนำเข้าบอร์ดอีกรอบค่ะ บอส: เราคงราคาเพื่อรักษา Dedicated Support แต่เพิ่ม Workshop ทีม 20 คนและเครดิต 45 วันให้ครับ',
    },
    {
      id: 'rec-seed-04',
      dealId: 'deal-04',
      repId: 'rep-nat',
      stage: 'first',
      recordedAt: daysAgoIso(6, now),
      durationMin: 25,
      mom: {
        summary:
          'ประชุมสำรวจความต้องการ (First Meeting) กับ Head of Sales เน็กซ์เจน ออโต้พาร์ท พบปัญหาเซลส์ลาออกแล้วประวัติลูกค้าหาย และเตรียมรับทีมใหม่ 6 คนในไตรมาสหน้า',
        painPoints: [
          'ข้อมูลดีลเลอร์ค้างอยู่ในแชทส่วนตัว เมื่อเซลส์ลาออกลูกค้าหายตาม',
          'หัวหน้าทีมไม่มีเวลาซ้อมรับมือข้อโต้แย้งให้เซลส์ใหม่ทีละคน',
        ],
        budget: 'อยู่ระหว่างตั้งงบ Q1 (ประมาณ 240,000 บาท)',
        decisionMakers: ['คุณสุภาพร มณีรัตน์ (Head of Sales)', 'HR Director'],
        nextSteps: [
          'เปิด Sandbox ทดลองใช้งาน Role-Play Studio 7 วัน',
          'นัดสาธิตให้ทีม HR ร่วมดูในสัปดาห์หน้า',
        ],
      },
      objections: [
        {
          text: 'งบประมาณปีนี้ปิดไปแล้ว ขอดูช่วงไตรมาสหน้าก่อนยังไม่รีบตัดสินใจเดือนนี้',
          category: 'timing',
          productId: 'roleplay-studio',
        },
        {
          text: 'ยังไม่แน่ใจว่า AI Role-Play รองรับศัพท์เฉพาะกลุ่มอะไหล่รถยนต์ไทยได้ดีแค่ไหน',
          category: 'product',
          productId: 'roleplay-studio',
        },
      ],
      stuckQuestions: [
        {
          question: 'สามารถอัปโหลดคู่มือสินค้าอะไหล่รถยนต์เพื่อสร้างโจทย์ซ้อมเฉพาะแบรนด์ได้หรือไม่',
          productId: 'kb-training',
          answered: true,
        },
      ],
      skills: {
        discovery: 84,
        objection: 79,
        closing: 77,
        rapport: 82,
      },
      transcript:
        'คุณสุภาพร: ปีนี้ใช้งบหมดแล้วค่ะ รอ Q1 ค่อยคุยกัน นัท: เริ่มทดลอง Sandbox 7 วันตอนนี้ได้เลยครับ จะได้มีผลคะแนนทีมไปประกอบการอนุมัติงบ Q1 ครับ',
    },
    {
      id: 'rec-seed-05',
      dealId: 'deal-05',
      repId: 'rep-min',
      stage: 'first',
      recordedAt: daysAgoIso(8, now),
      durationMin: 22,
      mom: {
        summary:
          'คุยสำรวจความต้องการเบื้องต้นกับผู้จัดการคลินิก บิวตี้ เวลเนส เชียงใหม่ มี 2 สาขาและต้องการรวมฐานข้อมูลลูกค้าส่งยิงแอด Retargeting',
        painPoints: [
          'ฐานข้อมูลลูกค้าแยกกัน 2 สาขา ทำให้ยิงโปรโมชั่นซ้ำซ้อน',
          'แอดมินไม่คุ้นเคยกับซอฟต์แวร์ภาษาอังกฤษ กลัวใช้งานไม่เป็น',
        ],
        budget: '150,000 - 200,000 บาท/ปี',
        decisionMakers: ['คุณปิยะนุช ใจดี (Clinic Manager)', 'เจ้าของคลินิก'],
        nextSteps: [
          'ส่งคู่มือภาษาไทยฉบับย่อให้แอดมินสาขาเชียงใหม่ทดลอง',
          'นัด Demo สั้น 15 นาทีร่วมกับเจ้าของคลินิก',
        ],
      },
      objections: [
        {
          text: 'กลัวทีมแอดมินที่สาขาใช้งานยากและเสียเวลาคีย์ข้อมูลเพิ่มทุกวัน',
          category: 'product',
          productId: 'ui-thai',
        },
        {
          text: 'อยากเห็นเคสคลินิกต่างจังหวัดที่ใช้จริงแล้วเห็นยอดลูกค้าเก่ากลับมาซื้อซ้ำ',
          category: 'trust',
          productId: 'case-clinic',
        },
      ],
      stuckQuestions: [
        {
          question: 'หากอินเทอร์เน็ตที่สาขาหลุดชั่วคราว ข้อมูลที่จดค้างไว้จะหายหรือไม่',
          productId: 'offline-storage',
          answered: false,
        },
      ],
      skills: {
        discovery: 65,
        objection: 58,
        closing: 56,
        rapport: 71,
      },
      transcript:
        'คุณปิยะนุช: น้องแอดมินไม่ถนัดโปรแกรมภาษาอังกฤษเลยค่ะ มิน: หน้าจอเป็นภาษาไทยทั้งหมดและมีปุ่มคู่มืออธิบายทุกจุดครับ เดี๋ยวส่งตัวอย่างคลินิกที่ใช้จริงให้ดูเพิ่มเติมครับ',
    },
  ];
}

export function buildInitialDealOutcomes(
  now: Date = new Date()
): DealOutcome[] {
  return [
    {
      dealId: 'deal-01',
      result: 'won',
      closedAt: daysAgoIso(4, now),
      reasons: [
        'แผน Onboarding 14 วันพร้อมทีม CS โอน Excel ฟรีลดความกังวลเรื่อง Adoption',
        'ผู้บริหารเห็นภาพ Pipeline Real-time ก่อนประชุมวันจันทร์ได้ทันที',
      ],
      evidenceRecordIds: ['rec-seed-01'],
      note: 'ยืนยันแผน Kick-off หลังทีม IT ตรวจไฟล์ตัวอย่างเรียบร้อย',
    },
    {
      dealId: 'deal-02',
      result: 'won',
      closedAt: daysAgoIso(7, now),
      reasons: [
        'ตารางคำนวณ ROI เทียบ 1 เคสศัลยกรรมต่อเดือนทำให้ตัดสินใจได้ง่าย',
        'สิทธิ์ AI Voice Follow-up ช่วยลดเคสหลุดช่วงนอกเวลาทำการ',
      ],
      evidenceRecordIds: ['rec-seed-02'],
      note: 'ปิดแพ็กเกจ Pro Team รายปี',
    },
    {
      dealId: 'deal-04',
      result: 'won',
      closedAt: daysAgoIso(11, now),
      reasons: [
        'ทดลอง Sandbox 7 วันช่วยให้ HR และหัวหน้าทีมขายเห็นผลลัพธ์ Role-Play จริง',
        'เก็บประวัติลูกค้าไว้ในศูนย์กลาง ป้องกันปัญหาข้อมูลหายเมื่อเซลส์ลาออก',
      ],
      evidenceRecordIds: ['rec-seed-04'],
      note: 'อนุมัติงบเริ่มใช้งานนำร่อง 6 ที่นั่ง',
    },
    {
      dealId: 'deal-03',
      result: 'lost',
      closedAt: daysAgoIso(6, now),
      reasons: [
        'ฝ่ายจัดซื้อติดเงื่อนไขส่วนลด 15% และเครดิตเทอม 60 วัน',
        'คู่แข่งเสนอ Custom Report แยกสายการผลิตในราคาตั้งต้นต่ำกว่า',
      ],
      evidenceRecordIds: ['rec-seed-03'],
      note: 'บันทึกไว้ติดตามซ้ำรอบทบทวนงบไตรมาสหน้า',
    },
    {
      dealId: 'deal-05',
      result: 'lost',
      closedAt: daysAgoIso(9, now),
      reasons: [
        'ขาดเคสอ้างอิงคลินิกต่างจังหวัด 2 สาขาที่ใช้จริงเพื่อยืนยันกับเจ้าของ',
        'แอดมินกังวลเรื่องเวลาเรียนรู้งานใหม่ช่วงเปิดสาขา',
      ],
      evidenceRecordIds: ['rec-seed-05'],
      note: 'รอส่ง Case Study กลุ่มคลินิกเพิ่ม',
    },
    {
      dealId: 'deal-07',
      result: 'lost',
      closedAt: daysAgoIso(14, now),
      reasons: [
        'ลูกค้ามองว่าทีม 5 คนยังเล็กและคุ้นเคยกับ LINE กลุ่มเดิม',
        'ยังไม่เห็นมูลค่าความเสียหายของดีลที่ตกหล่นในแชท',
      ],
      evidenceRecordIds: ['rec-seed-05'],
      note: 'ส่งเข้าแคมเปญ Nurture รายเดือน',
    },
  ];
}

const SKILL_COACHING_TEMPLATES: Record<
  MeetingSkillKey,
  { d30: string; d60: string; d90: string }
> = {
  discovery: {
    d30: 'ใช้ชุดคำถาม BANT + Impact ครบ 4 มิติในทุกสาย First Meeting และสรุป Pain เป็นตัวเลข',
    d60: 'ฝึกตั้งคำถามขุดต้นทุนความเสียหาย (Cost of Inaction) ก่อนเข้าสู่การนำเสนอสินค้า',
    d90: 'ทำคะแนน Discovery เฉลี่ย >= 85 ต่อเนื่อง 5 สายติดและเป็นพี่เลี้ยงให้เซลส์ใหม่',
  },
  objection: {
    d30: 'ซ้อม Role-Play ข้อโต้แย้งราคา/คู่แข่งสัปดาห์ละ 2 รอบด้วยสูตร Give-Get แทนการลดราคา',
    d60: 'นำ Case Study และตาราง ROI จากคลัง KB มาตอบข้อกังวลลูกค้าในไม่เกิน 60 วินาที',
    d90: 'ยกระดับอัตราชนะเมื่อเจอข้อโต้แย้งราคาให้เกิน 60% โดยไม่ลดราคาต่ำกว่า Floor',
  },
  closing: {
    d30: 'ปิดท้ายทุกการประชุมด้วย Next Step ที่มีวันเวลาและผู้รับผิดชอบชัดเจน (Mutual Action Plan)',
    d60: 'ฝึกสรุปความคุ้มค่าและขอคำยืนยันเงื่อนไขจัดซื้อก่อนส่งใบเสนอราคารอบสุดท้าย',
    d90: 'ลดระยะเวลาปิดดีลจาก Proposal -> Won ลง 20% และรักษาวินัยติดตามไม่ให้เกินกำหนด',
  },
  rapport: {
    d30: 'เตรียม Pre-Meeting Brief (A2) ล่วงหน้าอย่างน้อย 15 นาทีเพื่อเปิดบทสนทนาตรงบริบทลูกค้า',
    d60: 'ฝึกทวนความเข้าใจ (Active Listening) ทุกช่วงเปลี่ยนหัวข้อเพื่อให้ลูกค้ารู้สึกได้รับฟัง',
    d90: 'สร้างความเชื่อมั่นระดับผู้บริหารจนเกิดการแนะนำต่อ (Referral) อย่างน้อย 2 รายต่อไตรมาส',
  },
};

export function buildDefaultCoachingPlan(
  repId: string,
  records: MeetingRecord[],
  nowIso: string = new Date().toISOString()
): CoachingPlan {
  const repRecords = records.filter((r) => r.repId === repId);
  const skillKeys: MeetingSkillKey[] = [
    'discovery',
    'objection',
    'closing',
    'rapport',
  ];

  let focusSkills: MeetingSkillKey[] = ['objection', 'closing'];
  if (repRecords.length > 0) {
    const averages = skillKeys.map((key) => {
      const sum = repRecords.reduce((acc, r) => acc + (r.skills[key] ?? 0), 0);
      return { key, avg: sum / repRecords.length };
    });
    averages.sort((a, b) => a.avg - b.avg);
    focusSkills = averages.slice(0, 2).map((item) => item.key);
  }

  const d30 = focusSkills.map((k) => SKILL_COACHING_TEMPLATES[k].d30);
  const d60 = focusSkills.map((k) => SKILL_COACHING_TEMPLATES[k].d60);
  const d90 = focusSkills.map((k) => SKILL_COACHING_TEMPLATES[k].d90);

  return {
    repId,
    focusSkills,
    d30,
    d60,
    d90,
    basedOnRecordIds: repRecords.map((r) => r.id),
    updatedAt: nowIso,
  };
}

export function buildInitialCoachingPlans(
  records: MeetingRecord[],
  nowIso: string = new Date().toISOString()
): CoachingPlan[] {
  const repIds = ['rep-nat', 'rep-praew', 'rep-boss', 'rep-min'];
  return repIds.map((repId) => buildDefaultCoachingPlan(repId, records, nowIso));
}

export function buildCrmDraftFromRecord(
  record: MeetingRecord,
  deal?: Deal,
  nowIso: string = new Date().toISOString()
): CrmDraft {
  const suggestedStage: DealStage =
    record.stage === 'proposal' ? 'negotiation' : 'proposal';
  const avgSkill = Math.round(
    (record.skills.discovery +
      record.skills.objection +
      record.skills.closing +
      record.skills.rapport) /
      4
  );
  const suggestedTemp: LeadTemp =
    avgSkill >= 78 ? 'hot' : avgSkill >= 62 ? 'warm' : 'cold';
  const suggestedNextFollowUpDate = localTodayIsoDate(3, new Date(nowIso));
  const primaryObjection = record.objections[0]?.text || deal?.objection || '-';
  const suggestedPainPoints =
    record.mom.painPoints.length > 0
      ? record.mom.painPoints
      : deal?.painPoints ?? [];
  const suggestedNotes = record.mom.nextSteps.length
    ? `[A4 MoM] ${record.mom.summary}\nNext Steps: ${record.mom.nextSteps.join(' | ')}`
    : `[A4 MoM] ${record.mom.summary}`;

  const changes: CrmDraftFieldChange[] = [];

  if (!deal || deal.stage !== suggestedStage) {
    changes.push({
      field: 'stage',
      label: 'ขั้นดีล (Stage)',
      before: deal ? STAGE_LABELS[deal.stage] : 'ยังไม่มีข้อมูล',
      after: STAGE_LABELS[suggestedStage],
    });
  }

  if (!deal || deal.temp !== suggestedTemp) {
    changes.push({
      field: 'temp',
      label: 'ระดับความสนใจ',
      before: deal ? deal.temp.toUpperCase() : '-',
      after: suggestedTemp.toUpperCase(),
    });
  }

  changes.push({
    field: 'nextFollowUpDate',
    label: 'วันติดตามถัดไป',
    before: deal?.nextFollowUpDate || '-',
    after: suggestedNextFollowUpDate,
  });

  if (primaryObjection && primaryObjection !== deal?.objection) {
    changes.push({
      field: 'objection',
      label: 'ข้อโต้แย้งหลัก',
      before: deal?.objection || '-',
      after: primaryObjection,
    });
  }

  if (suggestedPainPoints.length > 0) {
    changes.push({
      field: 'painPoints',
      label: 'Pain Points',
      before: deal?.painPoints?.join('; ') || '-',
      after: suggestedPainPoints.join('; '),
    });
  }

  const suggestedBant = {
    budget: Boolean(record.mom.budget && record.mom.budget.trim().length > 0),
    authority: record.mom.decisionMakers.length > 0,
    need: record.mom.painPoints.length > 0,
    timeline: record.mom.nextSteps.length > 0,
  };

  return {
    id: `draft-${record.id}`,
    recordId: record.id,
    dealId: record.dealId,
    createdAt: nowIso,
    status: 'draft',
    summary: `ร่างอัปเดตจาก A4 (${record.stage === 'proposal' ? 'Proposal' : 'First Meeting'}): ${record.mom.summary.slice(0, 96)}`,
    suggestedStage,
    suggestedTemp,
    suggestedNextFollowUpDate,
    suggestedPainPoints,
    suggestedObjection: primaryObjection,
    suggestedNotes,
    suggestedBant,
    changes,
  };
}

export function buildInitialCrmDrafts(
  records: MeetingRecord[],
  deals: Deal[],
  nowIso: string = new Date().toISOString()
): CrmDraft[] {
  const dealMap = new Map(deals.map((d) => [d.id, d]));
  return records.slice(0, 2).map((record) =>
    buildCrmDraftFromRecord(record, dealMap.get(record.dealId), nowIso)
  );
}

export const INITIAL_MEETING_RECORDS: MeetingRecord[] =
  buildInitialMeetingRecords();

export const INITIAL_DEAL_OUTCOMES: DealOutcome[] = buildInitialDealOutcomes();

export const INITIAL_COACHING_PLANS: CoachingPlan[] = buildInitialCoachingPlans(
  INITIAL_MEETING_RECORDS
);

export const INITIAL_CRM_DRAFTS: CrmDraft[] = buildInitialCrmDrafts(
  INITIAL_MEETING_RECORDS,
  INITIAL_DEALS
);
