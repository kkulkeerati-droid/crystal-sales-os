import { INDUSTRY_PRESETS_PART_1 } from './presets/part1';
import { INDUSTRY_PRESETS_PART_2 } from './presets/part2';
import { INDUSTRY_PRESETS_PART_3 } from './presets/part3';
import { INDUSTRY_PRESETS_PART_4 } from './presets/part4';
import type {
  BusinessPersona,
  CallFeedItem,
  Deal,
  IndustryCategory,
  IndustryPreset,
} from './types';

export const INDUSTRY_PRESETS: IndustryPreset[] = [
  ...INDUSTRY_PRESETS_PART_1,
  ...INDUSTRY_PRESETS_PART_2,
  ...INDUSTRY_PRESETS_PART_3,
  ...INDUSTRY_PRESETS_PART_4,
].sort((a, b) => a.order - b.order);

export const INDUSTRY_CATEGORIES: Array<{
  id: 'all' | IndustryCategory;
  label: string;
}> = [
  { id: 'all', label: `ทั้งหมด (${INDUSTRY_PRESETS.length})` },
  { id: 'tech_service', label: 'Tech / กฎหมาย / การศึกษา / FM' },
  { id: 'health_beauty', label: 'คลินิก / รพ. / สัตว์เลี้ยง / ประกัน' },
  { id: 'property_auto', label: 'อสังหาฯ / รับเหมา / EV' },
  { id: 'manufacturing_b2b', label: 'โรงงาน / เกษตร / ชิปปิ้ง / MRO' },
  { id: 'commerce_events', label: 'แฟรนไชส์ / โรงแรม / หรู / สื่อ' },
];

export function isoDateOffset(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function resolveActivePreset(persona: BusinessPersona): IndustryPreset {
  if (persona.presetId) {
    const exact = INDUSTRY_PRESETS.find((p) => p.id === persona.presetId);
    if (exact) return exact;
  }

  const haystack = `${persona.industry} ${persona.productService} ${persona.companyName}`.toLowerCase();
  if (haystack.trim()) {
    let bestMatch: IndustryPreset | null = null;
    let bestScore = 0;

    for (const preset of INDUSTRY_PRESETS) {
      let score = 0;
      for (const kw of preset.keywords) {
        if (haystack.includes(kw.toLowerCase())) {
          score += kw.length;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestMatch = preset;
      }
    }

    if (bestMatch && bestScore > 0) {
      return bestMatch;
    }
  }

  return INDUSTRY_PRESETS[0];
}

export function buildDealsFromPreset(preset: IndustryPreset): Deal[] {
  const dayOffsets = [-1, 0, 2, 5];
  return preset.sampleDeals.map((seed, idx) => ({
    id: `preset-${preset.id}-${idx + 1}`,
    company: seed.company,
    contactName: seed.contactName,
    contactRole: seed.contactRole,
    phone: seed.phone,
    email: seed.email,
    temp: seed.temp,
    stage: seed.stage,
    value: seed.value,
    owner: seed.owner,
    lastContactDate: isoDateOffset(-3 - idx),
    nextFollowUpDate: isoDateOffset(dayOffsets[idx] ?? 2),
    isOverdue: seed.isOverdue,
    source: seed.source,
    painPoints: seed.painPoints,
    objection: seed.objection,
    preMeetingBrief: seed.preMeetingBrief,
    nextBestActions: seed.nextBestActions,
    rebuttal: seed.rebuttal,
    notes: seed.notes,
  }));
}

export function buildCallFeedFromPreset(preset: IndustryPreset): CallFeedItem[] {
  const timestamps = ['09:40 น.', '11:15 น.', '13:50 น.', '15:20 น.'];
  const durations = [385, 312, 468, 195];
  const scores = [85, 78, 69, 62];

  return preset.sampleDeals.slice(0, 4).map((seed, idx) => ({
    id: `call-${preset.id}-${idx + 1}`,
    repName: seed.owner,
    company: seed.company,
    contactName: seed.contactName,
    durationSec: durations[idx] ?? 300,
    timestamp: timestamps[idx] ?? '14:00 น.',
    temp: seed.temp,
    score: scores[idx] ?? 75,
    summary: seed.preMeetingBrief,
    keyObjection: seed.objection,
    momHighlight: seed.nextBestActions.friendly,
  }));
}
