import { safeGet, safeSet } from '../storage';
import type { Deal, MeetingRecord } from '../types';

export const INTEL_STORAGE_KEY = 'cso.v3.intel';

export type ClientIntelSource = 'live-ai' | 'live-scrape' | 'pasted-ai' | 'demo-sample';

export interface ClientIntel {
  company: string;
  fanpageUrl: string;
  products: string[];
  priceRange: string;
  sellingPoints: string[];
  insights: string[];
  generatedAt: string;
  source: ClientIntelSource;
  sourceLabel: string;
}

interface Sample {
  products: string[];
  priceRange: string;
  sellingPoints: string[];
  insights: string[];
}

const SAMPLES: Sample[] = [
  {
    products: ['แพ็กเกจจัดการโซเชียลมีเดียรายเดือน', 'ยิงโฆษณา Facebook / TikTok', 'ผลิตคอนเทนต์วิดีโอสั้น'],
    priceRange: '฿15,000 - ฿80,000 ต่อเดือน',
    sellingPoints: ['มีทีมครีเอทีฟในบริษัท', 'รายงานผลรายสัปดาห์', 'ไม่มีสัญญาผูกมัดขั้นต่ำ'],
    insights: ['โพสต์สม่ำเสมอ 4-5 ครั้งต่อสัปดาห์', 'คอมเมนต์ถามราคาจำนวนมากแต่ตอบช้า', 'ยังไม่เห็นหน้า Case Study ชัดเจน'],
  },
  {
    products: ['ระบบคลังสินค้าและขนส่งแบบครบวงจร', 'บริการ Last-mile Delivery', 'ที่ปรึกษาโลจิสติกส์'],
    priceRange: 'เริ่มต้น ฿120,000 ต่อโปรเจกต์ (ขึ้นกับปริมาณ)',
    sellingPoints: ['ติดตามพัสดุแบบเรียลไทม์', 'ครอบคลุมทั่วประเทศ', 'ทีมซัพพอร์ต 24 ชั่วโมง'],
    insights: ['ลูกค้าหลักเป็นผู้ค้าออนไลน์ขนาดกลาง', 'มีรีวิวบ่นเรื่องความล่าช้าช่วงเทศกาล', 'เปิดรับสมัครทีมขายเพิ่ม สัญญาณการขยายตัว'],
  },
  {
    products: ['คลินิกความงามและโปรแกรมดูแลผิว', 'คอร์สรายครั้งและรายปี', 'ผลิตภัณฑ์ดูแลผิวที่บ้าน'],
    priceRange: '฿2,900 - ฿49,000 ต่อคอร์ส',
    sellingPoints: ['แพทย์เฉพาะทาง', 'รีวิวก่อน-หลังจากลูกค้าจริง', 'โปรโมชันสมาชิกรายปี'],
    insights: ['ลูกค้าติดต่อผ่าน Inbox เป็นหลัก', 'มีโปรโมชันถี่ ราคาไม่คงที่', 'ต้องการระบบติดตามลูกค้าที่ไม่ได้จองต่อ'],
  },
];

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function generateClientIntel(company: string, fanpageUrl: string): ClientIntel {
  const sample = SAMPLES[hashStr(`${company}|${fanpageUrl}`.toLowerCase()) % SAMPLES.length];
  return {
    company: company.trim(),
    fanpageUrl: fanpageUrl.trim(),
    products: [...sample.products],
    priceRange: sample.priceRange,
    sellingPoints: [...sample.sellingPoints],
    insights: [...sample.insights],
    generatedAt: new Date().toISOString(),
    source: 'demo-sample',
    sourceLabel: 'Demo Sample (ไม่ได้ดึงข้อมูลสดจาก Fanpage) - Cloud: scrape + LLM',
  };
}

export type IntelMap = Record<string, ClientIntel>;

const key = (company: string) => company.trim().toLowerCase();

export function loadIntelMap(): IntelMap {
  const raw = safeGet('local', INTEL_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: IntelMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>).slice(0, 50)) {
      const r = v as Partial<ClientIntel> | null;
      if (!r || typeof r.company !== 'string' || !Array.isArray(r.products)) continue;
      out[k] = {
        company: r.company,
        fanpageUrl: typeof r.fanpageUrl === 'string' ? r.fanpageUrl : '',
        products: r.products.filter((x): x is string => typeof x === 'string'),
        priceRange: typeof r.priceRange === 'string' ? r.priceRange : '',
        sellingPoints: Array.isArray(r.sellingPoints) ? r.sellingPoints.filter((x): x is string => typeof x === 'string') : [],
        insights: Array.isArray(r.insights) ? r.insights.filter((x): x is string => typeof x === 'string') : [],
        generatedAt: typeof r.generatedAt === 'string' ? r.generatedAt : '',
        source:
          r.source === 'live-ai' ||
          r.source === 'live-scrape' ||
          r.source === 'pasted-ai'
            ? r.source
            : 'demo-sample',
        sourceLabel: typeof r.sourceLabel === 'string' ? r.sourceLabel : 'Demo Sample',
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function saveIntel(intel: ClientIntel): void {
  const map = loadIntelMap();
  map[key(intel.company)] = intel;
  safeSet('local', INTEL_STORAGE_KEY, JSON.stringify(map));
}

export function findIntel(map: IntelMap, company: string): ClientIntel | undefined {
  return map[key(company)];
}

/* ---------- A3 Self-learning (derived from A4 records) ---------- */

export interface KnowledgeLevel {
  level: number;
  recordCount: number;
  /** Progress toward the next level, 0-100. */
  progressPct: number;
  recordsToNext: number;
  topPains: string[];
  changelog: Array<{ recordId: string; company: string; stage: MeetingRecord['stage']; at: string }>;
}

const RECORDS_PER_LEVEL = 2;
const MAX_LEVEL = 10;

export function computeKnowledgeLevel(records: MeetingRecord[], deals: Deal[]): KnowledgeLevel {
  const recordCount = records.length;
  const level = Math.min(MAX_LEVEL, 1 + Math.floor(recordCount / RECORDS_PER_LEVEL));
  const into = recordCount % RECORDS_PER_LEVEL;
  const progressPct = level >= MAX_LEVEL ? 100 : Math.round((into / RECORDS_PER_LEVEL) * 100);
  const recordsToNext = level >= MAX_LEVEL ? 0 : RECORDS_PER_LEVEL - into;
  const counts = new Map<string, number>();
  for (const r of records) {
    for (const p of r.mom.painPoints) {
      const t = p.trim();
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  const topPains = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
  const dealName = (id: string) => deals.find((d) => d.id === id)?.company ?? id;
  const changelog = [...records]
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
    .slice(0, 3)
    .map((r) => ({ recordId: r.id, company: dealName(r.dealId), stage: r.stage, at: r.recordedAt }));
  return { level, recordCount, progressPct, recordsToNext, topPains, changelog };
}
