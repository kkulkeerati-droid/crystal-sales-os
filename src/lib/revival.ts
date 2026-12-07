import type { Deal } from './types';

export type RevivalDayKey = 'day3' | 'day7' | 'day14';

export const REVIVAL_TAB_LABELS: Record<RevivalDayKey, string> = {
  day3: 'วันที่ 3 (ให้คุณค่า)',
  day7: 'วันที่ 7 (ถามความคืบหน้า)',
  day14: 'วันที่ 14 (ปิดแฟ้มอย่างสุภาพ)',
};

const HONORIFIC_PREFIX_RE = /^(คุณ|นพ\.|พญ\.|ดร\.|ผศ\.|รศ\.|ศ\.|อาจารย์|อ\.)/;

export function formatThaiSalutation(rawName?: string): string {
  const trimmed = rawName?.trim() ?? '';
  if (!trimmed || trimmed === '-') {
    return 'คุณลูกค้า';
  }
  if (HONORIFIC_PREFIX_RE.test(trimmed)) {
    return trimmed;
  }
  return `คุณ${trimmed}`;
}

export function revivalTemplates(
  d: Pick<Deal, 'contactName' | 'company'> & Partial<Deal>
): Record<RevivalDayKey, string> {
  const salutation = formatThaiSalutation(d?.contactName);
  const company = d?.company?.trim() || 'ทางบริษัท';

  return {
    day3: `สวัสดีครับ ${salutation} ขอส่งแนวทางลดขั้นตอนงานขายและกรณีศึกษาที่ใกล้เคียงกับโจทย์ของ ${company} มาให้เผื่อใช้ประกอบการพิจารณาภายในทีมครับ หากต้องการข้อมูลส่วนใดเพิ่มเติมแจ้งได้เลยนะครับ`,
    day7: `สวัสดีครับ ${salutation} ขออนุญาตติดตามความคืบหน้าข้อเสนอของ ${company} ครับ ไม่แน่ใจว่าทางทีมได้พิจารณาเบื้องต้นแล้วติดประเด็นเรื่องขอบเขตงานหรืองบประมาณส่วนไหนไหมครับ ยินดีปรับรายละเอียดให้สอดคล้องกับแผนงานของทีมครับ`,
    day14: `สวัสดีครับ ${salutation} เข้าใจว่าช่วงนี้ทาง ${company} อาจมีภารกิจเร่งด่วนอื่นที่ต้องดูแลก่อน ขออนุญาตพักการติดตามรอบนี้ไว้ชั่วคราวเพื่อไม่ให้รบกวนเวลาครับ หากพร้อมกลับมาดูแผนงานเมื่อไหร่ ทักแจ้งได้ตลอดเลยนะครับ ยินดีดูแลเต็มที่ครับ`,
  };
}
