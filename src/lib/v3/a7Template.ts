import type { Locale } from './i18n';

export type Industry = 'B2B' | 'B2C';

export interface A7Section {
  id: string;
  th: string;
  en: string;
  enabled: boolean;
  custom?: boolean;
}

export type A7Templates = Record<Industry, A7Section[]>;

const s = (id: string, th: string, en: string, enabled = true): A7Section => ({
  id,
  th,
  en,
  enabled,
});

/** Library of known sections (used for command matching and "re-enable"). */
export const KNOWN_SECTIONS: A7Section[] = [
  s('exec', 'Executive Summary', 'Executive Summary'),
  s('pain', 'Pain Points', 'Pain Points'),
  s('pricing', 'Pricing Fit', 'Pricing Fit'),
  s('competitor', 'Competitor Comparison', 'Competitor Comparison'),
  s('next', 'Next Action', 'Next Action'),
  s('authority', 'ผู้มีอำนาจตัดสินใจ', 'Decision Makers'),
  s('budget', 'งบประมาณ', 'Budget'),
  s('timeline', 'Timeline', 'Timeline'),
  s('behavior', 'พฤติกรรมลูกค้า', 'Customer Behavior'),
  s('channel', 'ช่องทางที่ใช้ซื้อ', 'Buying Channels'),
  s('promo', 'โปรโมชันที่ตอบโจทย์', 'Promotions That Fit'),
];

const pick = (ids: string[], enabledIds: string[]): A7Section[] =>
  ids.map((id) => {
    const base = KNOWN_SECTIONS.find((k) => k.id === id)!;
    return { ...base, enabled: enabledIds.includes(id) };
  });

export const DEFAULT_A7_TEMPLATES: A7Templates = {
  B2B: pick(
    ['exec', 'pain', 'authority', 'budget', 'timeline', 'pricing', 'competitor', 'next'],
    ['exec', 'pain', 'authority', 'budget', 'timeline', 'pricing', 'next']
  ),
  B2C: pick(
    ['exec', 'pain', 'behavior', 'channel', 'promo', 'pricing', 'competitor', 'next'],
    ['exec', 'pain', 'behavior', 'channel', 'promo', 'pricing', 'next']
  ),
};

export function cloneDefaultTemplates(): A7Templates {
  return {
    B2B: DEFAULT_A7_TEMPLATES.B2B.map((x) => ({ ...x })),
    B2C: DEFAULT_A7_TEMPLATES.B2C.map((x) => ({ ...x })),
  };
}

export function sectionLabel(sec: A7Section, locale: Locale): string {
  return locale === 'th' ? sec.th : sec.en;
}

export function sanitizeTemplates(raw: unknown): A7Templates {
  const base = cloneDefaultTemplates();
  if (!raw || typeof raw !== 'object') return base;
  const out: A7Templates = base;
  for (const ind of ['B2B', 'B2C'] as Industry[]) {
    const list = (raw as Record<string, unknown>)[ind];
    if (!Array.isArray(list)) continue;
    const clean: A7Section[] = [];
    for (const item of list.slice(0, 24)) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (typeof r.id !== 'string' || typeof r.th !== 'string' || typeof r.en !== 'string') continue;
      clean.push({
        id: r.id.slice(0, 40),
        th: r.th.slice(0, 60),
        en: r.en.slice(0, 60),
        enabled: r.enabled !== false,
        custom: r.custom === true,
      });
    }
    if (clean.length > 0) out[ind] = clean;
  }
  return out;
}

const SYNONYMS: Record<string, string[]> = {
  exec: ['executive', 'summary', 'สรุปผู้บริหาร', 'สรุป'],
  pain: ['pain', 'ปัญหา', 'pain point'],
  pricing: ['pricing', 'price', 'ราคา', 'ความเหมาะสมของราคา'],
  competitor: ['competitor', 'competition', 'คู่แข่ง'],
  next: ['next action', 'next step', 'next', 'ขั้นตอนถัดไป', 'ก้าวต่อไป', 'action'],
  authority: ['decision', 'authority', 'ผู้มีอำนาจ', 'ผู้ตัดสินใจ'],
  budget: ['budget', 'งบ'],
  timeline: ['timeline', 'ไทม์ไลน์', 'กรอบเวลา'],
  behavior: ['behavior', 'behaviour', 'พฤติกรรม'],
  channel: ['channel', 'ช่องทาง'],
  promo: ['promo', 'promotion', 'โปรโมชัน', 'โปรโมชั่น'],
};

