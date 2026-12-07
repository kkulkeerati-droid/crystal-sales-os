import type { BusinessPersona, IndustryPreset } from '@/lib/types';
import type { MeetingType } from './recordTypes';

/**
 * SAMPLE DEMO ONLY ("ดูตัวอย่างการทำงาน" tagged with "ข้อมูลตัวอย่าง").
 * STRICT RULE (§1.4 & §4.1): Must NEVER be imported or called by any audio upload,
 * live microphone recording, or empty-input fallback path.
 */
export function buildDemoTranscriptForPersona(
  persona: BusinessPersona,
  preset: IndustryPreset,
  meetingType: MeetingType
): string {
  const isCustomBrand =
    Boolean(persona.companyName.trim()) &&
    persona.companyName.trim() !== preset.persona.companyName;

  if (!isCustomBrand && meetingType === 'first_meeting') {
    return preset.record.demoTranscript;
  }

  const brand = persona.companyName.trim() || preset.persona.companyName;
  const product =
    persona.productService.trim() || preset.persona.productService;
  const uvp = persona.uniqueValue.trim() || preset.persona.uniqueValue;
  const obj =
    persona.commonObjections.trim().split(',')[0]?.trim() ||
    preset.roleplay.sampleObjection;
  const price = persona.priceRange.trim() || preset.persona.priceRange;

  if (meetingType === 'proposal_meeting') {
    return [
      `เซลส์ (${brand}): สวัสดีครับ${preset.record.demoContact} วันนี้ขอทบทวนใบเสนอราคา ${product} ช่วงงบ ${price} (${preset.taxBadge}) ครับ`,
      `ลูกค้า: ครับ ทางเราดูข้อเสนอแล้วสนใจมาก แต่ยังมีข้อกังวลเรื่อง "${obj}" และอยากยืนยันเงื่อนไข "${preset.paymentTerms}" ครับ`,
      `เซลส์: เข้าใจเลยครับ จุดเด่นของเราคือ ${uvp} พร้อมรับประกันความคุ้มค่าตามข้อตกลงในเอกสารครบถ้วนครับ`,
      `ลูกค้า: ถ้าเงื่อนไขชัดเจนแบบนี้ พร้อมนัดยืนยันสั่งซื้อและส่งเอกสารภายในวันศุกร์นี้ครับ`,
    ].join('\n');
  }

  return preset.record.demoTranscript;
}
