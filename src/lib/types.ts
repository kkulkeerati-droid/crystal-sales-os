export type LeadTemp = 'hot' | 'warm' | 'cold';

export type DealStage =
  | 'new'
  | 'discovery'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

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

export interface Deal {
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

export interface KieSettings {
  apiKey: string;
  model: string;
  baseUrl: string;
  tier: 'demo' | 'byok' | 'enterprise';
}
