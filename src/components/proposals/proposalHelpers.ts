import {
  STAGE_LABELS,
  formatPercent,
  formatThaiDate,
  formatThb,
} from '@/lib/formatters';
import type {
  CostOfInactionResult,
  MarginGuardResult,
} from '@/lib/pricing';
import type {
  AiMode,
  BusinessPersona,
  Deal,
  IndustryPreset,
} from '@/lib/types';

export type TierKey = 'standard' | 'recommended' | 'enterprise';

export interface QuotationTier {
  key: TierKey;
  name: string;
  badge?: string;
  multiplier: number;
  price: number;
  deliverables: string[];
  timeline: string;
}

export interface ProposalFinancials {
  listPrice: number;
  discountPct: number;
  discountAmount: number;
  subtotal: number;
  vat: number;
  isVatExempt: boolean;
  grandTotal: number;
  adjustmentLabel: string;
  adjustmentAmount: number;
  netLabel: string;
  netAmount: number;
  brand: string;
  product: string;
}

export function buildTiersForBaseValue(
  baseValue: number,
  preset: IndustryPreset
): QuotationTier[] {
  const safeBase =
    typeof baseValue === 'number' && Number.isFinite(baseValue) && baseValue >= 0
      ? baseValue
      : preset.defaultDealValue;

  return preset.proposalTiers.map((tpl) => {
    const rawPrice =
      tpl.multiplier === 1
        ? safeBase
        : Math.round(safeBase * tpl.multiplier);

    return {
      key: tpl.key,
      name: tpl.name,
      badge: tpl.badge,
      multiplier: tpl.multiplier,
      price: Math.max(0, rawPrice),
      deliverables: tpl.deliverables,
      timeline: tpl.timeline,
    };
  });
}

export function computeProposalFinancials(
  guard: MarginGuardResult,
  listPrice: number,
  preset: IndustryPreset,
  persona: BusinessPersona
): ProposalFinancials {
  const subtotal = Math.max(0, Math.round(guard.discountedValue));
  const isVatExempt = preset.taxMode === 'vat_exempt';
  const vat = isVatExempt ? 0 : Math.round(subtotal * 0.07);
  const grandTotal = subtotal + vat;

  let adjustmentLabel = '';
  let adjustmentAmount = 0;
  let netLabel = '';
  let netAmount = grandTotal;

  if (preset.taxMode === 'vat7_tax200') {
    adjustmentLabel = 'ประหยัดภาษีนิติบุคคล (สิทธิ์หักรายจ่าย 200%)';
    adjustmentAmount = Math.round(subtotal * 0.2);
    netLabel = 'ต้นทุนสุทธิหลังหักสิทธิ์ภาษี 200%';
    netAmount = Math.max(0, subtotal - adjustmentAmount);
  } else if (preset.taxMode === 'vat7_wht3') {
    adjustmentLabel = 'หัก ณ ที่จ่าย 3% (ค่าบริการ/จ้างทำของ)';
    adjustmentAmount = Math.round(subtotal * 0.03);
    netLabel = 'ยอดโอนชำระสุทธิหลังหัก ณ ที่จ่าย 3%';
    netAmount = Math.max(0, grandTotal - adjustmentAmount);
  } else if (preset.taxMode === 'vat7_wht1') {
    adjustmentLabel = 'หัก ณ ที่จ่าย 1% (ค่าขนส่งตามกฎหมาย)';
    adjustmentAmount = Math.round(subtotal * 0.01);
    netLabel = 'ยอดโอนชำระสุทธิหลังหัก ณ ที่จ่าย 1%';
    netAmount = Math.max(0, grandTotal - adjustmentAmount);
  } else if (preset.taxMode === 'vat_exempt') {
    adjustmentLabel = preset.taxBadge;
    adjustmentAmount = 0;
    netLabel = 'ยอดชำระสุทธิ (ยกเว้น VAT 7%)';
    netAmount = subtotal;
  } else {
    adjustmentLabel = 'ภาษีมูลค่าเพิ่ม 7% ตามมาตรฐานใบกำกับภาษี';
    adjustmentAmount = 0;
    netLabel = 'ยอดชำระรวมสุทธิ';
    netAmount = grandTotal;
  }

  return {
    listPrice: Math.max(0, listPrice),
    discountPct: guard.discountPct,
    discountAmount: Math.max(0, Math.round(guard.discountAmount)),
    subtotal,
    vat,
    isVatExempt,
    grandTotal,
    adjustmentLabel,
    adjustmentAmount,
    netLabel,
    netAmount,
    brand: persona.companyName.trim() || preset.persona.companyName,
    product: persona.productService.trim() || preset.persona.productService,
  };
}

