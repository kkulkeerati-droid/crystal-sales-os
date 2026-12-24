import { normalizeHttpsUrl } from '@/lib/migrations';
import type {
  BusinessPersona,
  Deal,
  IndustryPreset,
  KnowledgeBase,
  PrepBrief,
  PrepBriefItem,
} from '@/lib/types';
import { matchProductsAndCaseStudies } from './matcher';

export interface BuildPreMeetingResearchInput {
  company: string;
  url?: string;
  pastedNotes?: string;
  deal?: Deal | null;
  persona: BusinessPersona;
  preset: IndustryPreset;
  knowledge: KnowledgeBase;
}

const DOMAIN_HINTS: Array<{ pattern: RegExp; label: string; pain: string }> = [
  {
    pattern: /clinic|aesthetic|beauty|med|dental|derma|wellness|skin/,
    label: 'ธุรกิจคลินิก / สุขภาพและความงาม',
    pain: 'อัตราการตอบแชทและติดตามนัดลูกค้าเก่าช่วงนอกเวลาทำการอาจตกหล่น',
  },
  {
    pattern: /logistic|cargo|freight|transport|express|shipping|supply/,
    label: 'ธุรกิจโลจิสติกส์ / ขนส่งและซัพพลายเชน',
    pain: 'ข้อมูลทีมขายภาคสนามกับฝ่ายปฏิบัติการมักแยกไฟล์ ทำให้ผู้บริหารเห็น Pipeline ล่าช้า',
  },
  {
    pattern: /solar|energy|power|electric|engineering|factory|mfg|food|pack|auto/,
    label: 'ธุรกิจ B2B โรงงาน / วิศวกรรม / อุตสาหกรรม',
    pain: 'รอบการขายหลายเดือนมีหลาย Touchpoint และติดขั้นตอนอนุมัติจัดซื้อ-เงื่อนไขเครดิต',
  },
  {
    pattern: /tech|soft|cloud|saas|digital|ai|data|app|erp|crm/,
    label: 'ธุรกิจเทคโนโลยี / ซอฟต์แวร์องค์กร',
    pain: 'ลูกค้าต้องการเห็นหลักฐาน ROI ชัดเจนและความพร้อมด้านการเชื่อมระบบ/ความปลอดภัยข้อมูล',
  },
  {
    pattern: /shop|store|mart|retail|commerce|mall|trade/,
    label: 'ธุรกิจค้าปลีก / อีคอมเมิร์ซ / ตัวแทนจำหน่าย',
    pain: 'ฐานข้อมูลลูกค้าแยกหลายสาขา/ช่องทาง ทำให้ติดตามซื้อซ้ำไม่ต่อเนื่อง',
  },
];

function extractDomainContext(normalizedUrl: string): {
  hostname: string;
  tldNote: string;
  sectorHint?: { label: string; pain: string };
} | null {
  if (!normalizedUrl) return null;
  try {
    const parsed = new URL(normalizedUrl);
    const hostname = parsed.hostname.replace(/^www\./i, '');
    const lower = hostname.toLowerCase();
    const tldNote = lower.endsWith('.co.th')
      ? 'โดเมนนิติบุคคลไทย (.co.th)'
      : lower.endsWith('.ac.th') || lower.endsWith('.or.th')
      ? 'โดเมนหน่วยงาน/องค์กรไทย'
      : lower.endsWith('.th')
      ? 'โดเมนประเทศไทย (.th)'
      : 'โดเมนสากล';
    const sectorHint = DOMAIN_HINTS.find((h) => h.pattern.test(lower));
    return { hostname, tldNote, sectorHint };
  } catch {
    return null;
  }
}

function splitNoteLines(pastedNotes: string): string[] {
  return pastedNotes
    .split(/\r?\n|[•·]|(?<=[.!?])\s+/)
    .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 6);
}

