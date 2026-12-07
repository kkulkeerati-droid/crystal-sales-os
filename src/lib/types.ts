export const SCHEMA_VERSION = 2 as const;

export type LeadTemp = 'hot' | 'warm' | 'cold';
export type DealTemp = LeadTemp;

export type DealStage =
  | 'new'
  | 'discovery'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

export type LossReason =
  | 'price'
  | 'timing'
  | 'competitor'
  | 'no_budget'
  | 'no_authority'
  | 'no_response'
  | 'other';

export const LOSS_REASON_LABELS: Record<LossReason, string> = {
  price: 'ราคาสูงเกินงบ',
  timing: 'จังหวะเวลายังไม่พร้อม',
  competitor: 'เลือกคู่แข่ง',
  no_budget: 'ไม่มีงบประมาณ',
  no_authority: 'ผู้ติดต่อไม่มีอำนาจตัดสินใจ',
  no_response: 'ติดต่อไม่ได้ / เงียบหาย',
  other: 'เหตุผลอื่น ๆ',
};

export interface BantFlags {
  budget: boolean;
  authority: boolean;
  need: boolean;
  timeline: boolean;
}

export type ActivityKind =
  | 'note'
  | 'stage_change'
  | 'followup'
  | 'revival_copied';

export interface DealActivity {
  id: string;
  at: string;
  kind: ActivityKind;
  text: string;
}

export interface DealV2Fields {
  owner?: string;
  nextFollowUpDate?: string;
  notes?: string;
  bant?: BantFlags;
  source?: string;
  lossReason?: LossReason;
  lossNote?: string;
  discountPct?: number;
  floorValue?: number;
  quoteNo?: string;
  createdAt?: string;
  updatedAt?: string;
  activities?: DealActivity[];
}

export type AiMode = 'smart-template' | 'kie-ai';

export interface AiSourced {
  aiSource: AiMode;
}

export interface RoleplayRecord {
  id: string;
  at: string;
  userId: string;
  industryId: string;
  score: number;
  durationSec?: number;
  objectionsHandled?: number;
}

export type TranscriptionMode = 'server-whisper' | 'live-speech' | 'text-only';

export type KieTier = 'demo' | 'byok' | 'enterprise';

export interface KieSettingsPublic {
  baseUrl?: string;
  model?: string;
  tier?: KieTier;
  rememberKey: boolean;
}

export interface KieSettings extends KieSettingsPublic {
  apiKey: string;
  model: string;
  baseUrl: string;
  tier: KieTier;
  rememberKey: boolean;
}

export interface WorkspaceBackupV1 {
  app: 'crystal-sales-os';
  schemaVersion: number;
  exportedAt: string;
  data: {
    persona: unknown;
    deals: unknown[];
    packageTier: unknown;
    coachingChecks: unknown;
    roleplayHistory: RoleplayRecord[];
  };
}

export interface BackupSummary {
  schemaVersion: number;
  exportedAt: string;
  dealCount: number;
  roleplayCount: number;
  sessionCount: number;
  packageTier: PackageTier;
  hasPersona: boolean;
  companyName: string;
}

export type BackupValidationResult =
  | { ok: true; backup: WorkspaceBackupV1; summary: BackupSummary }
  | { ok: false; error: string };

export type BuyerSeniorityId = 'c_level' | 'manager' | 'procurement' | 'staff';

export type DrawerType = 'none' | 'persona' | 'notices' | 'settings' | 'guide';

export type PackageTier = 'core' | 'full';

export type TaxMode =
  | 'vat7_wht3'
  | 'vat7_wht1'
  | 'vat7_tax200'
  | 'vat7_standard'
  | 'vat_exempt';

export type IndustryCategory =
  | 'tech_service'
  | 'health_beauty'
  | 'property_auto'
  | 'manufacturing_b2b'
  | 'commerce_events';

export interface BusinessPersona {
  presetId?: string;
  companyName: string;
  industry: string;
  productService: string;
  targetCustomer: string;
  priceRange: string;
  uniqueValue: string;
  commonObjections: string;
  salesTone: string;
}

export interface PersonaPreset {
  id: string;
  label: string;
  subtitle: string;
  persona: BusinessPersona;
}

export interface LossPillarItem {
  id: 'people' | 'price' | 'product';
  label: string;
  pct: number;
  diagnosis: string;
  actionLabel: string;
  actionHref: '/roleplay' | '/crm' | '/team' | '/proposals';
}