function findSection(list: A7Section[], text: string): A7Section | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  const exact = list.find((x) => x.th.toLowerCase() === t || x.en.toLowerCase() === t);
  if (exact) return exact;
  const partial = list.find(
    (x) => x.th.toLowerCase().includes(t) || x.en.toLowerCase().includes(t)
  );
  if (partial) return partial;
  for (const [id, words] of Object.entries(SYNONYMS)) {
    if (words.some((w) => t.includes(w))) {
      const hit = list.find((x) => x.id === id);
      if (hit) return hit;
    }
  }
  return undefined;
}

export interface TemplateCommandResult {
  ok: boolean;
  templates: A7Templates;
  message: string;
}

const ADD_RE = /^(?:add(?:\s+section)?|เพิ่ม(?:หัวข้อ)?|\+)\s*[:\-]?\s*(.+)$/i;
const REMOVE_RE = /^(?:remove|delete|hide|ลบ(?:หัวข้อ)?|ซ่อน(?:หัวข้อ)?|ปิด(?:หัวข้อ)?)\s*[:\-]?\s*(.+)$/i;
const SHOW_RE = /^(?:show|enable|toggle on|เปิด(?:หัวข้อ)?|แสดง(?:หัวข้อ)?)\s*[:\-]?\s*(.+)$/i;
const RESET_RE = /^(?:reset|restore|default|คืนค่า|รีเซ็ต)/i;

/** Rule-based command parser for the Concierge Bot (static demo, no LLM). */
export function applyTemplateCommand(
  current: A7Templates,
  industry: Industry,
  command: string,
  locale: Locale
): TemplateCommandResult {
  const th = locale === 'th';
  const cmd = command.trim();
  const next: A7Templates = {
    B2B: current.B2B.map((x) => ({ ...x })),
    B2C: current.B2C.map((x) => ({ ...x })),
  };
  const list = next[industry];
  if (!cmd) {
    return { ok: false, templates: current, message: th ? 'กรุณาพิมพ์คำสั่ง' : 'Please type a command' };
  }
  if (RESET_RE.test(cmd)) {
    next[industry] = cloneDefaultTemplates()[industry];
    return { ok: true, templates: next, message: th ? 'คืนค่า template เริ่มต้นแล้ว' : 'Template reset to default' };
  }
  let m = cmd.match(REMOVE_RE);
  if (m) {
    const hit = findSection(list, m[1]);
    if (!hit) {
      return { ok: false, templates: current, message: th ? `ไม่พบหัวข้อ "${m[1].trim()}"` : `Section "${m[1].trim()}" not found` };
    }
    if (hit.custom) {
      next[industry] = list.filter((x) => x.id !== hit.id);
    } else {
      hit.enabled = false;
    }
    return { ok: true, templates: next, message: th ? `ซ่อนหัวข้อ "${hit.th}" แล้ว` : `Removed "${hit.en}"` };
  }
  m = cmd.match(SHOW_RE);
  if (m) {
    const hit = findSection(list, m[1]);
    if (!hit) {
      return { ok: false, templates: current, message: th ? `ไม่พบหัวข้อ "${m[1].trim()}"` : `Section "${m[1].trim()}" not found` };
    }
    hit.enabled = true;
    return { ok: true, templates: next, message: th ? `เปิดหัวข้อ "${hit.th}" แล้ว` : `Enabled "${hit.en}"` };
  }
  m = cmd.match(ADD_RE);
  if (m) {
    const name = m[1].trim().slice(0, 60);
    const existing = findSection(list, name);
    if (existing) {
      existing.enabled = true;
      return { ok: true, templates: next, message: th ? `เปิดหัวข้อ "${existing.th}" แล้ว` : `Enabled "${existing.en}"` };
    }
    const known = findSection(KNOWN_SECTIONS, name);
    if (known) {
      list.push({ ...known, enabled: true });
      return { ok: true, templates: next, message: th ? `เพิ่มหัวข้อ "${known.th}" แล้ว` : `Added "${known.en}"` };
    }
    list.push({ id: `custom-${Date.now().toString(36)}`, th: name, en: name, enabled: true, custom: true });
    return { ok: true, templates: next, message: th ? `เพิ่มหัวข้อใหม่ "${name}" แล้ว` : `Added new section "${name}"` };
  }
  return {
    ok: false,
    templates: current,
    message: th
      ? 'ไม่เข้าใจคำสั่ง ลอง "เพิ่มหัวข้อคู่แข่ง" หรือ "ลบหัวข้อ Pricing Fit"'
      : 'Command not understood. Try "add section Competitor" or "remove Pricing Fit"',
  };
}

export function setSectionEnabled(
  current: A7Templates,
  industry: Industry,
  id: string,
  enabled: boolean
): A7Templates {
  return {
    ...current,
    [industry]: current[industry].map((x) => (x.id === id ? { ...x, enabled } : x)),
  };
}
