import type { MomAnalysisResult, MomPayload } from '@/components/record/recordTypes';
import type {
  IndustryPreset,
  MeetingObjection,
  MeetingRecord,
  MeetingSkills,
  MeetingStage,
  ObjectionCategory,
  StuckQuestion,
} from '@/lib/types';

export function classifyObjectionCategory(text: string): ObjectionCategory {
  const lower = text.toLowerCase();
  if (
    /ราคา|แพง|งบ|ส่วนลด|เครดิตเทอม|ลด\s*\d+|คุ้ม|จ่าย|ค่าใช้จ่าย|budget|price|discount/.test(
      lower
    )
  ) {
    return 'price';
  }
  if (
    /คู่แข่ง|อีกเจ้า|เจ้าอื่น|ยี่ห้อ|เปรียบเทียบ|เทียบกับ|global|competitor/.test(
      lower
    )
  ) {
    return 'competitor';
  }
  if (
    /เวลา|ไม่รีบ|ไตรมาส|q[1-4]|ปีหน้า|เดือนหน้า|ยังไม่พร้อม|ขอดูก่อน|รอ(?!งรับ)|timing/.test(
      lower
    )
  ) {
    return 'timing';
  }
  if (
    /น่าเชื่อ|เชื่อมั่น|เชื่อใจ|เชื่อถือ|ไม่มั่นใจ|เคส|ตัวอย่าง|อ้างอิง|migrate|โอนข้อมูล|ย้ายข้อมูล|ทีมภาคสนาม|ไม่ยอมใช้|trust|case|pdpa|ปลอดภัย/.test(
      lower
    )
  ) {
    return 'trust';
  }
  if (
    /ฟีเจอร์|สเปก|รองรับ|ใช้งานยาก|ภาษาอังกฤษ|ภาษาไทย|เชื่อมต่อ|api|erp|sap|his|ซิงก์|feature|product|ai/.test(
      lower
    )
  ) {
    return 'product';
  }
  return 'other';
}

export function inferProductTag(text: string): string | undefined {
  const lower = text.toLowerCase();
  if (/erp|sap|his|api|ซิงก์|export|รายงาน/.test(lower)) return 'crm-integration';
  if (/role-play|ซ้อม|ฝึก|อบรม|training/.test(lower)) return 'roleplay-studio';
  if (/voice|เสียง|ไมค์|mom|ถอดเสียง/.test(lower)) return 'voice-mom';
  if (/pdpa|cloud|security|ปลอดภัย/.test(lower)) return 'security-pdpa';
  if (/migrate|excel|onboarding|โอนข้อมูล/.test(lower)) return 'onboarding-cs';
  if (/ราคา|แพ็กเกจ|ส่วนลด|enterprise/.test(lower)) return 'pro-team';
  return undefined;
}

export function extractStructuredObjections(
  rawObjections: string[],
  transcript: string
): MeetingObjection[] {
  const candidates = new Set<string>();
  for (const item of rawObjections) {
    const clean = item.trim();
    if (clean) candidates.add(clean);
  }

  // Also scan transcript lines for objection phrases if rawObjections has <= 1 item
  if (candidates.size <= 1 && transcript.trim()) {
    const lines = transcript
      .split(/\r?\n|(?<=[.!?])\s+/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 8);
    for (const line of lines) {
      if (
        /แพง|ส่วนลด|เครดิต|คู่แข่ง|อีกเจ้า|ยังไม่รีบ|ไตรมาสหน้า|กลัว|กังวล|ใช้งานยาก|migrate|ไม่แน่ใจ/.test(
          line.toLowerCase()
        )
      ) {
        candidates.add(line.slice(0, 140));
        if (candidates.size >= 4) break;
      }
    }
  }

  return Array.from(candidates)
    .slice(0, 5)
    .map((text) => {
      const category = classifyObjectionCategory(text);
      const productId = inferProductTag(text);
      return {
        text,
        category,
        ...(productId ? { productId } : {}),
      };
    });
}

const QUESTION_PATTERN =
  /(\?|ไหม|หรือเปล่า|หรือไม่|รองรับ|ทำได้ไหม|ได้ไหม|หรือยัง|อย่างไร|กี่วัน|เท่าไหร่|แบบไหน)/;