export interface BuildMarkdownParams {
  quotationNo: string;
  issueDate: Date;
  validUntil: string;
  deal: Deal;
  preset: IndustryPreset;
  activeTier: QuotationTier;
  financials: ProposalFinancials;
  executiveSummary: string;
  rebuttalText: string;
  monthlyLoss: number;
  coi: CostOfInactionResult;
  showTaxBenefit: boolean;
  aiSource: AiMode;
}

export function buildProposalMarkdown(params: BuildMarkdownParams): string {
  const {
    quotationNo,
    issueDate,
    validUntil,
    deal,
    preset,
    activeTier,
    financials,
    executiveSummary,
    rebuttalText,
    monthlyLoss,
    coi,
    showTaxBenefit,
    aiSource,
  } = params;

  const lines: string[] = [
    `# ใบเสนอราคาและข้อเสนอโครงการ (${quotationNo})`,
    ``,
    `- **ผู้เสนอราคา:** ${financials.brand}`,
    `- **เสนอต่อ:** ${deal.company} (${deal.contactName} — ${deal.contactRole})`,
    `- **อีเมล / โทรศัพท์:** ${deal.email} / ${deal.phone}`,
    `- **วันที่ออกเอกสาร:** ${formatThaiDate(issueDate)}`,
    `- **ใช้ได้ถึง:** ${formatThaiDate(validUntil)}`,
    `- **สถานะดีล:** ${STAGE_LABELS[deal.stage]}`,
    `- **แหล่งสร้างเนื้อหา:** ${
      aiSource === 'kie-ai' ? 'AI (Kie.ai)' : 'Smart Template'
    }`,
    ``,
    `## 1. บทสรุปผู้บริหาร (Executive Summary)`,
    executiveSummary,
    ``,
    `### ประเด็นปัญหาสำคัญที่แก้ไข`,
    ...deal.painPoints.map((pt) => `- ${pt}`),
    ``,
    `## 2. แพ็กเกจที่นำเสนอ: ${activeTier.name}`,
    `- **ระยะเวลาดำเนินการ:** ${activeTier.timeline}`,
    ...activeTier.deliverables.map((d) => `- ${d}`),
  ];

  if (monthlyLoss > 0) {
    lines.push(
      ``,
      `## 3. ต้นทุนความเสียโอกาสหากชะลอการตัดสินใจ (Cost of Inaction)`,
      `- ความสูญเสียต่อเดือนโดยประมาณ: ${formatThb(monthlyLoss)}`,
      `- สะสม 3 เดือน: ${formatThb(coi.month3)}`,
      `- สะสม 6 เดือน: ${formatThb(coi.month6)}`,
      `- สะสม 12 เดือน: ${formatThb(coi.month12)}`
    );
  }

  lines.push(
    ``,
    `## ${monthlyLoss > 0 ? '4' : '3'}. สรุปงบประมาณและเงื่อนไขภาษี (${
      preset.taxBadge
    })`,
    `- ราคาแพ็กเกจก่อนส่วนลด: ${formatThb(financials.listPrice)}`
  );

  if (financials.discountPct > 0) {
    lines.push(
      `- ส่วนลดพิเศษ (${formatPercent(
        financials.discountPct,
        2
      )}): -${formatThb(financials.discountAmount)}`
    );
  }

  lines.push(
    `- มูลค่าสุทธิก่อนภาษี: ${formatThb(financials.subtotal)}`,
    financials.isVatExempt
      ? `- ภาษีมูลค่าเพิ่ม: ยกเว้น VAT 7%`
      : `- ภาษีมูลค่าเพิ่ม (VAT 7%): ${formatThb(financials.vat)}`,
    `- **ยอดรวมทั้งสิ้น:** ${formatThb(financials.grandTotal)}`
  );

  if (showTaxBenefit && financials.adjustmentAmount > 0) {
    lines.push(
      `- ${financials.adjustmentLabel}: -${formatThb(
        financials.adjustmentAmount
      )}`,
      `- **${financials.netLabel}:** ${formatThb(financials.netAmount)}`
    );
  }

  lines.push(
    `- **เงื่อนไขการชำระเงิน:** ${preset.paymentTerms}`,
    ``,
    `## การรับประกันผลลัพธ์และแนวทางดูแลความเสี่ยง`,
    `- ประเด็นสำคัญ: ${deal.objection}`,
    `- แนวทางดูแล: ${rebuttalText}`,
    ``,
    `---`,
    `### ลงนามอนุมัติ`,
    `| ในนามผู้เสนอราคา (${financials.brand}) | ในนามลูกค้าอนุมัติสั่งซื้อ (${deal.company}) |`,
    `|---|---|`,
    `| ลงชื่อ: ________________________ | ลงชื่อ: ________________________ |`,
    `| วันที่: ____ / ____ / ________ | วันที่: ____ / ____ / ________ |`
  );

  return lines.join('\n');
}

