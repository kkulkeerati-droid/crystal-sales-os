import type {
  AiSourced,
  DealStage,
  IndustryPreset,
  LeadTemp,
} from '@/lib/types';

export type RecordTab = 'text' | 'upload' | 'mic';
export type MeetingType = 'first_meeting' | 'proposal_meeting';

export interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal?: boolean;
    0?: { transcript?: string };
  }>;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev?: { error?: string }) => void) | null;
  onend?: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface MomPayload {
  summary: string;
  company: string;
  contactName: string;
  painPoints: string[];
  objections: string[];
  nextSteps: string[];
  recommendedTemp: LeadTemp;
  estimatedValue: number;
  callScore: number;
  subScores: {
    opening: number;
    discovery: number;
    objection: number;
    nextStep: number;
  };
}

export interface MomAnalysisResult extends AiSourced {
  sourceLabel: string;
  fileSizeLabel?: string;
  durationSec: number | null;
  transcript: string;
  isSampleDemo: boolean;
  fallbackNotice?: string;
  mom: MomPayload;
}

export interface MeetingConfig {
  label: string;
  momTitle: string;
  leftListTitle: string;
  rightListTitle: string;
  nextStepTitle: string;
  targetStage: DealStage;
  targetStageLabel: string;
  developItems: string[];
}

export function getMeetingConfig(
  preset: IndustryPreset
): Record<MeetingType, MeetingConfig> {
  return {
    first_meeting: {
      label: 'First Meeting (สำรวจปัญหา)',
      momTitle: `First Meeting MoM — ${preset.label}`,
      leftListTitle: 'Pain Points & ความต้องการหลัก',
      rightListTitle: 'ข้อกังวลเบื้องต้นของลูกค้า',
      nextStepTitle: 'Next Steps สู่รอบ Proposal',
      targetStage: 'proposal',
      targetStageLabel: 'Proposal (เสนอราคา)',
      developItems: preset.record.firstMeetingDevelop,
    },
    proposal_meeting: {
      label: 'Proposal Meeting (เสนอราคา & ปิดดีล)',
      momTitle: `Proposal Meeting MoM — ${preset.label}`,
      leftListTitle: 'คุณค่าและแพ็กเกจที่ลูกค้าอนุมัติ',
      rightListTitle: 'เงื่อนไขราคา / ข้อต่อรองก่อนเซ็นสัญญา',
      nextStepTitle: 'Closing Actions & เงื่อนไขยืนยันสั่งซื้อ',
      targetStage: 'negotiation',
      targetStageLabel: 'Negotiation (เจรจาเงื่อนไข)',
      developItems: preset.record.proposalMeetingDevelop,
    },
  };
}