export function extractStuckQuestions(
  transcript: string,
  preset?: IndustryPreset
): StuckQuestion[] {
  const clean = transcript.trim();
  const found: StuckQuestion[] = [];
  const seen = new Set<string>();

  if (clean) {
    const segments = clean
      .split(/\r?\n|(?<=[?？])\s*/)
      .map((s) => s.replace(/^(ลูกค้า|ผู้ซื้อ|จัดซื้อ|คุณ[^\s:]+|เซลส์)\s*:\s*/i, '').trim())
      .filter((s) => s.length >= 8);

    for (const seg of segments) {
      if (!QUESTION_PATTERN.test(seg)) continue;
      // Prefer customer-oriented product/spec/condition questions over rep greetings
      if (/^(สวัสดี|สบายดี|เป็นอย่างไรบ้าง)/.test(seg)) continue;
      const normalized = seg.slice(0, 160);
      const key = normalized.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const productId = inferProductTag(normalized);
      found.push({
        question: normalized,
        ...(productId ? { productId } : {}),
        answered: false,
      });
      if (found.length >= 4) break;
    }
  }

  if (found.length === 0 && preset) {
    // Only add an explicit question if transcript mentions uncertainty or inquiry
    if (/สงสัย|สอบถาม|ถาม|เช็ก|ตรวจสอบ|เงื่อนไข/.test(clean)) {
      found.push({
        question: `ลูกค้าสอบถามเพิ่มเติมเกี่ยวกับเงื่อนไขการใช้งานและ ${preset.taxBadge}`,
        answered: false,
      });
    }
  }

  return found;
}

export function extractBudgetAndDecisionMakers(
  transcript: string,
  fallbackContact?: string,
  estimatedValue?: number
): { budget?: string; decisionMakers: string[] } {
  const budgetMatch = transcript.match(
    /(?:งบประมาณ|งบ|ประมาณ|ราคา)\s*[:\-]?\s*([0-9,]+(?:\s*-\s*[0-9,]+)?\s*(?:บาท|บ\.|แสน|ล้าน)?(?:\s*\/\s*(?:ปี|เดือน))?)/i
  );
  const budget = budgetMatch?.[1]?.trim()
    ? budgetMatch[1].trim()
    : typeof estimatedValue === 'number' && estimatedValue > 0
    ? `${estimatedValue.toLocaleString('th-TH')} บาท (ประเมิน)`
    : undefined;

  const dmSet = new Set<string>();
  const contactMatches = transcript.matchAll(
    /(คุณ[ก-๙a-zA-Z]{2,20}|พญ\.[ก-๙]{2,20}|นพ\.[ก-๙]{2,20}|ทพญ\.[ก-๙]{2,20}|ผู้จัดการฝ่าย[ก-๙]+|หัวหน้าฝ่าย[ก-๙]+|ฝ่ายจัดซื้อ|MD|CEO|VP\s+[A-Za-z]+)/g
  );
  for (const m of contactMatches) {
    const val = m[1]?.trim();
    if (val) dmSet.add(val);
    if (dmSet.size >= 4) break;
  }
  if (dmSet.size === 0 && fallbackContact?.trim()) {
    dmSet.add(fallbackContact.trim());
  }

  return {
    ...(budget ? { budget } : {}),
    decisionMakers: Array.from(dmSet),
  };
}

export function mapSubScoresToMeetingSkills(
  subScores: MomPayload['subScores']
): MeetingSkills {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  return {
    discovery: clamp(subScores.discovery),
    objection: clamp(subScores.objection),
    closing: clamp(subScores.nextStep),
    rapport: clamp(subScores.opening),
  };
}

export interface BuildMeetingRecordPayloadInput {
  result: MomAnalysisResult;
  dealId: string;
  repId: string;
  stage: MeetingStage;
  estimatedValue: number;
  contactName: string;
  objectionsOverride?: MeetingObjection[];
  stuckQuestionsOverride?: StuckQuestion[];
  skillsOverride?: MeetingSkills;
  preset?: IndustryPreset;
}

export function buildMeetingRecordPayload(
  input: BuildMeetingRecordPayloadInput
): Omit<MeetingRecord, 'id' | 'recordedAt'> {
  const {
    result,
    dealId,
    repId,
    stage,
    estimatedValue,
    contactName,
    objectionsOverride,
    stuckQuestionsOverride,
    skillsOverride,
    preset,
  } = input;

  const extractedMeta = extractBudgetAndDecisionMakers(
    result.transcript,
    contactName || result.mom.contactName,
    estimatedValue
  );

  const objections =
    objectionsOverride ??
    extractStructuredObjections(result.mom.objections, result.transcript);

  const stuckQuestions =
    stuckQuestionsOverride ?? extractStuckQuestions(result.transcript, preset);

  const skills =
    skillsOverride ?? mapSubScoresToMeetingSkills(result.mom.subScores);

  const durationMin =
    typeof result.durationSec === 'number' && result.durationSec > 0
      ? Math.max(1, Math.round(result.durationSec / 60))
      : undefined;

  return {
    dealId,
    repId,
    stage,
    ...(durationMin !== undefined ? { durationMin } : {}),
    mom: {
      summary: result.mom.summary,
      painPoints: result.mom.painPoints,
      ...(extractedMeta.budget ? { budget: extractedMeta.budget } : {}),
      decisionMakers: extractedMeta.decisionMakers,
      nextSteps: result.mom.nextSteps,
    },
    objections,
    stuckQuestions,
    skills,
    transcript: result.transcript,
  };
}
