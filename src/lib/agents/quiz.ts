import {
  isKnowledgeBaseEmpty,
  selectStuckQuestions,
  type StuckQuestionWithContext,
} from '../selectors';
import type {
  BusinessPersona,
  CaseStudy,
  IndustryPreset,
  KnowledgeBase,
  MeetingRecord,
  ProductFile,
} from '../types';

export type QuizSourceType = 'a4_gap' | 'kb' | 'preset';

export const QUIZ_SOURCE_BADGES: Record<QuizSourceType, string> = {
  a4_gap: 'จากคำถามที่ติดจริงใน A4',
  kb: 'จากคลังข้อมูลสินค้า KB',
  preset: 'มาตรฐานอุตสาหกรรม',
};

export interface TrainingPillar {
  id: string;
  title: string;
  summary: string;
  sourceBadge: string;
}

export interface AgentQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  customerReadyAnswer: string;
  sourceType: QuizSourceType;
  sourceBadge: string;
  recordId?: string;
  answeredInMeeting?: boolean;
  kbReference?: string;
}

export interface ProductTrainingQuizStats {
  totalStuckQuestions: number;
  unansweredStuckCount: number;
  kbProductFileCount: number;
  kbCaseStudyCount: number;
  isKbEmpty: boolean;
}

export interface ProductTrainingQuizBundle {
  pillars: TrainingPillar[];
  questions: AgentQuizQuestion[];
  sourceLabel: string;
  stats: ProductTrainingQuizStats;
}

