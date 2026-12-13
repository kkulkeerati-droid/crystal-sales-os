import type { Locale } from './i18n';

export type BotAgentId =
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'A7'
  | 'A8'
  | 'A9'
  | 'A10';

interface Bilingual {
  th: string;
  en: string;
}

export interface BotAgentInfo {
  id: BotAgentId;
  href: string;
  name: Bilingual;
  what: Bilingual;
  how: Bilingual;
  keywords: string[];
}

export const BOT_AGENTS: BotAgentInfo[] = [
  {
    id: 'A1',
    href: '/',
    name: {
      th: 'Dashboard พัฒนาเซลล์',
      en: 'Sales Performance Dashboard',
    },
    what: {
      th: 'ศูนย์สรุปผลงานทีมขาย: Leaderboard รายเซลล์, Win Rate, จุดติดขัดจากห้องประชุมจริง และคะแนนพัฒนาทักษะ (แยกอิสระจาก CRM Pipeline เมื่อใช้โหมด Companion)',
      en: 'Sales performance hub: per-rep leaderboard, win rate, real-call coaching gaps, and skill progress (kept separate from duplicate CRM pipeline cards in Companion mode).',
    },
    how: {
      th: 'ดึงข้อมูลจากบันทึกประชุม A4 และผลซ้อม Role-Play A10 พร้อมปุ่มสลับแสดง CRM Pipeline (A5 Add-on) ได้ในคลิกเดียว',
      en: 'Reads A4 meeting records and A10 role-play scores, with a one-click toggle to show CRM Pipeline (A5 Add-on).',
    },
    keywords: [
      'a1',
      'dashboard',
      'ภาพรวม',
      'แดชบอร์ด',
      'leaderboard',
      'win rate',
      'ผลงาน',
      'พัฒนาเซลล์',
      'performance',
      'ยอดปิด',
    ],
  },
  {
    id: 'A2',
    href: '/prep?tab=research',
    name: {
      th: 'เตรียมก่อนพบ',
      en: 'Pre-Meeting Research',
    },
    what: {
      th: 'วาง Fanpage URL หรือเว็บไซต์ลูกค้าเพื่อสรุปสินค้า/บริการ ช่วงราคา จุดขาย และ Insights ก่อนเข้าห้องประชุมภายในไม่กี่วินาที',
      en: 'Paste a prospect Fanpage or website URL to summarize products/services, price range, selling angles, and talking points before the meeting.',
    },
    how: {
      th: 'ข้อมูลของ A2 จะส่งต่อให้ A3 จับคู่ข้อเสนอ และ A7 สร้าง One-Page Brief อัตโนมัติ',
      en: 'A2 findings feed directly into A3 proposal matching and the A7 One-Page Account Brief.',
    },
    keywords: [
      'a2',
      'fanpage',
      'แฟนเพจ',
      'intel',
      'เตรียมก่อนพบ',
      'ลูกค้า',
      'เว็บไซต์',
      'website',
      'research',
      'เตรียม',
    ],
  },
  {
    id: 'A3',
    href: '/proposals',
    name: {
      th: 'จับคู่สินค้า & Proposal',
      en: 'Product Match & Proposal',
    },
    what: {
      th: 'จับคู่สินค้า แพ็กเกจ 3 ระดับ และ Case Study ให้ตรงกับ Pain Point ลูกค้า พร้อมสร้างใบเสนอราคาและลิงก์แชร์ /q/[token] ที่นับยอดเปิดดูได้',
      en: 'Matches products, 3-tier packages, and case studies to prospect pain points, and generates shareable /q/[token] proposals with view & accept tracking.',
    },
    how: {
      th: 'ยิ่งมีบันทึกประชุม A4 และ Knowledge Base มาก ระบบยิ่งจับคู่ได้แม่นยำขึ้นอัตโนมัติ (Self-Learning)',
      en: 'Accuracy improves automatically as you add A4 meeting records and Knowledge Base files.',
    },
    keywords: [
      'a3',
      'match',
      'จับคู่',
      'จับคู่สินค้า',
      'proposal',
      'ข้อเสนอ',
      'ใบเสนอราคา',
      'self-learning',
      'เรียนรู้',
      'knowledge',
    ],
  },
  {
    id: 'A4',
    href: '/record',
    name: {
      th: 'บันทึกประชุม MoM',
      en: 'Meeting Recorder & MoM',
    },
    what: {
      th: 'อัดเสียงหรือวาง Transcript ประชุม เพื่อถอดความ (Whisper/Gemini) และสรุป MoM, Pain Points, ข้อโต้แย้ง และ Next Steps แยก First/Proposal Meeting',
      en: 'Record audio or paste meeting transcripts to extract structured MoM, pain points, objections, and next steps across First and Proposal meetings.',
    },
    how: {
      th: 'ข้อมูลจริงจาก A4 เป็นหัวใจที่ส่งต่อให้ A1, A3, A5, A6, A7, A8, A9 และ A10 ทำงานต่อทันที',
      en: 'Real A4 records act as the central hub feeding A1, A3, A5, A6, A7, A8, A9, and A10.',
    },
    keywords: [
      'a4',
      'record',
      'บันทึก',
      'ประชุม',
      'meeting',
      'mom',
      'transcript',
      'อัดเสียง',
    ],
  },
  {
    id: 'A5',
    href: '/crm',
    name: {
      th: 'CRM & Pipeline (Add-on)',
      en: 'CRM & Pipeline (Add-on)',
    },
    what: {
      th: 'ส่วนเสริมจัดการ Pipeline และกรอกข้อมูล CRM อัตโนมัติจากประชุม A4 รองรับทั้งโหมด Companion (ต่อ HubSpot/Salesforce/Pipedrive) และ Native CRM',
      en: 'Optional add-on for CRM Auto-fill and Pipeline management from A4 meetings, supporting Companion (HubSpot/Salesforce/Pipedrive) or Native CRM.',
    },
    how: {
      th: 'บริษัทที่มี CRM เดิมอยู่แล้วสามารถเปิดใช้เฉพาะ A1–A4, A6–A10 ได้โดยไม่ต้องย้ายฐานข้อมูล CRM',
      en: 'Teams with an existing CRM can run A1-A4 and A6-A10 without migrating their CRM.',
    },
    keywords: [
      'a5',
      'crm',
      'pipeline',
      'add-on',
      'addon',
      'hubspot',
      'salesforce',
      'pipedrive',
      'zoho',
      'bitrix',
      'sheet',
      'companion',
      'native',
      'ซีอาร์เอ็ม',
    ],
  },
  {
    id: 'A6',
    href: '/insights?tab=winloss',
    name: {
      th: 'แจ้งเตือน Follow-Up',
      en: 'Follow-Up Alerts & Win/Loss',
    },
    what: {
      th: 'ติดตามดีลที่ใกล้ครบกำหนดหรือเลยกำหนดนัด (เรียง เลยกำหนด > วันนี้ > สัปดาห์นี้) พร้อมวิเคราะห์เหตุผล Win/Loss และส่งแจ้งเตือนเข้า LINE',
      en: 'Tracks deals due or overdue for follow-up (overdue > today > this week), analyzes Win/Loss evidence, and sends LINE alerts.',
    },
    how: {
      th: 'ดูรายการเร่งด่วนได้ที่แท็บ "แจ้งเตือน" ของ AI Teammate และกด "ส่งแจ้งเตือน LINE (A6)" ได้ใน 1 คลิก หรือรอสรุปอัตโนมัติ 09:00 น.',
      en: 'Check urgent items in the AI Teammate Alerts tab and trigger 1-click LINE notifications or rely on the daily 09:00 AM digest.',
    },
    keywords: [
      'a6',
      'follow',
      'follow-up',
      'ติดตาม',
      'ตามดีล',
      'แจ้งเตือน',
      'alert',
      'overdue',
      'เลยกำหนด',
      'win/loss',
      'line',
    ],
  },
  {
    id: 'A7',
    href: '/insights?tab=brief',
    name: {
      th: 'สรุปข้อมูลลูกค้า 1 หน้า',
      en: 'One-Page Account Brief',
    },
    what: {
      th: 'สร้าง One-Page Account Brief จากข้อมูล A2 และบันทึกประชุม A4 ให้อ่านจบก่อนเข้าห้องประชุมหรือรายงานผู้บริหารใน 1 หน้า',
      en: 'Generates a One-Page Account Brief from A2 intel and A4 meeting records so reps and managers align in 60 seconds.',
    },
    how: {
      th: 'ปรับเพิ่ม/ลดหัวข้อในหน้า Brief ได้ทันทีผ่านแท็บ Template ของ AI Teammate (เช่น "เพิ่มหัวข้อคู่แข่ง")',
      en: 'Customize sections anytime from the AI Teammate Template tab (e.g. "add section Competitor").',
    },
    keywords: [
      'a7',
      'brief',
      'one-page',
      '1 หน้า',
      'สรุปข้อมูลลูกค้า',
      'template',
      'เทมเพลต',
      'บรีฟ',
      'หัวข้อ',
    ],
  },
  {
    id: 'A8',
    href: '/team?tab=coaching',
    name: {
      th: 'โค้ชทีมขาย (Sales Manager Shadow)',
      en: 'Sales Manager Shadow Coach',
    },
    what: {
      th: 'เรียนรู้วิธีสอนและมาตรฐานการปิดการขายของ Sales Manager ตัวจริง (Shadow Learning) เพื่อสร้างแผนโค้ช 30-60-90 วัน และคำแนะนำรายบุคคลให้ทีม',
      en: 'Learns directly from your Sales Manager coaching notes (Shadow Learning) to generate 30-60-90 day development plans and rep-specific coaching.',
    },
    how: {
      th: 'ไปที่หน้าโค้ชทีมขาย แล้วบันทึกสไตล์การตอบข้อโต้แย้งของหัวหน้าทีมใน Shadow Learning Card เพื่อให้ A8 และ A10 นำไปใช้ทันที',
      en: 'Open the Team Coaching page and save your manager playbooks in the Shadow Learning Card so A8 and A10 apply them automatically.',
    },
    keywords: [
      'a8',
      'shadow',
      'manager',
      'โค้ช',
      'coach',
      'coaching',
      'ทีมขาย',
      '30-60-90',
      'สอนทีม',
    ],
  },
  {
    id: 'A9',
    href: '/insights?tab=business',
    name: {
      th: 'ที่ปรึกษาธุรกิจ 4 มิติ',
      en: '4-Pillar Business Advisor',
    },
    what: {
      th: 'สังเคราะห์ข้อเสนอแนะเชิงกลยุทธ์ 4 มิติ (Product, Service, Pricing, Promotion) จากเสียงลูกค้าและข้อโต้แย้งจริงในบันทึก A4',
      en: 'Synthesizes strategic recommendations across 4 pillars (Product, Service, Pricing, Promotion) from real A4 customer objections.',
    },
    how: {
      th: 'เปิดแท็บ "A9 Business Advisor 4 มิติ" ในหน้า Insights เพื่อดูประเด็นที่พบซ้ำและทำ Action Plan เชิงธุรกิจ',
      en: 'Open the A9 4-Pillar Business Advisor tab on the Insights page to review recurring market evidence.',
    },
    keywords: [
      'a9',
      'advisor',
      'ที่ปรึกษา',
      'ธุรกิจ',
      '4 มิติ',
      '4-pillar',
      'product',
      'pricing',
      'promotion',
      'insight',
    ],
  },
  {
    id: 'A10',
    href: '/roleplay',
    name: {
      th: 'AI Role-Play Coach',
      en: 'AI Role-Play Coach',
    },
    what: {
      th: 'สนามซ้อมรับมือข้อโต้แย้งกับผู้ซื้อจำลอง 4 ระดับ (C-Level, Manager, Procurement, Staff) โดยดึงบริบทจริงจาก A4 และสไตล์จาก Shadow Coach A8 มาวัดผลเป็น Scorecard',
      en: 'Interactive objection-handling practice against 4 buyer personas (C-Level, Manager, Procurement, Staff) powered by real A4 gaps and A8 Shadow Coach playbooks.',
    },
    how: {
      th: 'เลือกดีลหรือจุดที่เซลส์เพิ่งพลาดจาก A4 แล้วกดซ้อมได้ทันที เซลส์จะได้ Scorecard แยกตามทักษะพร้อมคำแนะนำปรับปรุง',
      en: 'Pick a deal or real objection from A4, practice live, and get an instant skill Scorecard.',
    },
    keywords: [
      'a10',
      'roleplay',
      'role-play',
      'ซ้อม',
      'ซ้อมขาย',
      'ข้อโต้แย้ง',
      'objection',
      'scorecard',
    ],
  },
];

