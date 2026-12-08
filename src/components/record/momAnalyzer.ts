import {
  extractStructuredObjections,
  extractStuckQuestions,
  mapSubScoresToMeetingSkills,
} from '@/lib/agents/recorder';
import { formatNumber } from '@/lib/formatters';
import { sendKieChat } from '@/lib/kieClient';
import type {
  AiMode,
  BusinessPersona,
  IndustryPreset,
  KieSettings,
  LeadTemp,
  MeetingObjection,
  MeetingSkills,
  StuckQuestion,
} from '@/lib/types';
import type { MeetingType, MomAnalysisResult, MomPayload } from './recordTypes';

export function formatFileSize(bytes?: number): string | undefined {
  if (!bytes || bytes <= 0) return undefined;
  if (bytes >= 1024 * 1024) {
    return `${formatNumber(bytes / (1024 * 1024), 2)} MB`;
  }
  return `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

export function probeAudioDuration(file: File | Blob): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const finish = (val: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 1500);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? Math.round(audio.duration)
          : null;
      finish(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    audio.src = url;
  });
}

function parsePriceEstimate(
  priceRange: string,
  meetingType: MeetingType,
  fallbackDefault = 320000
): number {
  const nums = priceRange
    .match(/\d[\d,]*/g)
    ?.map((n) => Number(n.replace(/,/g, '')))
    .filter((n) => n >= 1000);
  if (nums && nums.length > 0) {
    const avg =
      nums.length >= 2 ? Math.round((nums[0] + nums[1]) / 2) : nums[0];
    return Math.round(avg / 1000) * 1000;
  }
  return meetingType === 'proposal_meeting'
    ? Math.round((fallbackDefault * 1.15) / 1000) * 1000
    : fallbackDefault;
}

export interface AnalyzeTranscriptParams {
  transcript: string;
  sourceLabel: string;
  fileSizeBytes?: number;
  durationSec: number | null;
  meetingType: MeetingType;
  persona: BusinessPersona;
  preset: IndustryPreset;
  isSampleDemo?: boolean;
  aiSource?: AiMode;
  fallbackNotice?: string;
}

/**
 * Pure honest Smart Template MoM analyzer.
 * NEVER fabricates or substitutes demo transcript when input is empty.
 */
export function analyzeSmartTemplateMom(
  params: AnalyzeTranscriptParams
): MomAnalysisResult | null {
  const cleanText = params.transcript.trim();
  if (!cleanText) {
    return null;
  }

  const {
    sourceLabel,
    fileSizeBytes,
    durationSec,
    meetingType,
    persona,
    preset,
    isSampleDemo = false,
  } = params;

  const isPresetDemoText =
    isSampleDemo && cleanText === preset.record.demoTranscript;
  const lower = cleanText.toLowerCase();

  const rawCompanyMatch = cleanText.match(
    /(บริษัท\s+[^\n,.:()]{3,45}?(?:\s*จำกัด(?:\s*\(มหาชน\))?)?|คลินิก[^\n,.:()]{3,35}|โรงงาน[^\n,.:()]{3,35}|ร้าน[^\n,.:()]{3,35}|โครงการ[^\n,.:()]{3,35})/
  );
  const extractedCompany = rawCompanyMatch?.[1]
    ?.replace(/\s+(?:กังวล|ต้องการ|สอบถาม|สนใจ|ติดปัญหา|มีปัญหา|นัด|ส่ง).*$/, '')
    .trim();
  const contactMatch = cleanText.match(
    /(คุณ[ก-๙a-zA-Z]{2,20}|พญ\.[ก-๙]{2,20}|นพ\.[ก-๙]{2,20}|ทพญ\.[ก-๙]{2,20}|ภญ\.[ก-๙]{2,20})/
  );

  const company = isPresetDemoText
    ? preset.record.demoCompany
    : extractedCompany ||
      (isSampleDemo ? preset.record.demoCompany : 'ลูกค้าใหม่จากบันทึกสนทนา');

  const contactName = isPresetDemoText
    ? preset.record.demoContact
    : contactMatch?.[1]?.trim() ||
      (isSampleDemo ? preset.record.demoContact : 'ผู้ติดต่อหลัก');

  const hasGreeting = /สวัสดี|ขอบคุณ|ทบทวน|อัปเดต|ตอนนี้|สอบถาม/.test(
    cleanText
  );
  const hasPainDiscovery =
    /ปัญหา|กังวล|กระจัดกระจาย|ไม่ทัน|เสียเวลา|แพง|ช้า|รั่ว|ขาด|หาย|ว่าง|ตัดราคา|หลุด|ต้องการ|อยากได้/.test(
      lower
    );
  const hasRoiValue =
    /roi|คุ้ม|คืนทุน|ฟรี|รับประกัน|สำรอง|ประหยัด|ลด|gmp|อย\.|200%|wht|1%|3%|0%|boq|pre-approve|shortlist|mock|ราคา/.test(
      lower
    );
  const hasObjection =
    /กังวล|แพง|ราคา|เครดิต|จัดซื้อ|ส่วนลด|งบ|เทียบ|moq|กลัว|ขอ|ติดเรื่อง/.test(
      lower
    );
  const hasCommitment =
    /ศุกร์|อังคาร|พุธ|พฤหัส|เสาร์|อาทิตย์|สัปดาห์หน้า|นัด|proposal|po|ส่ง|ยืนยัน|สำรวจ|mockup|demo|ทดลอง|พรุ่งนี้/.test(
      lower
    );
  const lengthBonus = Math.min(12, Math.floor(cleanText.length / 45));
  const durationBonus =
    typeof durationSec === 'number' && durationSec > 0
      ? Math.min(10, Math.floor(durationSec / 8))
      : 0;

  const opening = Math.min(
    98,
    62 +
      (hasGreeting ? 16 : 4) +
      durationBonus +
      (lengthBonus > 6 ? 6 : 2)
  );
  const discovery = Math.min(
    98,
    56 +
      (hasPainDiscovery ? 22 : 6) +
      (cleanText.includes('?') || cleanText.includes('ไหม') ? 10 : 3) +
      Math.min(8, lengthBonus)
  );
  const objection = Math.min(
    98,
    54 +
      (hasObjection ? 14 : 6) +
      (hasRoiValue ? 20 : 5) +
      (meetingType === 'proposal_meeting' ? 4 : 0)
  );
  const nextStep = Math.min(
    98,
    55 +
      (hasCommitment ? 26 : 6) +
      (hasRoiValue ? 8 : 2) +
      Math.min(7, lengthBonus)
  );
  const callScore = Math.round(
    (opening + discovery + objection + nextStep) / 4
  );

  const recommendedTemp: LeadTemp =
    hasCommitment && hasRoiValue
      ? 'hot'
      : hasPainDiscovery || hasObjection
      ? 'warm'
      : 'cold';

  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4);

  const extractedPainLine = lines.find((l) =>
    /ปัญหา|ไม่ทัน|เสียเวลา|ช้า|กระจัดกระจาย|ต้องการ|อยากได้|ขาด|หาย/.test(l)
  );
  const extractedObjLine = lines.find((l) =>
    /กังวล|แพง|ส่วนลด|งบ|เครดิต|จัดซื้อ|กลัว|เทียบ|ติดเรื่อง/.test(l)
  );
  const extractedNextLine = lines.find((l) =>
    /นัด|ส่ง|ใบเสนอราคา|proposal|po|ยืนยัน|ศุกร์|สัปดาห์หน้า|พรุ่งนี้/.test(
      l.toLowerCase()
    )
  );

  const painPoints = isPresetDemoText
    ? preset.record.demoPainPoints
    : [
        extractedPainLine
          ? extractedPainLine.slice(0, 140)
          : hasPainDiscovery
          ? `ลูกค้าพบประเด็นหลักด้าน: ${preset.record.demoPainPoints[0]}`
          : preset.coldEmail.hookPainFallback,
        `ต้องการโซลูชันด้าน ${
          persona.productService.trim() || preset.persona.productService
        }`,
      ];

  const objections = isPresetDemoText
    ? preset.record.demoObjections
    : [
        extractedObjLine
          ? extractedObjLine.slice(0, 140)
          : hasObjection
          ? `ประเด็นต่อรอง: ${
              preset.record.demoObjections[0] || preset.roleplay.sampleObjection
            }`
          : preset.roleplay.sampleObjection,
      ];

  const nextSteps = isPresetDemoText
    ? preset.record.demoNextSteps
    : [
        extractedNextLine
          ? extractedNextLine.slice(0, 140)
          : meetingType === 'proposal_meeting'
          ? `ส่งใบเสนอราคา (${preset.taxBadge}) พร้อมเงื่อนไข: ${preset.paymentTerms}`
          : preset.record.demoNextSteps[0],
        preset.record.demoNextSteps[1] ||
          'ติดตามผลและยืนยันกำหนดสั่งซื้อภายใน 48 ชั่วโมง',
      ];

  const excerpt = cleanText.replace(/\s+/g, ' ').slice(0, 180);
  const summary = isPresetDemoText
    ? preset.record.demoSummary
    : meetingType === 'proposal_meeting'
    ? `สรุปรอบ Proposal (${company}): ${excerpt}${
        cleanText.length > 180 ? '...' : ''
      }`
    : `สรุปรอบ First Meeting (${company}): ${excerpt}${
        cleanText.length > 180 ? '...' : ''
      }`;

  return {
    aiSource: params.aiSource ?? 'smart-template',
    sourceLabel,
    fileSizeLabel: formatFileSize(fileSizeBytes),
    durationSec:
      typeof durationSec === 'number' &&
      Number.isFinite(durationSec) &&
      durationSec > 0
        ? Math.round(durationSec)
        : null,
    transcript: cleanText,
    isSampleDemo,
    fallbackNotice: params.fallbackNotice,
    mom: {
      summary,
      company,
      contactName,
      painPoints,
      objections,
      nextSteps,
      recommendedTemp,
      estimatedValue: parsePriceEstimate(
        persona.priceRange,
        meetingType,
        preset.defaultDealValue
      ),
      callScore,
      subScores: { opening, discovery, objection, nextStep },
    },
  };
}

function tryParseKieMomJson(raw: string): Partial<MomPayload> | null {
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const braceStart = candidate.indexOf('{');
  const braceEnd = candidate.lastIndexOf('}');
  if (braceStart === -1 || braceEnd <= braceStart) return null;

  try {
    const parsed = JSON.parse(
      candidate.slice(braceStart, braceEnd + 1)
    ) as Record<string, unknown>;
    if (typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
      return null;
    }

    const toStrList = (v: unknown): string[] | undefined => {
      if (!Array.isArray(v)) return undefined;
      const items = v
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim())
        .filter(Boolean);
      return items.length > 0 ? items.slice(0, 4) : undefined;
    };

    const rawTemp =
      typeof parsed.recommendedTemp === 'string'
        ? parsed.recommendedTemp.toLowerCase()
        : undefined;
    const recommendedTemp: LeadTemp | undefined =
      rawTemp === 'hot' || rawTemp === 'warm' || rawTemp === 'cold'
        ? rawTemp
        : undefined;

    return {
      summary: parsed.summary.trim(),
      company:
        typeof parsed.company === 'string' && parsed.company.trim()
          ? parsed.company.trim()
          : undefined,
      contactName:
        typeof parsed.contactName === 'string' && parsed.contactName.trim()
          ? parsed.contactName.trim()
          : undefined,
      painPoints: toStrList(parsed.painPoints),
      objections: toStrList(parsed.objections),
      nextSteps: toStrList(parsed.nextSteps),
      recommendedTemp,
    };
  } catch {
    return null;
  }
}

/**
 * Generates an honest MoM from real (or explicitly marked sample) text:
 * - Attempts Kie.ai when a valid key is configured; tags `aiSource: 'kie-ai'` ONLY when Kie succeeds.
 * - Whenever Kie is not configured or fails, falls back to Smart Template and honestly tags `aiSource: 'smart-template'`.
 */
export async function generateHonestMom(
  params: AnalyzeTranscriptParams & { kieSettings: KieSettings }
): Promise<MomAnalysisResult | null> {
  const baseTemplate = analyzeSmartTemplateMom({
    ...params,
    aiSource: 'smart-template',
  });
  if (!baseTemplate) return null;

  const hasKey =
    Boolean(params.kieSettings.apiKey.trim()) &&
    params.kieSettings.tier !== 'demo';

  if (!hasKey) {
    return baseTemplate;
  }

  const brand =
    params.persona.companyName.trim() || params.preset.persona.companyName;
  const product =
    params.persona.productService.trim() ||
    params.preset.persona.productService;

  const chatRes = await sendKieChat(
    params.kieSettings,
    [
      {
        role: 'system',
        content:
          'คุณคือผู้ช่วยสรุปบันทึกการประชุมฝ่ายขาย B2B ภาษาไทย ตอบกลับเป็น JSON เท่านั้นในรูปแบบ {"summary":"...","company":"...","contactName":"...","painPoints":["..."],"objections":["..."],"nextSteps":["..."],"recommendedTemp":"hot|warm|cold"} โดยอ้างอิงจากข้อความที่ได้รับจริง ห้ามแต่งข้อมูลเกินจริง',
      },
      {
        role: 'user',
        content: `แบรนด์ผู้ขาย: ${brand} (${product})\nประเภทประชุม: ${params.meetingType}\nบทสนทนา/ข้อความแชท:\n${baseTemplate.transcript.slice(0, 3500)}`,
      },
    ],
    420
  );

  if (chatRes.ok && chatRes.aiSource === 'kie-ai') {
    const parsed = tryParseKieMomJson(chatRes.content);
    if (parsed && parsed.summary) {
      return {
        ...baseTemplate,
        aiSource: 'kie-ai',
        mom: {
          ...baseTemplate.mom,
          summary: parsed.summary,
          company: parsed.company ?? baseTemplate.mom.company,
          contactName: parsed.contactName ?? baseTemplate.mom.contactName,
          painPoints: parsed.painPoints ?? baseTemplate.mom.painPoints,
          objections: parsed.objections ?? baseTemplate.mom.objections,
          nextSteps: parsed.nextSteps ?? baseTemplate.mom.nextSteps,
          recommendedTemp:
            parsed.recommendedTemp ?? baseTemplate.mom.recommendedTemp,
        },
      };
    }
  }

  return {
    ...baseTemplate,
    aiSource: 'smart-template',
    fallbackNotice:
      chatRes.error ||
      'เชื่อมต่อ Kie.ai ไม่สำเร็จในรอบนี้ ระบบจึงสรุปด้วย Smart Template ตามข้อความจริงของคุณ',
  };
}

export function extractA4SignalsFromMom(
  result: MomAnalysisResult,
  preset: IndustryPreset
): {
  objections: MeetingObjection[];
  stuckQuestions: StuckQuestion[];
  skills: MeetingSkills;
} {
  return {
    objections: extractStructuredObjections(
      result.mom.objections,
      result.transcript
    ),
    stuckQuestions: extractStuckQuestions(result.transcript, preset),
    skills: mapSubScoresToMeetingSkills(result.mom.subScores),
  };
}
