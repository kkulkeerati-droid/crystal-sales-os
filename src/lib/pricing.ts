export function formatQuoteNo(now: Date = new Date(), seq = 1): string {
  const safeDate =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const year = safeDate.getFullYear();
  const safeSeq = Math.max(
    1,
    Math.floor(typeof seq === 'number' && Number.isFinite(seq) ? seq : 1)
  );
  const padded = String(safeSeq).padStart(4, '0');
  return `QT-${year}-${padded}`;
}

/**
 * Allocates the next non-colliding sequential quotation number for a calendar year.
 * Scanning both existing deal quote numbers and any persisted year counter prevents
 * duplicates across CSV imports, presets, and new deals prepended at index 0.
 */
export function allocateQuoteNumber(
  existingQuoteNos: Iterable<string | undefined>,
  now: Date = new Date(),
  persistedLastSeq = 0
): { quoteNo: string; seq: number; year: number } {
  const safeDate =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const year = safeDate.getFullYear();
  const prefix = `QT-${year}-`;

  let maxSeq =
    typeof persistedLastSeq === 'number' &&
    Number.isFinite(persistedLastSeq) &&
    persistedLastSeq > 0
      ? Math.floor(persistedLastSeq)
      : 0;

  for (const quote of existingQuoteNos) {
    if (!quote || !quote.startsWith(prefix)) continue;
    const rawNum = Number.parseInt(quote.slice(prefix.length), 10);
    if (Number.isFinite(rawNum) && rawNum > maxSeq) {
      maxSeq = rawNum;
    }
  }

  const nextSeq = maxSeq + 1;
  return {
    quoteNo: formatQuoteNo(safeDate, nextSeq),
    seq: nextSeq,
    year,
  };
}

export function defaultValidUntil(now: Date = new Date(), days = 30): string {
  const safeDate =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const safeDays =
    typeof days === 'number' && Number.isFinite(days) ? Math.floor(days) : 30;

  const target = new Date(
    safeDate.getFullYear(),
    safeDate.getMonth(),
    safeDate.getDate()
  );
  target.setDate(target.getDate() + safeDays);

  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function clampDiscountPct(raw: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.min(100, Math.max(0, raw));
}

export interface MarginGuardInput {
  value: number;
  discountPct: number;
  floor?: number;
}

export interface MarginGuardResult {
  level: 'ok' | 'warn' | 'danger';
  discountPct: number;
  discountedValue: number;
  discountAmount: number;
  messages: string[];
  giveGet: string[];
}

const GIVE_GET_SUGGESTIONS: readonly string[] = [
  'แลกส่วนลดกับการชำระเงินล่วงหน้าเต็มจำนวน (Upfront 100%) ภายใน 7 วัน',
  'ขอปรับสัญญาเป็นรายปี (12 เดือน) หรือยืนยันใบสั่งซื้อ (PO) ภายในสิ้นเดือนนี้',
  'ปรับลดขอบเขตงานเสริมนอกแพ็กเกจ หรือขอสิทธิ์ทำ Case Study ร่วมกัน',
];

export function marginGuard(input: MarginGuardInput): MarginGuardResult {
  const safeValue =
    typeof input.value === 'number' &&
    Number.isFinite(input.value) &&
    input.value > 0
      ? input.value
      : 0;

  const discountPct = clampDiscountPct(input.discountPct);
  const discountedValue =
    Math.round(safeValue * (1 - discountPct / 100) * 100) / 100;
  const discountAmount = Math.round((safeValue - discountedValue) * 100) / 100;

  const hasFloor =
    typeof input.floor === 'number' &&
    Number.isFinite(input.floor) &&
    input.floor > 0;
  const belowFloor = hasFloor && discountedValue < (input.floor as number);
  const exceedsStandardDiscount = discountPct > 10;

  const messages: string[] = [];
  if (belowFloor) {
    messages.push(
      'ราคาสุทธิหลังหักส่วนลดต่ำกว่าราคาขั้นต่ำ (Floor) ที่กำหนด เสี่ยงกระทบกำไรขั้นต้น'
    );
  }
  if (exceedsStandardDiscount) {
    const displayPct = Number(discountPct.toFixed(2));
    messages.push(
      `ส่วนลด ${displayPct}% เกินเกณฑ์มาตรฐาน 10% แนะนำขอเงื่อนไขแลกเปลี่ยน (Give-Get) ก่อนอนุมัติ`
    );
  }

  const level: 'ok' | 'warn' | 'danger' = belowFloor
    ? 'danger'
    : exceedsStandardDiscount
    ? 'warn'
    : 'ok';

  return {
    level,
    discountPct,
    discountedValue,
    discountAmount,
    messages,
    giveGet: level === 'ok' ? [] : [...GIVE_GET_SUGGESTIONS],
  };
}

export interface CostOfInactionResult {
  month3: number;
  month6: number;
  month12: number;
}

export function calculateCostOfInaction(
  monthlyLoss: number
): CostOfInactionResult {
  const safeMonthly =
    typeof monthlyLoss === 'number' &&
    Number.isFinite(monthlyLoss) &&
    monthlyLoss > 0
      ? monthlyLoss
      : 0;
  return {
    month3: safeMonthly * 3,
    month6: safeMonthly * 6,
    month12: safeMonthly * 12,
  };
}