export const BOT_SUGGESTIONS: Array<{ th: string; en: string }> = [
  { th: 'ทดลองใช้ฟรี 30 วัน & ราคาแพ็กเกจ', en: '30-Day Free Trial & Pricing' },
  { th: 'ค่า AI Token คิดยังไง', en: 'How do Gemini AI Tokens work?' },
  { th: 'A8 Shadow Coach กับ A10 ต่างกันยังไง', en: 'How do A8 Shadow Coach & A10 work?' },
  { th: 'A6 แจ้งเตือน LINE ทำงานยังไง', en: 'How does A6 LINE Follow-Up work?' },
];

interface Rule {
  keywords: string[];
  answer: Bilingual;
}

const GENERAL_RULES: Rule[] = [
  {
    keywords: ['trial', 'free trial', 'ทดลอง', 'ฟรี', '30 วัน', '30-day'],
    answer: {
      th: 'Free Trial 30 วัน: สมัครและเริ่มใช้งานแบบ Self-Serve (Netflix Model) ได้ทันทีใน 5 นาที ใช้ได้ครบทั้งตั้งค่า KB, อัดเสียง A4, One-Page Brief A7, แจ้งเตือน A6, Shadow Coach A8 และ Role-Play A10 ก่อนตัดสินใจสมัครรายเดือน',
      en: '30-Day Free Trial: Self-serve onboarding (Netflix model) gets your team running in 5 minutes with KB setup, A4 MoM, A7 One-Page Brief, A6 Follow-Up Alerts, A8 Shadow Coach, and A10 Role-Play before subscribing.',
    },
  },
  {
    keywords: [
      'ราคา',
      'แพ็กเกจ',
      'pricing',
      'price',
      'plan',
      'subscription',
      'รายเดือน',
      '6000',
      '6,000',
      '9900',
      '9,900',
      'beginner',
      'pro team',
    ],
    answer: {
      th: 'Subscription ฿6,000–9,900/เดือน (หลังทดลองฟรี 30 วัน): Beginner ฿6,000/เดือน (A1–A7 ครบทีมขายและสรุป 1 หน้า), Pro Team ฿9,900/เดือน (ครบ A1–A10 + Shadow Coach A8 + Role-Play A10), มี Add-on A5 CRM และแพ็ก Corporate Custom สำหรับองค์กรที่ต้องการติดตั้งแยกฝั่งลูกค้า',
      en: 'Subscription ฿6,000–9,900/month (after 30-day Free Trial): Beginner ฿6,000/mo (A1-A7 core workflow), Pro Team ฿9,900/mo (full A1-A10 + A8 Shadow Coach + A10 Role-Play), optional A5 CRM Add-on, plus Corporate Custom deployment.',
    },
  },
  {
    keywords: ['token', 'โทเค็น', 'pay-per-use', 'pay per use', 'gemini', 'ค่า ai', 'byok'],
    answer: {
      th: 'ค่า AI Token แบบ Pay-per-use (Google Gemini AI): คิดตามปริมาณ Token ที่บริษัทใช้งานจริงเท่านั้น ไม่บวกเหมาจ่ายเกินจำเป็น สามารถควบคุมโควตา AI รายวันและดูสถิติการใช้งานจริงได้ในหน้า Settings',
      en: 'Pay-per-use Gemini AI Tokens: billed strictly based on actual company usage with daily quota controls and live usage visibility in Settings.',
    },
  },
  {
    keywords: ['industry', 'b2b', 'b2c', 'อุตสาหกรรม', 'ประเภทธุรกิจ'],
    answer: {
      th: 'Industry (B2B/B2C) ตั้งค่าได้ตอน Onboarding หรือให้แอดมินปรับให้ Template ของ A7 และ KPI จะเปลี่ยนให้ตรงประเภทธุรกิจโดยอัตโนมัติ',
      en: 'Industry (B2B/B2C) is configured during onboarding (or by an admin). A7 Brief templates and KPIs automatically adapt to your industry.',
    },
  },
  {
    keywords: ['companion', 'native', 'ต่างกัน', 'difference', 'โหมด crm', 'crm mode'],
    answer: {
      th: 'Companion = ลูกค้ามี CRM อยู่แล้ว (Salesforce/HubSpot/Pipedrive) ใช้ A1–A4, A6–A10 โดยไม่ต้องย้ายระบบ และเปิด A5 Add-on เฉพาะตอนต้องการเชื่อมต่อ. Native = ใช้ระบบ CRM และ Pipeline ในตัวของแพลตฟอร์ม',
      en: 'Companion = keep your existing CRM (Salesforce/HubSpot/Pipedrive) and run A1-A4 & A6-A10 without clutter. Native = use our built-in CRM & Pipeline (A5 Add-on).',
    },
  },
  {
    keywords: ['ภาษา', 'language', 'locale', 'อังกฤษ', 'english', 'ไทย', 'thai'],
    answer: {
      th: 'สลับภาษา TH | EN ได้ที่แถบด้านบน ระบบจำค่าไว้ในเบราว์เซอร์และ AI Teammate จะตอบตามภาษาที่เลือก',
      en: 'Switch TH | EN in the top bar. Your choice is saved and AI Teammate replies in the selected language.',
    },
  },
  {
    keywords: ['ทัวร์', 'tour', 'quickstart', 'เริ่มต้น', 'getting started', 'ใช้งานยังไง', 'how to use'],
    answer: {
      th: 'เปิดแท็บ "Quickstart" (ทัวร์ 4 ขั้นตอนแบบ Self-Serve) เพื่อเริ่มใน 5 นาที: 1) ตั้งค่าธุรกิจ/KB -> 2) อัดเสียง/วาง MoM ใน A4 -> 3) รับ One-Page Brief A7 & เตือน A6 -> 4) โค้ชทีม A8 & ซ้อม Role-Play A10',
      en: 'Open the Quickstart tab for the 4-step self-serve onboarding: 1) Setup Business/KB -> 2) Record/Paste MoM in A4 -> 3) Get A7 One-Page Brief & A6 Alerts -> 4) Coach with A8 & Role-Play A10.',
    },
  },
  {
    keywords: ['llm', 'ai จริง', 'real ai', 'kie', 'โหมด demo', 'demo mode'],
    answer: {
      th: 'หน้าต่างถาม-ตอบเบื้องต้นนี้ตอบทันใจแบบ Rule-Based เพื่อความเร็ว 0ms ส่วนการวิเคราะห์ประชุม A4, จับคู่ A3, Shadow Coach A8 และ Role-Play A10 เชื่อมต่อ Google Gemini AI ฝั่ง Server',
      en: 'This quick assistant answers instantly with built-in rules, while A4 MoM, A3 matching, A8 Shadow Coach, and A10 Role-Play run on server-side Google Gemini AI.',
    },
  },
];

function norm(s: string): string {
  return s.toLowerCase();
}

export function answerQuestion(question: string, locale: Locale): string {
  const q = norm(question);
  const idMatch = q.match(/\ba\s?-?(10|[1-9])\b/);
  if (idMatch) {
    const agent = BOT_AGENTS.find((a) => a.id === `A${idMatch[1]}`);
    if (agent) return `${agent.id} ${agent.name[locale]}: ${agent.what[locale]} ${agent.how[locale]}`;
  }
  for (const rule of GENERAL_RULES) {
    if (rule.keywords.some((k) => q.includes(k))) return rule.answer[locale];
  }
  let best: { agent: BotAgentInfo; score: number } | null = null;
  for (const agent of BOT_AGENTS) {
    const score = agent.keywords.filter((k) => q.includes(k)).length;
    if (score > 0 && (!best || score > best.score)) best = { agent, score };
  }
  if (best) {
    const a = best.agent;
    return `${a.id} ${a.name[locale]}: ${a.what[locale]} ${a.how[locale]}`;
  }
  return '';
}