export function buildCompanionMessages(params: {
  quotationNo: string;
  validUntil: string;
  deal: Deal;
  preset: IndustryPreset;
  activeTier: QuotationTier;
  financials: ProposalFinancials;
  rebuttalText: string;
}): { line: string; email: string } {
  const {
    quotationNo,
    validUntil,
    deal,
    preset,
    activeTier,
    financials,
    rebuttalText,
  } = params;

  const taxLine = financials.isVatExempt
    ? `ยอดสุทธิ ${formatThb(financials.grandTotal)} (${preset.taxBadge})`
    : `ยอดก่อน VAT ${formatThb(financials.subtotal)} (รวม VAT 7%: ${formatThb(
        financials.grandTotal
      )})`;

  const validThai = formatThaiDate(validUntil);

  return {
    line: [
      `สวัสดีครับ${deal.contactName}`,
      ``,
      `ขอส่งใบเสนอราคาเลขที่ ${quotationNo} สำหรับ ${deal.company} (${activeTier.name}) จาก ${financials.brand} ครับ`,
      `- ${taxLine}`,
      `- ระยะเวลา: ${activeTier.timeline}`,
      `- เงื่อนไขชำระเงิน: ${preset.paymentTerms}`,
      `- ยืนราคาถึงวันที่: ${validThai}`,
      ``,
      `หากต้องการปรับขอบเขตหรือยืนยันใบสั่งซื้อ แจ้งกลับทางแชทนี้ได้เลยครับ`,
    ].join('\n'),
    email: [
      `Subject: ข้อเสนอและใบเสนอราคา (${quotationNo}) — ${deal.company}`,
      ``,
      `เรียน ${deal.contactName} (${deal.contactRole})`,
      ``,
      `ตามที่ได้หารือร่วมกันเกี่ยวกับแนวทางดูแลเรื่อง "${
        deal.painPoints[0] || preset.coldEmail.hookPainFallback
      }" ทาง ${financials.brand} ขอส่งใบเสนอราคาเลขที่ ${quotationNo} (${
        activeTier.name
      }) มูลค่า ${taxLine} มาเพื่อพิจารณาครับ`,
      ``,
      `ขอบเขตการส่งมอบหลัก:`,
      ...activeTier.deliverables.slice(0, 3).map((item) => `- ${item}`),
      `- แนวทางดูแลความเสี่ยง: ${rebuttalText}`,
      ``,
      `เงื่อนไขชำระเงิน: ${preset.paymentTerms}`,
      `ใบเสนอราคานี้ใช้ได้ถึงวันที่ ${validThai}`,
      ``,
      `ขอแสดงความนับถือ`,
      `ทีมที่ปรึกษา ${financials.brand}`,
    ].join('\n'),
  };
}
