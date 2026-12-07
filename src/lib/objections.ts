import type { BusinessPersona, IndustryPreset } from './types';

export interface ObjectionCheatItem {
  id: string;
  category: string;
  rebuttal: string;
  source: 'preset' | 'persona';
  percentage?: number;
  winRateWhenHandled?: number;
}

function normalizeKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function splitCustomObjections(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\n/|•]+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
}

function buildPersonaRebuttal(
  objection: string,
  persona: BusinessPersona,
  preset: IndustryPreset
): string {
  const brand = persona.companyName.trim() || preset.persona.companyName;
  const uvp = persona.uniqueValue.trim() || preset.persona.uniqueValue;
  const caseTitle = preset.productSuggestion.caseStudyTitle;
  const caseOutcome = preset.productSuggestion.caseStudyOutcome;
  const lower = objection.toLowerCase();

  if (/ราคา|แพง|งบ|ลด|ส่วนลด|budget|price/.test(lower)) {
    return `เข้าใจเรื่องการคุมงบครับ ทาง ${brand} จึงออกแบบให้วัดความคุ้มค่าได้จริง (${preset.coldEmail.roiMetricText}) พร้อมเงื่อนไข ${preset.paymentTerms} (${preset.taxBadge}) โดยจุดเด่นคือ ${uvp}`;
  }

  if (/เวลา|ยุ่ง|ไม่ว่าง|ช้า|ไตรมาส|รอ|timing/.test(lower)) {
    return `เข้าใจเลยครับว่าช่วงนี้ทีมมีงานแน่น เราจึงออกแบบให้เริ่มแบบไม่กระทบงานประจำ พร้อมตัวอย่าง ${caseTitle} (${caseOutcome}) ขอเริ่มจากขั้นตอนสั้น ๆ ก่อนได้ครับ`;
  }

  if (/คู่แข่ง|เจ้าอื่น|ใช้อยู่|เดิม|line|excel/.test(lower)) {
    return `ดีมากเลยครับที่มีระบบเดิมใช้อยู่ จุดที่ ${brand} ช่วยเสริมให้แตกต่างคือ ${uvp} จากเคส ${caseTitle} พบว่า ${caseOutcome} ลองเทียบเฉพาะจุดที่ยังติดขัดก่อนได้ครับ`;
  }

  return `เข้าใจความกังวลเรื่อง "${objection}" ครับ จุดที่ลูกค้ากลุ่ม ${preset.label} มั่นใจใน ${brand} คือ ${uvp} โดยมีตัวอย่างจริงจาก ${caseTitle} (${caseOutcome})`;
}

export function buildObjectionCheatSheet(
  persona: BusinessPersona,
  preset: IndustryPreset
): ObjectionCheatItem[] {
  const items: ObjectionCheatItem[] = [];
  const seen = new Set<string>();

  // 1. Primary industry objections from activePreset.team.objectionHeatmap
  for (const stat of preset.team.objectionHeatmap) {
    const key = normalizeKey(stat.category);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `preset-${stat.id}`,
      category: stat.category,
      rebuttal: stat.sampleRebuttal,
      source: 'preset',
      percentage: stat.percentage,
      winRateWhenHandled: stat.winRateWhenHandled,
    });
  }

  // 2. Preset sample objection if distinct from heatmap items
  const sampleObj = preset.roleplay.sampleObjection.trim();
  if (sampleObj) {
    const sampleKey = normalizeKey(sampleObj);
    const alreadyCovered = Array.from(seen).some(
      (existing) => existing.includes(sampleKey) || sampleKey.includes(existing)
    );
    if (!alreadyCovered) {
      seen.add(sampleKey);
      items.push({
        id: `preset-sample-${preset.id}`,
        category: sampleObj,
        rebuttal: preset.roleplay.quickReplies[0],
        source: 'preset',
      });
    }
  }

  // 3. Custom objections from Business Persona
  const customList = splitCustomObjections(persona.commonObjections);
  customList.forEach((rawObj, idx) => {
    const key = normalizeKey(rawObj);
    if (!key) return;
    const alreadyCovered = Array.from(seen).some(
      (existing) => existing.includes(key) || key.includes(existing)
    );
    if (alreadyCovered) return;
    seen.add(key);
    items.push({
      id: `persona-obj-${idx + 1}`,
      category: rawObj,
      rebuttal: buildPersonaRebuttal(rawObj, persona, preset),
      source: 'persona',
    });
  });

  return items;
}