function dedupeItems(items: PrepBriefItem[], limit: number): PrepBriefItem[] {
  const seen = new Set<string>();
  const out: PrepBriefItem[] = [];
  for (const item of items) {
    const key = item.text.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

export function buildPreMeetingResearch(
  input: BuildPreMeetingResearchInput
): PrepBrief {
  const company = input.company.trim() || input.deal?.company || 'ลูกค้าเป้าหมาย';
  const urlRes = normalizeHttpsUrl(input.url ?? '');
  const cleanUrl = urlRes.valid && urlRes.value ? urlRes.value : undefined;
  const domainInfo = cleanUrl ? extractDomainContext(cleanUrl) : null;
  const rawNotes = (input.pastedNotes ?? '').trim();
  const noteLines = rawNotes ? splitNoteLines(rawNotes) : [];

  const { deal, persona, preset, knowledge } = input;
  const brand = persona.companyName.trim() || preset.persona.companyName;
  const uvp = persona.uniqueValue.trim() || preset.persona.uniqueValue;

  const snapshot: PrepBriefItem[] = [];
  const likelyPains: PrepBriefItem[] = [];
  const talkingPoints: PrepBriefItem[] = [];
  const questionsToAsk: PrepBriefItem[] = [];

  // 1. Pasted Notes (highest fidelity, source: 'pasted', confidence: 'high')
  if (noteLines.length > 0) {
    const painRegex =
      /ปัญหา|ช้า|ไม่ทัน|เสีย|ขาด|หาย|กังวล|กระจัดกระจาย|ซ้ำ|ตกหล่น|ต้นทุน|แพง|ยาก|ติด/;
    const goalRegex = /ต้องการ|อยาก|เป้า|ขยาย|เพิ่ม|ลด|ปรับ|แผน|งบ|สาขา|ทีม/;

    for (const line of noteLines.slice(0, 8)) {
      if (painRegex.test(line)) {
        likelyPains.push({
          text: line,
          source: 'pasted',
          confidence: 'high',
        });
      } else if (goalRegex.test(line)) {
        snapshot.push({
          text: `เป้าหมาย/บริบทจากข้อความที่วาง: ${line}`,
          source: 'pasted',
          confidence: 'high',
        });
      } else {
        snapshot.push({
          text: line,
          source: 'pasted',
          confidence: 'high',
        });
      }
    }

    if (snapshot.length === 0) {
      snapshot.push({
        text: `ข้อมูลบริษัท ${company} จากข้อความที่วาง: ${noteLines[0]}`,
        source: 'pasted',
        confidence: 'high',
      });
    }

    if (likelyPains.length === 0) {
      likelyPains.push({
        text: `ประเด็นสำคัญที่ต้องเจาะลึกจากบันทึกของทีม: ${noteLines[0]}`,
        source: 'pasted',
        confidence: 'high',
      });
    }

    const primaryNoteSignal = likelyPains[0]?.text || noteLines[0];
    talkingPoints.push({
      text: `เชื่อมจุดขายของ ${brand} (${uvp}) เข้ากับประเด็น "${primaryNoteSignal.slice(0, 72)}" โดยตรง`,
      source: 'pasted',
      confidence: 'high',
    });

    questionsToAsk.push({
      text: `จากบริบทที่ระบุว่า "${primaryNoteSignal.slice(0, 64)}" ปัจจุบันส่งผลกระทบต่อยอดขายหรือชั่วโมงทำงานของทีมมากน้อยแค่ไหน`,
      source: 'pasted',
      confidence: 'high',
    });
  }

  // 2. Linked CRM Deal context (if linked)
  if (deal) {
    snapshot.push({
      text: `ข้อมูลใน CRM: ผู้ติดต่อ ${deal.contactName} (${deal.contactRole}) · มูลค่าประเมิน ${deal.value.toLocaleString('th-TH')} บาท`,
      source: 'pasted',
      confidence: 'high',
    });
    for (const pt of deal.painPoints.slice(0, 2)) {
      likelyPains.push({
        text: pt,
        source: 'pasted',
        confidence: 'high',
      });
    }
    if (deal.objection) {
      talkingPoints.push({
        text: `เตรียมคำตอบรับมือข้อโต้แย้งเดิมใน CRM ("${deal.objection}"): ${deal.rebuttal}`,
        source: 'pasted',
        confidence: 'high',
      });
    }
  }

  // 3. URL domain context (NEVER claim live web fetch; source: 'url', confidence: 'medium')
  if (domainInfo && cleanUrl) {
    snapshot.push({
      text: `โดเมนอ้างอิง ${domainInfo.hostname} (${domainInfo.tldNote}) — ระบบ Static ไม่ได้ดึงหน้าเว็บสดจากอินเทอร์เน็ต`,
      source: 'url',
      confidence: 'medium',
    });
    if (domainInfo.sectorHint) {
      snapshot.push({
        text: `โครงสร้างชื่อโดเมนสอดคล้องกับ${domainInfo.sectorHint.label}`,
        source: 'url',
        confidence: 'medium',
      });
      likelyPains.push({
        text: domainInfo.sectorHint.pain,
        source: 'url',
        confidence: 'medium',
      });
    }
    talkingPoints.push({
      text: `เปิดบทสนทนาด้วยการทวนบริบทธุรกิจบนเว็บไซต์ ${domainInfo.hostname} และยืนยันเป้าหมายหลักของทีมผู้บริหาร`,
      source: 'url',
      confidence: 'medium',
    });
    questionsToAsk.push({
      text: `ช่องทางหน้าเว็บไซต์ ${domainInfo.hostname} ปัจจุบันส่ง Lead เข้าให้ทีมขายติดตามต่ออย่างไร และมีจุดไหนที่ตกหล่นบ้าง`,
      source: 'url',
      confidence: 'medium',
    });
  }

  // 4. Hypothesis items (ALWAYS clearly labeled source: 'hypothesis', confidence: 'low', needsVerification: true)
  if (snapshot.length === 0) {
    snapshot.push({
      text: `บริษัท ${company} คาดว่าอยู่ในกลุ่มเป้าหมายใกล้เคียงกับ ${preset.label} (ยังไม่มีข้อความอ้างอิงจากหน้าเว็บหรือแชท)`,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    });
  } else if (noteLines.length === 0) {
    snapshot.push({
      text: `คาดการณ์โครงสร้างผู้มีอำนาจตัดสินใจในกลุ่ม ${preset.label}: เจ้าของกิจการ / ผู้อำนวยการฝ่าย / จัดซื้อ`,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    });
  }

  likelyPains.push(
    {
      text: preset.coldEmail.hookPainFallback,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    },
    {
      text: `ความเสี่ยงจากการติดตามลูกค้าไม่ต่อเนื่องหรือขาดข้อมูลรวมศูนย์ใน ${company}`,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    }
  );

  talkingPoints.push(
    {
      text: `นำเสนอผลลัพธ์เชิงตัวเลข: ${preset.coldEmail.roiMetricText}`,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    },
    {
      text: `อธิบายแนวทางแก้ข้อกังวลยอดฮิตของกลุ่ม ${preset.label} (${preset.roleplay.sampleObjection}) ตั้งแต่นาทีแรก`,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    }
  );

  questionsToAsk.push(
    {
      text: `ปัจจุบัน ${company} ใช้เครื่องมือใดในการบันทึกการคุยและติดตามใบเสนอราคา และมีขั้นตอนใดที่ทีมบ่นว่าช้าที่สุด`,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    },
    {
      text: `หากสามารถลดปัญหาดังกล่าวได้ภายใน 30 วัน ตัวชี้วัดใดที่ผู้บริหารอยากเห็นเป็นอันดับแรก และกรอบงบประมาณอยู่ในช่วงใด`,
      source: 'hypothesis',
      confidence: 'low',
      needsVerification: true,
    }
  );

  // 5. Match suggested products & case studies via A3
  const painTextsForMatcher = likelyPains.map((p) => p.text);
  const matchResult = matchProductsAndCaseStudies({
    painPoints: painTextsForMatcher,
    deal,
    notes: rawNotes,
    persona,
    preset,
    knowledge,
  });

  // 6. Depth fill: detailed prompts appended after the real signals so that every section
  // is usable. They are hypotheses to verify, never claims about the client, and are added
  // after A3 matching so they do not influence product suggestions.
  const hypothesis = (text: string): PrepBriefItem => ({
    text,
    source: 'hypothesis',
    confidence: 'low',
    needsVerification: true,
  });
  const targetCustomer =
    persona.targetCustomer.trim() || preset.persona.targetCustomer;
  const commonObjections =
    persona.commonObjections.trim() || preset.persona.commonObjections;
  const offer = persona.productService.trim() || preset.persona.productService;

  snapshot.push(
    hypothesis(
      `โปรไฟล์ลูกค้าเป้าหมายของ ${brand} คือ "${targetCustomer}" ให้ตรวจก่อนนัดว่า ${company} ตรงกลุ่มนี้แค่ไหน ทั้งขนาดทีม จำนวนสาขา และช่องทางขายหลัก`
    ),
    hypothesis(
      `ผู้เกี่ยวข้องกับการตัดสินใจที่ควรระบุชื่อให้ได้: ผู้ใช้งานจริง ผู้อนุมัติงบ และฝ่ายจัดซื้อ/บัญชีของ ${company} พร้อมดูว่าใครสนับสนุนหรือคัดค้าน`
    ),
    hypothesis(
      `สิ่งที่ควรเช็กก่อนเข้าพบ: สินค้า/บริการหลักของ ${company} ความเคลื่อนไหวล่าสุดบนเพจหรือเว็บไซต์ รีวิวลูกค้า และประกาศรับสมัครงานที่สะท้อนแผนขยาย`
    ),
    hypothesis(
      `เป้าหมายของการนัดครั้งนี้: ยืนยันปัญหาหลัก 1-2 ข้อ รู้กรอบงบและกรอบเวลา และได้วันนัดขั้นถัดไปที่มีผู้มีอำนาจเข้าร่วม`
    )
  );
  likelyPains.push(
    hypothesis(
      `ผู้บริหารอาจมองไม่เห็นสถานะงานขายแบบเป็นปัจจุบัน ต้องรอทีมสรุปเอง ทำให้แก้ดีลที่เสี่ยงหลุดได้ช้า`
    ),
    hypothesis(
      `ข้อมูลและประวัติลูกค้าอาจอยู่กับพนักงานรายคน (แชทส่วนตัว ไฟล์แยก) เมื่อคนลาหรือออก การติดตามจึงขาดช่วง`
    ),
    hypothesis(
      `การตอบลูกค้าและส่งใบเสนอราคาอาจใช้เวลาต่างกันมากในแต่ละคน ทำให้เสียโอกาสให้เจ้าที่ตอบเร็วกว่า`
    ),
    hypothesis(
      `ข้อกังวลที่อาจเจอก่อนตัดสินใจซื้อ: ${commonObjections} ควรเตรียมหลักฐานหรือเคสอ้างอิงไว้ตอบ`
    )
  );
  talkingPoints.push(
    hypothesis(
      `เล่าจุดต่างของ ${brand} (${uvp}) ด้วยตัวอย่างก่อน-หลังที่จับต้องได้ แล้วถามว่าตัวอย่างนั้นใกล้กับสถานการณ์ของ ${company} หรือไม่`
    ),
    hypothesis(
      `อธิบาย ${offer} เฉพาะส่วนที่ตอบปัญหาที่ลูกค้ายืนยันแล้ว ไม่ไล่ฟีเจอร์ทั้งหมด`
    ),
    hypothesis(
      `เสนอเริ่มจากขอบเขตเล็กที่วัดผลได้ พร้อมตัวชี้วัดและระยะเวลาทดลองที่ตกลงร่วมกัน เพื่อลดความเสี่ยงในสายตาผู้อนุมัติ`
    ),
    hypothesis(
      `ปิดการนัดด้วยการสรุปสิ่งที่ได้ยิน ขั้นถัดไป ผู้รับผิดชอบทั้งสองฝั่ง และวันนัดที่ชัดเจน`
    )
  );
  questionsToAsk.push(
    hypothesis(
      `ช่วยเล่าขั้นตอนตั้งแต่มีลูกค้าทักเข้ามาจนปิดการขายของ ${company} ได้ไหม ขั้นไหนที่ลูกค้าหายบ่อยที่สุด`
    ),
    hypothesis(
      `ถ้าปัญหานี้ยังอยู่ต่ออีก 6 เดือน จะกระทบยอดขาย ต้นทุน หรือเวลาของทีมประมาณเท่าไร`
    ),
    hypothesis(
      `นอกจากคุณแล้ว ใครต้องร่วมตัดสินใจบ้าง และปกติการอนุมัติงบใช้ขั้นตอนและเวลานานแค่ไหน`
    ),
    hypothesis(
      `เคยลองแก้เรื่องนี้ด้วยวิธีหรือผู้ให้บริการอื่นมาก่อนไหม อะไรที่ยังไม่ตอบโจทย์`
    )
  );

  const suggestedProductNames = matchResult.products
    .slice(0, 3)
    .map((p) => p.name);
  const suggestedCaseStudyIds = matchResult.caseStudies
    .slice(0, 2)
    .map((c) => c.id);

  return {
    id: `prep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    company,
    ...(cleanUrl ? { url: cleanUrl } : {}),
    generatedAt: new Date().toISOString(),
    ...(deal?.id ? { dealId: deal.id } : {}),
    snapshot: dedupeItems(snapshot, 8),
    likelyPains: dedupeItems(likelyPains, 8),
    talkingPoints: dedupeItems(talkingPoints, 6),
    questionsToAsk: dedupeItems(questionsToAsk, 6),
    suggestedProductNames,
    suggestedCaseStudyIds,
  };
}

const SOURCE_LABELS: Record<PrepBriefItem['source'], string> = {
  pasted: 'ข้อความที่วาง',
  url: 'URL โดเมน',
  hypothesis: 'สมมติฐาน · ต้องยืนยัน',
};

const CONFIDENCE_LABELS: Record<PrepBriefItem['confidence'], string> = {
  high: 'ความมั่นใจสูง',
  medium: 'ความมั่นใจกลาง',
  low: 'ความมั่นใจต่ำ',
};

export function formatPrepBriefMarkdown(brief: PrepBrief): string {
  const formatSection = (title: string, items: PrepBriefItem[]) => [
    `## ${title}`,
    ...items.map(
      (item) =>
        `- [${SOURCE_LABELS[item.source]} | ${CONFIDENCE_LABELS[item.confidence]}] ${item.text}`
    ),
    '',
  ];

  return [
    `# Pre-Meeting Brief (A2): ${brief.company}`,
    brief.url ? `- เว็บไซต์: ${brief.url}` : '- เว็บไซต์: ไม่ได้ระบุ',
    `- สร้างเมื่อ: ${brief.generatedAt}`,
    '',
    ...formatSection('1. ภาพรวมลูกค้า (Snapshot)', brief.snapshot),
    ...formatSection('2. ปัญหาที่คาดว่าพบ (Likely Pains)', brief.likelyPains),
    ...formatSection('3. ประเด็นนำเสนอ (Talking Points)', brief.talkingPoints),
    ...formatSection('4. คำถามชวนคุย (Questions to Ask)', brief.questionsToAsk),
    '## 5. สินค้าและเคสที่แนะนำ (Suggested Products & Case Studies)',
    ...brief.suggestedProductNames.map((name) => `- แพ็กเกจ/สินค้า: ${name}`),
    ...(brief.suggestedCaseStudyIds.length
      ? [`- รหัส Case Study ที่จับคู่ได้: ${brief.suggestedCaseStudyIds.join(', ')}`]
      : []),
  ].join('\n');
}
