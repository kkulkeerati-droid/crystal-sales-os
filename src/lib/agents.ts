import type { AgentId, AgentStageGroup } from './types';

export interface AgentDefinition {
  id: AgentId;
  code: AgentId;
  nameEn: string;
  nameTh: string;
  route: string;
  stageGroup: AgentStageGroup;
  stage: AgentStageGroup;
  description: string;
}

export interface AgentStageGroupMeta {
  id: AgentStageGroup;
  labelEn: string;
  labelTh: string;
  agentIds: AgentId[];
}

export const AGENT_STAGE_GROUPS: readonly AgentStageGroupMeta[] = [
  {
    id: 'command',
    labelEn: 'COMMAND',
    labelTh: 'ศูนย์บัญชาการ',
    agentIds: ['A1'],
  },
  {
    id: 'first',
    labelEn: 'FIRST MEETING',
    labelTh: 'ก่อนพบและบันทึกประชุม',
    agentIds: ['A2', 'A4', 'A5'],
  },
  {
    id: 'proposal',
    labelEn: 'PROPOSAL & FOLLOW-UP',
    labelTh: 'เสนอราคาและติดตามดีล',
    agentIds: ['A3', 'A5', 'A11'],
  },
  {
    id: 'conclusion',
    labelEn: 'CONCLUSION',
    labelTh: 'สรุปผลและกลยุทธ์ธุรกิจ',
    agentIds: ['A6', 'A8'],
  },
  {
    id: 'development',
    labelEn: 'DEVELOPMENT',
    labelTh: 'พัฒนาและโค้ชทีมขาย',
    agentIds: ['A7', 'A9', 'A10'],
  },
] as const;

export const AGENTS_REGISTRY: readonly AgentDefinition[] = [
  {
    id: 'A1',
    code: 'A1',
    nameEn: 'Conclusion Dashboard',
    nameTh: 'แดชบอร์ดสรุปผล',
    route: '/',
    stageGroup: 'command',
    stage: 'command',
    description:
      'สรุปตัวเลข Pipeline รายทีมและรายบุคคล พร้อมประเด็นควรปรับที่อ้างอิงหลักฐานจากบันทึกประชุมจริง',
  },
  {
    id: 'A2',
    code: 'A2',
    nameEn: 'Pre-Meeting Researcher',
    nameTh: 'นักวิจัยก่อนพบลูกค้า',
    route: '/prep',
    stageGroup: 'first',
    stage: 'first',
    description:
      'เตรียม Pre-Meeting Brief 1 หน้า พร้อมระบุแหล่งที่มาและระดับความมั่นใจของทุกข้อมูล',
  },
  {
    id: 'A3',
    code: 'A3',
    nameEn: 'Product & Case Matcher',
    nameTh: 'นักจับคู่สินค้าและเคส',
    route: '/proposals',
    stageGroup: 'proposal',
    stage: 'proposal',
    description:
      'จับคู่สินค้า แพ็กเกจ 3 ระดับ และ Case Study ให้ตรง Pain Point ของลูกค้าแต่ละราย',
  },
  {
    id: 'A4',
    code: 'A4',
    nameEn: 'Recorder & MoM',
    nameTh: 'นักเก็บข้อมูลประชุม',
    route: '/record',
    stageGroup: 'first',
    stage: 'first',
    description:
      'ศูนย์กลางบันทึกประชุม (Hub) แยก First และ Proposal Meeting เพื่อส่งต่อข้อมูลจริงให้ A5–A10',
  },
  {
    id: 'A5',
    code: 'A5',
    nameEn: 'Auto-CRM Updater',
    nameTh: 'นักอัปเดต CRM อัตโนมัติ',
    route: '/crm',
    stageGroup: 'first',
    stage: 'first',
    description:
      'สร้างร่างการอัปเดต CRM (Draft Diff) จากบันทึกประชุม A4 เพื่อให้ทีมตรวจและกด Apply',
  },
  {
    id: 'A6',
    code: 'A6',
    nameEn: 'Win/Loss Analyst',
    nameTh: 'นักวิเคราะห์ชนะ-แพ้',
    route: '/insights',
    stageGroup: 'conclusion',
    stage: 'conclusion',
    description:
      'วิเคราะห์เหตุผลดีลที่ปิดสำเร็จและหลุดดีล พร้อมลิงก์หลักฐานจากบันทึกประชุมจริง',
  },
  {
    id: 'A7',
    code: 'A7',
    nameEn: 'Coaching 30-60-90',
    nameTh: 'โค้ชวางแผน 30-60-90 วัน',
    route: '/team',
    stageGroup: 'development',
    stage: 'development',
    description:
      'สร้างแผนพัฒนาทักษะรายบุคคล 30/60/90 วันจากคะแนนการคุยจริงในบันทึก A4',
  },
  {
    id: 'A8',
    code: 'A8',
    nameEn: 'Business Advisor',
    nameTh: 'ที่ปรึกษาธุรกิจ 4 มิติ',
    route: '/insights',
    stageGroup: 'conclusion',
    stage: 'conclusion',
    description:
      'สรุปข้อเสนอแนะเชิงกลยุทธ์ด้าน Product, Service, Pricing และ Promotion จากหลักฐานจริง (n >= 3)',
  },
  {
    id: 'A9',
    code: 'A9',
    nameEn: 'Product Training',
    nameTh: 'ผู้ฝึกอบรมความรู้สินค้า',
    route: '/team',
    stageGroup: 'development',
    stage: 'development',
    description:
      'สร้างแบบทดสอบความรู้สินค้าจากคำถามที่เซลส์ติดจริงในห้องประชุมและคลัง KB',
  },
  {
    id: 'A10',
    code: 'A10',
    nameEn: 'Role-Play Coach',
    nameTh: 'โค้ชซ้อมขายจำลอง',
    route: '/roleplay',
    stageGroup: 'development',
    stage: 'development',
    description:
      'สร้างโจทย์ซ้อมรับมือข้อโต้แย้งจากบันทึกประชุมจริงแบบปกปิดชื่อลูกค้าพร้อม Scorecard',
  },
  {
    id: 'A11',
    code: 'A11',
    nameEn: 'Follow-Up Tracker',
    nameTh: 'นักติดตามดีลอัตโนมัติ',
    route: '/crm',
    stageGroup: 'proposal',
    stage: 'proposal',
    description:
      'แจ้งเตือนทีมขายให้ติดตามดีลที่ผ่าน Proposal Meeting และครบกำหนดนัด พร้อมแยกเกรด Hot/Warm/Cold ส่งต่อทีม MKT',
  },
] as const;

export const AGENT_MAP: Record<AgentId, AgentDefinition> =
  AGENTS_REGISTRY.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<AgentId, AgentDefinition>
  );

export function getAgentById(id: AgentId): AgentDefinition {
  return AGENT_MAP[id];
}