export interface ProposalTierTemplate {
  key: 'standard' | 'recommended' | 'enterprise';
  name: string;
  badge?: string;
  multiplier: number;
  timeline: string;
  deliverables: string[];
}

export interface RolePlayCheckpoint {
  id: string;
  time: string;
  label: string;
  scriptHint: string;
  keywords: string[];
}

export interface SampleDealSeed {
  company: string;
  contactName: string;
  contactRole: string;
  phone: string;
  email: string;
  temp: LeadTemp;
  stage: DealStage;
  value: number;
  owner: string;
  isOverdue: boolean;
  source: string;
  painPoints: string[];
  objection: string;
  preMeetingBrief: string;
  nextBestActions: NextBestActionTones;
  rebuttal: string;
  notes?: string;
}

export interface IndustryPreset extends PersonaPreset {
  order: number;
  category: IndustryCategory;
  categoryLabel: string;
  keywords: string[];
  taxMode: TaxMode;
  taxBadge: string;
  taxNote: string;
  paymentTerms: string;
  defaultDealValue: number;
  websiteIntelHint: string;
  lossPillars: LossPillarItem[];
  coldEmail: {
    hookPainFallback: string;
    roiMetricText: string;
    ctaLine: string;
  };
  productSuggestion: {
    standardName: string;
    recommendedName: string;
    enterpriseName: string;
    fitReason: string;
    caseStudyTitle: string;
    caseStudyOutcome: string;
  };
  proposalTiers: ProposalTierTemplate[];
  roleplay: {
    buyerOpenings: Record<BuyerSeniorityId, string>;
    buyerReplies: Record<BuyerSeniorityId, string>;
    buyerCloseReply: string;
    checkpoints: RolePlayCheckpoint[];
    quickReplies: [string, string, string];
    leaderQuickPitch: string;
    sampleObjection: string;
  };
  xray: {
    roleLabel: string;
    hourlyCostThb: number;
    defaultBottlenecks: string[];
    humanNodes: Array<{ title: string; detail: string }>;
    industryFocusNote: string;
  };
  record: {
    demoCompany: string;
    demoContact: string;
    demoSummary: string;
    demoTranscript: string;
    demoPainPoints: string[];
    demoObjections: string[];
    demoNextSteps: string[];
    firstMeetingDevelop: [string, string];
    proposalMeetingDevelop: [string, string];
  };
  team: {
    objectionHeatmap: ObjectionStat[];
    quizIdealCloseOption: string;
    quizCustomerReadyClose: string;
  };
  sampleDeals: SampleDealSeed[];
}

export interface BuyerPersona {
  id: BuyerSeniorityId;
  label: string;
  title: string;
  traits: string;
  focusAreas: string[];
  openingLine: string;
}

export interface NextBestActionTones {
  formal: string;
  friendly: string;
  direct: string;
}

export interface Deal extends DealV2Fields {
  id: string;
  company: string;
  contactName: string;
  contactRole: string;
  phone: string;
  email: string;
  temp: LeadTemp;
  stage: DealStage;
  value: number;
  owner: string;
  lastContactDate: string;
  nextFollowUpDate: string;
  isOverdue: boolean;
  source: string;
  painPoints: string[];
  objection: string;
  preMeetingBrief: string;
  nextBestActions: NextBestActionTones;
  rebuttal: string;
  notes?: string;
}

export interface WeeklyStat {
  label: string;
  leads: number;
  won: number;
  followUp: number;
  lost: number;
  revenue: number;
}

export interface TeamRep {
  id: string;
  name: string;
  role: string;
  avatarInitials: string;
  score: number;
  status: 'PASS' | 'NEEDS_DRILL';
  callsCount: number;
  winRate: number;
  avgDealValue: number;
  topStrength: string;
  coachingFocus: string;
  recentObjection: string;
}

export interface ObjectionStat {
  id: string;
  category: string;
  percentage: number;
  winRateWhenHandled: number;
  sampleRebuttal: string;
}

export interface CallFeedItem {
  id: string;
  repName: string;
  company: string;
  contactName: string;
  durationSec: number;
  timestamp: string;
  temp: LeadTemp;
  score: number;
  summary: string;
  keyObjection: string;
  momHighlight: string;
}

export interface RolePlayRematch {
  dealId?: string;
  company: string;
  contactName?: string;
  buyerLevel: BuyerSeniorityId;
  scenario: string;
  objectionToPractice: string;
  source: 'record' | 'team' | 'crm';
}
