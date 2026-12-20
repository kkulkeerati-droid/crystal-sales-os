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

export interface MeddicFlags {
  metrics: boolean;
  economicBuyer: boolean;
  decisionCriteria: boolean;
  decisionProcess: boolean;
  identifyPain: boolean;
  champion: boolean;
  paperProcess: boolean;
}

export type StakeholderRole =
  | 'owner'
  | 'specifier'
  | 'purchasing'
  | 'approver'
  | 'dealer';

export type StakeholderStance = 'champion' | 'neutral' | 'blocker';

export interface BuyingStakeholder {
  id: string;
  name: string;
  role: StakeholderRole;
  stance: StakeholderStance;
  notes?: string;
}

export interface PdpaConsentAudit {
  recordingConsent: boolean;
  aiProcessingConsent: boolean;
  coachingConsent: boolean;
  noExternalShareConsent: boolean;
  consentedAt: string;
}

export interface CallScorecardMetrics {
  talkRatioRepPct: number;
  talkRatioCustomerPct: number;
  questionCount: number;
  antiInterrogationScore: number;
  outcomeVsSpecScore: number;
  overallScore: number;
  verdict: string;
}

export type ForecastCategory = 'commit' | 'best_case' | 'pipeline';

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

export type AgentId =
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'A7'
  | 'A8'
  | 'A9'
  | 'A10'
  | 'A11';

export type AgentStageGroup =
  | 'command'
  | 'first'
  | 'proposal'
  | 'conclusion'
  | 'development';

export type CrmName =
  | 'hubspot'
  | 'salesforce'
  | 'pipedrive'
  | 'zoho'
  | 'gsheet'
  | 'excel'
  | 'other';

export const CRM_NAME_LABELS: Record<CrmName, string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  pipedrive: 'Pipedrive',
  zoho: 'Zoho CRM',
  gsheet: 'Google Sheets',
  excel: 'Microsoft Excel',
  other: 'CRM อื่น ๆ',
};

export type MeetingStage = 'first' | 'proposal';

export type ObjectionCategory =
  | 'price'
  | 'product'
  | 'competitor'
  | 'timing'
  | 'trust'
  | 'other';

export const OBJECTION_CATEGORY_LABELS: Record<ObjectionCategory, string> = {
  price: 'ราคาและงบประมาณ',
  product: 'ฟีเจอร์และสเปกสินค้า',
  competitor: 'คู่แข่งและการเปรียบเทียบ',
  timing: 'จังหวะเวลาและความเร่งด่วน',
  trust: 'ความน่าเชื่อถือและเคสอ้างอิง',
  other: 'ข้อโต้แย้งอื่น ๆ',
};

export interface OnboardingConfig {
  completedAt?: string;
  skippedAt?: string;
  industryPreset: string;
  teamSize: number;
  hasExistingCrm: boolean;
  crmName?: CrmName;
  wantsApiSync: boolean;
}

export interface ProductFile {
  id: string;
  name: string;
  text: string;
  addedAt: string;
}

export interface CaseStudy {
  id: string;
  customer: string;
  industry?: string;
  problem: string;
  solution: string;
  result: string;
  productIds?: string[];
}

export interface KnowledgeBase {
  websiteUrl?: string;
  fanpageUrl?: string;
  productFiles: ProductFile[];
  caseStudies: CaseStudy[];
}

export type PrepSourceType = 'url' | 'pasted' | 'hypothesis';
export type ConfidenceLevel = 'low' | 'medium' | 'high';

export interface PrepBriefItem {
  text: string;
  source: PrepSourceType;
  confidence: ConfidenceLevel;
  needsVerification?: boolean;
}

export interface PrepBrief {
  id: string;
  company: string;
  url?: string;
  generatedAt: string;
  dealId?: string;
  snapshot: PrepBriefItem[];
  likelyPains: PrepBriefItem[];
  talkingPoints: PrepBriefItem[];
  questionsToAsk: PrepBriefItem[];
  suggestedProductNames: string[];
  suggestedCaseStudyIds: string[];
}

export interface MeetingMom {
  summary: string;
  painPoints: string[];
  budget?: string;
  decisionMakers: string[];
  nextSteps: string[];
}

export interface MeetingObjection {
  text: string;
  category: ObjectionCategory;
  productId?: string;
}

export interface StuckQuestion {
  question: string;
  productId?: string;
  answered: boolean;
}

