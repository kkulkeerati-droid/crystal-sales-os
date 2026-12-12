import type { Locale } from './i18n';

export type BotAgentId = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7';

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
    name: { th: 'Team Performance', en: 'Team Performance' },
    what: {
      th: 'สรุปผลงานทีมขาย: Leaderboard รายเซลล์, Win Rate, ยอดปิด และดีลที่ยังติดตามอยู่ แล้วตามด้วย Pipeline',
      en: 'Summarises sales team results: per-rep leaderboard, win rate, closed revenue and active deals, followed by the pipeline.',
    },
    how: {
      th: 'อ่านจากดีลใน CRM ทุกครั้งที่เปิดหน้า ไม่ต้องกรอกอะไรเพิ่ม',
      en: 'Reads your CRM deals every time the page opens. No extra input needed.',
    },
    keywords: ['a1', 'dashboard', 'ภาพรวม', 'แดชบอร์ด', 'leaderboard', 'win rate', 'ผลงาน', 'performance', 'ยอดปิด'],
  },
  {
    id: 'A2',
    href: '/prep',
    name: { th: 'Fanpage + Client Intel', en: 'Fanpage + Client Intel' },
    what: {
      th: 'ใส่ Fanpage URL ของลูกค้า แล้วกด Generate Intel เพื่อสรุปสินค้า/บริการ ช่วงราคา จุดเด่น และ Insights',
      en: 'Paste the client Fanpage URL and press Generate Intel to summarise products/services, price range, selling points and insights.',
    },
    how: {
      th: 'โหมด Demo ใช้ข้อมูลตัวอย่างและติดป้ายบอกตรง ๆ ว่าไม่ได้ดึงจากเว็บจริง โหมด Cloud จะ scrape + LLM',
      en: 'Demo mode uses sample data and says so clearly. Cloud mode will scrape + use an LLM.',
    },
    keywords: ['a2', 'fanpage', 'แฟนเพจ', 'intel', 'ลูกค้า', 'เว็บไซต์', 'website', 'research', 'เตรียม'],
  },
  {
    id: 'A3',
    href: '/proposals',
    name: { th: 'Auto-Match + Self-Learning', en: 'Auto-Match + Self-Learning' },
    what: {
      th: 'จับคู่สินค้า/แพ็กเกจที่ควรเสนอให้ลูกค้าอัตโนมัติ โดยไม่ต้องกรอกฟอร์ม ใช้ข้อมูลจาก A2 และ Knowledge Base',
      en: 'Automatically matches the products/packages to offer, with zero input, using A2 intel and the Knowledge Base.',
    },
    how: {
      th: 'ยิ่งมีบันทึกประชุม A4 มาก Knowledge Level ยิ่งสูงขึ้น (เรียนรู้ pain points ที่เจอบ่อย)',
      en: 'The more A4 meeting records exist, the higher the Knowledge Level (it learns recurring pain points).',
    },
    keywords: ['a3', 'match', 'จับคู่', 'proposal', 'ข้อเสนอ', 'ใบเสนอราคา', 'self-learning', 'เรียนรู้', 'knowledge', 'level'],
  },
  {
    id: 'A4',
    href: '/record',
    name: { th: 'Meeting Recorder', en: 'Meeting Recorder' },
    what: {
      th: 'บันทึกประชุม 1 Record = 1 แถว (วันที่ | ลูกค้า | First/Proposal | เซลล์ | สถานะ) คลิกแถวเพื่อดู MoM, Pain Points, Next Step และ Transcript',
      en: 'Meeting records, 1 record = 1 row (Date | Customer | First/Proposal | Rep | Status). Click a row for the MoM, pain points, next step and transcript.',
    },
    how: {
      th: 'ข้อมูลจาก A4 ถูกส่งต่อให้ A3 (เรียนรู้), A5 (กรอก CRM) และ A7 (Brief)',
      en: 'A4 data feeds A3 (learning), A5 (CRM fill) and A7 (brief).',
    },
    keywords: ['a4', 'record', 'บันทึก', 'ประชุม', 'meeting', 'mom', 'transcript', 'อัดเสียง'],
  },
  {
    id: 'A5',
    href: '/crm',
    name: { th: 'CRM Auto-fill', en: 'CRM Auto-fill' },
    what: {
      th: 'โหมด Companion: เสริม CRM เดิมของลูกค้า (HubSpot, Salesforce, Pipedrive, Zoho, Bitrix24) โหมด Native: ใช้ Google Sheet CRM ของเราและกรอกสถานะ Hot/Warm/Cold/Win/Lost ให้อัตโนมัติ',
      en: 'Companion mode adds to the customer existing CRM (HubSpot, Salesforce, Pipedrive, Zoho, Bitrix24). Native mode uses our Google Sheet CRM and auto-fills Hot/Warm/Cold/Win/Lost.',
    },
    how: {
      th: 'สลับโหมดได้ที่หน้า CRM ตาราง Matrix เป็นแผนเป้าหมาย ยังไม่ได้เชื่อมต่อจริงใน Static Demo',
      en: 'Switch modes on the CRM page. The matrix is a target plan; nothing is really connected in the static demo.',
    },
    keywords: ['a5', 'crm', 'hubspot', 'salesforce', 'pipedrive', 'zoho', 'bitrix', 'sheet', 'ชีท', 'companion', 'native', 'ซีอาร์เอ็ม'],
  },
  {
    id: 'A6',
    href: '/crm',
    name: { th: 'Follow-Up Alerts', en: 'Follow-Up Alerts' },
    what: {
      th: 'ดูว่าต้องตามดีลไหนต่อ เรียงเลยกำหนด > วันนี้ > สัปดาห์นี้ แล้วส่งเข้าแท็บแจ้งเตือนของ Concierge',
      en: 'Shows which deals to chase next, ordered overdue > today > this week, and sends them to the Concierge Alerts tab.',
    },
    how: {
      th: 'อ่านวันนัดตามจากดีลใน CRM จำนวนเร่งด่วนแสดงเป็น badge บนปุ่ม Concierge และกดไปที่ดีลได้ทันที',
      en: 'Reads follow-up dates from CRM deals. The urgent count shows as a badge on the Concierge button, with one-click jump to the deal.',
    },
    keywords: ['a6', 'follow', 'ติดตาม', 'ตามดีล', 'แจ้งเตือน', 'alert', 'overdue', 'เลยกำหนด', 'notification'],
  },
  {
    id: 'A7',
    href: '/insights',
    name: { th: 'Account Brief Template', en: 'Account Brief Template' },
    what: {
      th: 'สร้าง Account Brief จากบันทึก A4 และ Intel ของ A2 ตาม template ของ industry (B2B/B2C)',
      en: 'Builds an Account Brief from A4 records and A2 intel using the industry template (B2B/B2C).',
    },
    how: {
      th: 'สั่งปรับหัวข้อผ่านแท็บ Template ของ Concierge เช่น "เพิ่มหัวข้อคู่แข่ง" แล้ว A7 จะอัปเดตทันที',
      en: 'Customize sections from the Concierge Template tab, e.g. "add section Competitor", and A7 updates immediately.',
    },
    keywords: ['a7', 'brief', 'template', 'เทมเพลต', 'บรีฟ', 'หัวข้อ', 'insight'],
  },
];