function findRelevantKbSnippet(
  questionText: string,
  files: ProductFile[],
  cases: CaseStudy[],
  extraSpec: string
): { snippet: string; refName: string } | null {
  const lowerQ = questionText.toLowerCase();
  const tokens = lowerQ
    .split(/[\s,./?()_-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);

  for (const file of files) {
    const lowerText = `${file.name} ${file.text}`.toLowerCase();
    const matched = tokens.some((tok) => lowerText.includes(tok));
    if (matched) {
      const firstLine =
        file.text
          .split('\n')
          .map((l) => l.trim())
          .find((l) => l.length > 10) ?? file.text.slice(0, 140);
      return { snippet: firstLine.slice(0, 160), refName: file.name };
    }
  }

  for (const cs of cases) {
    const lowerCs =
      `${cs.customer} ${cs.industry ?? ''} ${cs.problem} ${cs.solution} ${cs.result}`.toLowerCase();
    const matched = tokens.some((tok) => lowerCs.includes(tok));
    if (matched) {
      return {
        snippet: `${cs.solution} (${cs.result})`.slice(0, 160),
        refName: cs.customer,
      };
    }
  }

  if (extraSpec.trim().length >= 12) {
    return {
      snippet: extraSpec.trim().slice(0, 150),
      refName: 'สเปกสินค้าเพิ่มเติม',
    };
  }

  return null;
}

function buildA4StuckQuizItem(params: {
  item: StuckQuestionWithContext;
  index: number;
  brand: string;
  product: string;
  uvp: string;
  preset: IndustryPreset;
  files: ProductFile[];
  cases: CaseStudy[];
  extraSpec: string;
}): AgentQuizQuestion {
  const { item, index, brand, product, uvp, preset, files, cases, extraSpec } =
    params;
  const qText = item.question.trim();
  const lower = qText.toLowerCase();
  const kbMatch = findRelevantKbSnippet(qText, files, cases, extraSpec);

  let idealOption = '';
  let readyAnswer = '';

  if (kbMatch) {
    idealOption = `อ้างอิงข้อมูลจากคลัง KB (${kbMatch.refName}): ${kbMatch.snippet}`;
    readyAnswer = `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "${kbMatch.snippet} และทีมงานพร้อมส่งเอกสารยืนยันสเปกให้ตรวจสอบก่อนเริ่มใช้งานจริงครับ/ค่ะ"`;
  } else if (/erp|sap|his|ซิงก์|เชื่อม|export|api/.test(lower)) {
    idealOption =
      'ชี้แจงรูปแบบการส่งออก CSV/JSON มาตรฐานที่รองรับทันที และนัดทีมเทคนิคตรวจโครงสร้างไฟล์ตัวอย่างร่วมกับฝ่าย IT ของลูกค้าโดยไม่รับปากเกินสเปก';
    readyAnswer = `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "ระบบรองรับการส่งออกไฟล์ CSV/JSON มาตรฐานเพื่อนำเข้าระบบบัญชีหรือระบบหลักขององค์กรได้ทันทีครับ/ค่ะ สำหรับการเชื่อมต่อเฉพาะทาง ขอรับตัวอย่างฟิลด์ข้อมูลเพื่อให้ทีมเทคนิคยืนยันแนวทางที่แม่นยำภายใน 24 ชั่วโมงครับ/ค่ะ"`;
  } else if (/pdpa|cloud|ความปลอดภัย|เก็บเสียง|ภูมิภาค|ข้อมูล/.test(lower)) {
    idealOption =
      'อธิบายมาตรการขอความยินยอมก่อนบันทึก สิทธิ์การลบข้อมูลทั้งหมด (Data Reset) และการแยกเก็บข้อมูลสำคัญตามมาตรฐาน PDPA พร้อมส่งเอกสาร Security Spec';
    readyAnswer = `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "เราออกแบบตามหลัก PDPA โดยมีการแจ้งขอความยินยอมก่อนบันทึกเสียง ไม่นำรหัสลับไปปะปนในไฟล์สำรอง และผู้ดูแลสามารถสั่งลบข้อมูลทั้งหมดได้ตลอดเวลาครับ/ค่ะ เดี๋ยวส่งเอกสารมาตรฐานความปลอดภัยให้ฝ่ายที่เกี่ยวข้องตรวจสอบครับ/ค่ะ"`;
  } else if (/อินเทอร์เน็ต|หลุด|ออฟไลน์|offline|หาย/.test(lower)) {
    idealOption =
      'ยืนยันว่าระบบพักข้อมูลร่างไว้ในเบราว์เซอร์เครื่องที่ใช้งานทันทีและสำรองไฟล์ .json ได้ จึงไม่ทำให้บันทึกที่พิมพ์ค้างไว้สูญหายเมื่อสัญญาณสะดุดชั่วคราว';
    readyAnswer = `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "หากสัญญาณอินเทอร์เน็ตสะดุดชั่วคราว ข้อมูลที่จดบันทึกค้างไว้จะยังคงถูกเก็บไว้ในหน่วยความจำของเบราว์เซอร์เครื่องนั้นและสามารถกดส่งออกไฟล์สำรองได้ทันที ข้อมูลไม่สูญหายครับ/ค่ะ"`;
  } else if (/อัปโหลด|คู่มือ|เฉพาะแบรนด์|ปรับแต่ง|ศัพท์เฉพาะ/.test(lower)) {
    idealOption = `ยืนยันว่าสามารถนำเข้าไฟล์สเปกสินค้า (.txt/.md/.csv) และ Case Study ของธุรกิจเข้าคลัง Knowledge Base เพื่อให้ระบบสร้างบทซ้อมและข้อสอบเฉพาะของลูกค้าได้ทันที`;
    readyAnswer = `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "สามารถอัปโหลดไฟล์คู่มือสินค้าและ Case Study ของบริษัทเข้าสู่คลัง Knowledge Base ได้เลยครับ/ค่ะ ระบบจะดึงศัพท์เฉพาะและจุดขายจริงของแบรนด์มาสร้างโจทย์ซ้อมให้ทีมขายทันที"`;
  } else {
    idealOption = `รับฟังประเด็นคำถาม ยืนยันขอบเขตที่ ${product} ทำได้จริง (${uvp}) และนัดส่งเอกสารยืนยันผลทดสอบภายในเวลาที่กำหนดชัดเจน`;
    readyAnswer = `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "เป็นคำถามที่สำคัญมากครับ/ค่ะ ปัจจุบัน ${product} มีจุดแข็งด้าน ${uvp} (${preset.productSuggestion.caseStudyOutcome}) เพื่อให้ข้อมูลถูกต้อง 100% ขออนุญาตส่งเอกสารสเปกยืนยันรายละเอียดข้อนี้ให้ภายในวันนี้ครับ/ค่ะ"`;
  }

  const distractors: [string, string] = [
    'รับปากลูกค้าทันทีว่าทำได้ทุกรูปแบบโดยไม่ตรวจสอบสเปกจริงเพื่อรีบปิดการขายในสายนั้น',
    'แจ้งลูกค้าว่าไม่ทราบข้อมูลและปล่อยผ่านโดยไม่นัดหมายส่งคำตอบหรือเอกสารยืนยันภายหลัง',
  ];

  const correctIndex = index % 2 === 0 ? 1 : 0;
  const options =
    correctIndex === 1
      ? [distractors[0], idealOption, distractors[1]]
      : [idealOption, distractors[0], distractors[1]];

  return {
    id: `q-a4-${item.recordId}-${index}`,
    question: `คำถามจริงจากห้องประชุม (${item.stage === 'proposal' ? 'Proposal' : 'First Meeting'}): "${qText}" — พนักงานขายของ ${brand} ควรตอบอย่างไรให้แม่นยำและสร้างความเชื่อมั่นสูงสุด?`,
    options,
    correctIndex,
    customerReadyAnswer: readyAnswer,
    sourceType: 'a4_gap',
    sourceBadge: QUIZ_SOURCE_BADGES.a4_gap,
    recordId: item.recordId,
    answeredInMeeting: item.answered,
    ...(kbMatch ? { kbReference: kbMatch.refName } : {}),
  };
}

export function buildProductTrainingQuiz(params: {
  meetingRecords: MeetingRecord[];
  knowledge: KnowledgeBase;
  persona: BusinessPersona;
  activePreset: IndustryPreset;
  extraSpec?: string;
}): ProductTrainingQuizBundle {
  const {
    meetingRecords,
    knowledge,
    persona,
    activePreset,
    extraSpec = '',
  } = params;

  const brand =
    persona.companyName.trim() || activePreset.persona.companyName;
  const product =
    persona.productService.trim() || activePreset.persona.productService;
  const icp =
    persona.targetCustomer.trim() || activePreset.persona.targetCustomer;
  const price =
    persona.priceRange.trim() || activePreset.persona.priceRange;
  const uvp =
    persona.uniqueValue.trim() || activePreset.persona.uniqueValue;
  const objections =
    persona.commonObjections.trim() || activePreset.persona.commonObjections;
  const specNote = extraSpec.trim();

  const kbFiles = knowledge.productFiles ?? [];
  const kbCases = knowledge.caseStudies ?? [];
  const kbEmpty = isKnowledgeBaseEmpty(knowledge) && !specNote;

  // Pull real meeting gaps via Phase 0 selector (unanswered first, then answered)
  const allStuck = selectStuckQuestions(meetingRecords, {
    unansweredOnly: false,
  });
  const unansweredStuckCount = allStuck.filter((q) => !q.answered).length;

  const prioritizedStuck = [...allStuck].sort((a, b) => {
    if (a.answered !== b.answered) return a.answered ? 1 : -1;
    return Date.parse(b.recordedAt) - Date.parse(a.recordedAt);
  });

  const uniqueStuck: StuckQuestionWithContext[] = [];
  const seenQ = new Set<string>();
  for (const sq of prioritizedStuck) {
    const norm = sq.question.trim().toLowerCase();
    if (!norm || seenQ.has(norm)) continue;
    seenQ.add(norm);
    uniqueStuck.push(sq);
    if (uniqueStuck.length >= 3) break;
  }

  const primaryObjection =
    objections.split(',')[0]?.trim() || activePreset.roleplay.sampleObjection;

  const firstKbFile = kbFiles[0];
  const firstKbCase = kbCases[0];

  const pillars: TrainingPillar[] = [
    {
      id: 'p1',
      title: `1. สินค้าหลักและกลุ่มเป้าหมาย (${brand})`,
      summary: `${product} — ออกแบบมาเพื่อ ${icp}${
        firstKbFile ? ` · เอกสารอ้างอิง KB: ${firstKbFile.name}` : ''
      }`,
      sourceBadge: firstKbFile
        ? QUIZ_SOURCE_BADGES.kb
        : QUIZ_SOURCE_BADGES.preset,
    },
    {
      id: 'p2',
      title: '2. จุดขายเหนือคู่แข่งและหลักฐานความสำเร็จ (USP & Case)',
      summary: firstKbCase
        ? `${uvp} · เคสจริงจาก KB (${firstKbCase.customer}): ${firstKbCase.result}`
        : specNote
        ? `${uvp} · สเปกเสริม: ${specNote.slice(0, 110)}`
        : `${uvp} · อ้างอิง ${activePreset.productSuggestion.caseStudyTitle}`,
      sourceBadge:
        firstKbCase || specNote
          ? QUIZ_SOURCE_BADGES.kb
          : QUIZ_SOURCE_BADGES.preset,
    },
    {
      id: 'p3',
      title: `3. ช่วงราคาและเงื่อนไขภาษี (${activePreset.taxBadge})`,
      summary: `ช่วงงบ ${price} — ${activePreset.coldEmail.roiMetricText} | เงื่อนไขชำระเงิน: ${activePreset.paymentTerms}`,
      sourceBadge: QUIZ_SOURCE_BADGES.preset,
    },
    {
      id: 'p4',
      title: '4. คำถามที่เซลส์ติดจริงในห้องประชุม (A4 Knowledge Gaps)',
      summary:
        uniqueStuck.length > 0
          ? `พบคำถามจากห้องประชุมจริง ${allStuck.length} รายการ (รอคำตอบมาตรฐาน ${unansweredStuckCount} ข้อ) เช่น "${uniqueStuck[0].question}"`
          : `ประเด็นข้อโต้แย้งหลัก: ${objections} — ใช้หลักรับฟัง + ชูผลลัพธ์จริง + ปิดนัดขั้นตอนถัดไป`,
      sourceBadge:
        uniqueStuck.length > 0
          ? QUIZ_SOURCE_BADGES.a4_gap
          : QUIZ_SOURCE_BADGES.preset,
    },
  ];

  const questions: AgentQuizQuestion[] = [];

  // 1. Dynamic questions from real A4 stuckQuestions
  uniqueStuck.forEach((sq, idx) => {
    questions.push(
      buildA4StuckQuizItem({
        item: sq,
        index: idx,
        brand,
        product,
        uvp,
        preset: activePreset,
        files: kbFiles,
        cases: kbCases,
        extraSpec: specNote,
      })
    );
  });

  // 2. Dynamic questions from Knowledge Base (ProductFile / CaseStudy / extraSpec)
  if (firstKbFile || specNote) {
    const rawText = firstKbFile ? firstKbFile.text : specNote;
    const keyLine =
      rawText
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l.length >= 12) ?? rawText.slice(0, 120);
    const refTitle = firstKbFile ? firstKbFile.name : 'โบรชัวร์สเปกเพิ่มเติม';

    questions.push({
      id: 'q-kb-spec',
      question: `จากคลังข้อมูลสินค้า (${refTitle}) หากลูกค้าต้องการยืนยันรายละเอียดสเปกและเงื่อนไขการให้บริการ ข้อใดคือคำตอบที่ตรงตามมาตรฐานของ ${brand}?`,
      options: [
        'แจ้งให้ลูกค้ารอสอบถามฝ่ายเทคนิคในเดือนถัดไปโดยไม่ให้ข้อมูลเบื้องต้น',
        `ชี้แจงตามสเปกที่ระบุในคลัง KB: "${keyLine.slice(0, 125)}${keyLine.length > 125 ? '...' : ''}" พร้อมนัดขั้นตอนถัดไป`,
        'เสนอตัดบริการดูแลหลังการขายออกทั้งหมดเพื่อลดราคาลง 30% ทันที',
      ],
      correctIndex: 1,
      customerReadyAnswer: `คำตอบมาตรฐานจากคลัง KB (${refTitle}): "${keyLine.slice(0, 180)}"`,
      sourceType: 'kb',
      sourceBadge: QUIZ_SOURCE_BADGES.kb,
      kbReference: refTitle,
    });
  }

  if (firstKbCase) {
    questions.push({
      id: 'q-kb-case',
      question: `เมื่อลูกค้าขอดูหลักฐานการใช้งานจริงในกลุ่ม "${firstKbCase.industry || activePreset.label}" ควรยก Case Study ใดจากคลัง KB มาสร้างความเชื่อมั่น?`,
      options: [
        `ยกเคส "${firstKbCase.customer}" ที่แก้ปัญหา "${firstKbCase.problem.slice(0, 70)}" จนได้ผลลัพธ์ "${firstKbCase.result.slice(0, 85)}"`,
        'แจ้งว่าข้อมูลลูกค้าเป็นความลับทั้งหมดจึงไม่มีตัวอย่างผลลัพธ์ใด ๆ ให้เทียบเคียง',
        'ส่งลิงก์ข่าวทั่วไปในต่างประเทศที่ไม่เกี่ยวข้องกับขนาดธุรกิจของลูกค้าไทย',
      ],
      correctIndex: 0,
      customerReadyAnswer: `คำตอบอ้างอิง Case Study (${firstKbCase.customer}): "ลูกค้าที่มีโจทย์คล้ายกันด้าน ${firstKbCase.problem} ใช้แนวทาง ${firstKbCase.solution} และวัดผลได้จริงคือ ${firstKbCase.result} ครับ/ค่ะ"`,
      sourceType: 'kb',
      sourceBadge: QUIZ_SOURCE_BADGES.kb,
      kbReference: firstKbCase.customer,
    });
  }

  // 3. Core Preset / Persona Certification Questions (always present so quiz works even on empty A4 + empty KB)
  questions.push({
    id: 'q-preset-objection',
    question: `เมื่อลูกค้ากลุ่ม "${icp}" ตั้งข้อกังวลว่า "${primaryObjection}" ทีมของ ${brand} ควรชูจุดขายใดเป็นอันดับแรก?`,
    options: [
      'ลดราคาทันที 15–20% เพื่อปิดการขายในวันนั้นโดยไม่อธิบายความคุ้มค่า',
      `ชูจุดขายหลัก "${uvp}" พร้อมอ้างอิง ${activePreset.productSuggestion.caseStudyTitle}`,
      'ส่งแคตตาล็อกราคาให้ลูกค้าไปอ่านเองทั้งหมดแล้วรอเดือนหน้าค่อยทักซ้ำ',
    ],
    correctIndex: 1,
    customerReadyAnswer: `คำตอบมาตรฐานสำหรับลูกค้า (${brand}): "เข้าใจความกังวลเรื่อง ${primaryObjection} ครับ/ค่ะ เราจึงออกแบบ ${product} โดยมีจุดเด่นคือ ${uvp} (${activePreset.productSuggestion.caseStudyOutcome})"`,
    sourceType: 'preset',
    sourceBadge: QUIZ_SOURCE_BADGES.preset,
  });

  questions.push({
    id: 'q-preset-pricing-close',
    question: `หากฝ่ายจัดซื้อสอบถามงบประมาณในช่วง "${price}" (${activePreset.taxBadge}) พร้อมขอสรุปขั้นตอนถัดไป แนวทางใดเหมาะสมที่สุดสำหรับ ${activePreset.label}?`,
    options: [
      `อธิบายความคุ้มค่า (${activePreset.coldEmail.roiMetricText}) คู่เงื่อนไข ${activePreset.paymentTerms} แล้วปิดด้วย "${activePreset.team.quizIdealCloseOption}"`,
      'แจ้งราคาเต็มอย่างเดียวโดยไม่เทียบผลลัพธ์และรอให้ลูกค้าติดต่อกลับมาเอง',
      'แนะนำให้ลูกค้าไปทดลองใช้ระบบราคาถูกที่สุดในตลาดก่อนแล้วค่อยกลับมาคุยใหม่',
    ],
    correctIndex: 0,
    customerReadyAnswer: `${activePreset.team.quizCustomerReadyClose} (อ้างอิงความคุ้มค่า: ${activePreset.coldEmail.roiMetricText} · ${activePreset.taxBadge})`,
    sourceType: 'preset',
    sourceBadge: QUIZ_SOURCE_BADGES.preset,
  });

  const sourceParts: string[] = [];
  if (uniqueStuck.length > 0) {
    sourceParts.push(`A4 คำถามจริง ${uniqueStuck.length} ข้อ`);
  }
  if (!kbEmpty) {
    sourceParts.push(
      `คลัง KB (${kbFiles.length} ไฟล์ / ${kbCases.length} เคส${specNote ? ' + สเปกเสริม' : ''})`
    );
  }
  sourceParts.push(`มาตรฐาน ${activePreset.label}`);

  return {
    pillars,
    questions,
    sourceLabel: sourceParts.join(' + '),
    stats: {
      totalStuckQuestions: allStuck.length,
      unansweredStuckCount,
      kbProductFileCount: kbFiles.length,
      kbCaseStudyCount: kbCases.length,
      isKbEmpty: isKnowledgeBaseEmpty(knowledge),
    },
  };
}