export type MeetingSkillKey = 'discovery' | 'objection' | 'closing' | 'rapport';

export interface MeetingSkills {
  discovery: number;
  objection: number;
  closing: number;
  rapport: number;
}

export interface MeetingRecord {
  id: string;
  dealId: string;
  repId: string;
  stage: MeetingStage;
  recordedAt: string;
  durationMin?: number;
  mom: MeetingMom;
  objections: MeetingObjection[];
  stuckQuestions: StuckQuestion[];
  skills: MeetingSkills;
  transcript?: string;
  pdpaConsent?: PdpaConsentAudit;
  callScorecard?: CallScorecardMetrics;
}

export type CrmDraftStatus = 'draft' | 'applied' | 'dismissed';

export interface CrmDraftFieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface CrmDraft {
  id: string;
  recordId: string;
  dealId: string;
  createdAt: string;
  status: CrmDraftStatus;
  appliedAt?: string;
  summary: string;
  suggestedStage?: DealStage;
  suggestedTemp?: LeadTemp;
  suggestedNextFollowUpDate?: string;
  suggestedPainPoints?: string[];
  suggestedObjection?: string;
  suggestedNotes?: string;
  suggestedBant?: Partial<BantFlags>;
  changes: CrmDraftFieldChange[];
}

export interface DealOutcome {
  dealId: string;
  result: 'won' | 'lost';
  closedAt: string;
  reasons: string[];
  evidenceRecordIds: string[];
  note?: string;
}

export interface CoachingPlan {
  repId: string;
  focusSkills: MeetingSkillKey[];
  d30: string[];
  d60: string[];
  d90: string[];
  basedOnRecordIds: string[];
  updatedAt?: string;
}

export type BusinessInsightArea =
  | 'product'
  | 'service'
  | 'pricing'
  | 'promotion';

export interface BusinessInsight {
  id: string;
  area: BusinessInsightArea;
  finding: string;
  evidenceCount: number;
  recordIds: string[];
  quotes?: Array<{ text: string; recordId: string }>;
  trend?: 'up' | 'stable' | 'down';
  action: string;
  confidence: ConfidenceLevel;
}

export type BackupImportMode = 'replace' | 'merge';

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
  prepBrief?: PrepBrief;
}

export type AiMode = 'smart-template' | 'kie-ai';

export type AiProvider = 'gemini' | 'kie' | 'openai';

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

export type TranscriptionMode =
  | 'server-whisper'
  | 'client-gemini'
  | 'live-speech'
  | 'text-only';

export type KieTier = 'demo' | 'byok' | 'enterprise';

export interface KieSettingsPublic {
  baseUrl?: string;
  model?: string;
  tier?: KieTier;
  provider?: AiProvider;
  rememberKey: boolean;
}

export interface KieSettings extends KieSettingsPublic {
  apiKey: string;
  model: string;
  baseUrl: string;
  tier: KieTier;
  provider?: AiProvider;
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
    onboarding?: OnboardingConfig | null;
    knowledge?: KnowledgeBase;
    meetingRecords?: MeetingRecord[];
    crmDrafts?: CrmDraft[];
    outcomes?: DealOutcome[];
    coachingPlans?: CoachingPlan[];
    actionedInsightIds?: string[];
  };
}

export interface BackupSummary {
  schemaVersion: number;
  exportedAt: string;
  dealCount: number;
  roleplayCount: number;
  sessionCount: number;
  meetingRecordCount?: number;
  caseStudyCount?: number;
  productFileCount?: number;
  outcomeCount?: number;
  crmDraftCount?: number;
  packageTier: PackageTier;
  hasPersona: boolean;
  companyName: string;
}

export type BackupValidationResult =
  | { ok: true; backup: WorkspaceBackupV1; summary: BackupSummary }
  | { ok: false; error: string };

export type BuyerSeniorityId = 'c_level' | 'manager' | 'procurement' | 'staff';

export type DrawerType =
  | 'none'
  | 'persona'
  | 'onboarding'
  | 'notices'
  | 'settings'
  | 'guide';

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
  meddic?: MeddicFlags;
  stakeholders?: BuyingStakeholder[];
  stageEvidence?: string;
  quoteVersion?: number;
  doNotContact?: boolean;
  forecastCategory?: ForecastCategory;
  taxId?: string;
  pp20Registered?: boolean;
  creditDays?: number;
  whtApplicable?: boolean;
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