export const BOT_SUGGESTIONS: Array<{ th: string; en: string }> = [
  { th: 'A2 ทำอะไร', en: 'What does A2 do?' },
  { th: 'A6 แจ้งเตือนทำงานยังไง', en: 'How does A6 work?' },
  { th: 'Companion กับ Native CRM ต่างกันยังไง', en: 'Companion vs Native CRM?' },
  { th: 'เปลี่ยน industry ได้ไหม', en: 'Can I change the industry?' },
];

interface Rule {
  keywords: string[];
  answer: Bilingual;
}

const GENERAL_RULES: Rule[] = [
  {
    keywords: ['industry', 'b2b', 'b2c', 'อุตสาหกรรม', 'ประเภทธุรกิจ'],
    answer: {
      th: 'Industry (B2B/B2C) ถูกล็อกโดยทีมงานตอน onboarding ผู้ใช้ทั่วไปเปลี่ยนเองไม่ได้ แต่ template ของ A7 และ KPI จะเปลี่ยนตาม industry ที่ตั้งไว้',
      en: 'Industry (B2B/B2C) is locked by our team during onboarding. Users cannot change it, but the A7 template and KPIs follow the configured industry.',
    },
  },
  {
    keywords: ['companion', 'native', 'ต่างกัน', 'difference', 'โหมด crm', 'crm mode'],
    answer: {
      th: 'Companion = ลูกค้ามี CRM อยู่แล้ว เราเป็นตัวเสริมผ่าน connector. Native = ลูกค้าเริ่มธุรกิจใหม่ ใช้ Google Sheet CRM ของเราและ A5 กรอกสถานะให้อัตโนมัติ',
      en: 'Companion = the customer already has a CRM and we add to it via connectors. Native = a new business uses our Google Sheet CRM and A5 fills statuses automatically.',
    },
  },
  {
    keywords: ['ภาษา', 'language', 'locale', 'อังกฤษ', 'english', 'ไทย', 'thai'],
    answer: {
      th: 'สลับภาษา TH | EN ได้ที่แถบด้านบน ระบบจำค่าไว้ใน localStorage และบอทจะตอบตามภาษาที่เลือก',
      en: 'Switch TH | EN in the top bar. The choice is remembered in localStorage and the bot answers in the selected language.',
    },
  },
  {
    keywords: ['ทัวร์', 'tour', 'เริ่มต้น', 'getting started', 'ใช้งานยังไง', 'how to use'],
    answer: {
      th: 'เปิดแท็บ "ทัวร์" เพื่อดูแต่ละ Agent A1-A7 ตามลำดับ กดถัดไปเพื่อพาไปหน้านั้น หรือกดข้ามได้ทุกเมื่อ',
      en: 'Open the Tour tab to walk through A1-A7 in order. Press Next to jump to each page or Skip any time.',
    },
  },
  {
    keywords: ['llm', 'ai จริง', 'real ai', 'kie', 'โหมด demo', 'demo mode'],
    answer: {
      th: 'ตอนนี้บอทเป็นแบบ rule-based (ตอบจากกฎที่เขียนไว้) ไม่ได้เรียก LLM. โหมด Cloud จะต่อ LLM ฝั่ง server',
      en: 'The bot is currently rule-based (canned rules), not an LLM. Cloud mode will connect an LLM server-side.',
    },
  },
];

function norm(s: string): string {
  return s.toLowerCase();
}

export function answerQuestion(question: string, locale: Locale): string {
  const q = norm(question);
  const idMatch = q.match(/\ba\s?-?([1-7])\b/);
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
