export type PlanTier = 'solo' | 'pro_team' | 'executive' | 'corporate';

export interface PlanLimitSpec {
  tier: PlanTier;
  label: string;
  priceThb: number;
  maxSeats: number;
  dailyAiLimit: number;
  dailyAudioLimit: number;
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimitSpec> = {
  solo: {
    tier: 'solo',
    label: 'Solo',
    priceThb: 6900,
    maxSeats: 1,
    dailyAiLimit: 60,
    dailyAudioLimit: 15,
  },
  pro_team: {
    tier: 'pro_team',
    label: 'Pro Team',
    priceThb: 19900,
    maxSeats: 10,
    dailyAiLimit: 300,
    dailyAudioLimit: 60,
  },
  executive: {
    tier: 'executive',
    label: 'Executive Coaching',
    priceThb: 59000,
    maxSeats: 25,
    dailyAiLimit: 800,
    dailyAudioLimit: 150,
  },
  corporate: {
    tier: 'corporate',
    label: 'Corporate On-Site',
    priceThb: 89000,
    maxSeats: 200,
    dailyAiLimit: 3000,
    dailyAudioLimit: 500,
  },
};

export const PLAN_TIER_ORDER: readonly PlanTier[] = [
  'solo',
  'pro_team',
  'executive',
  'corporate',
];

export function isPlanTier(v: unknown): v is PlanTier {
  return (
    typeof v === 'string' &&
    Object.prototype.hasOwnProperty.call(PLAN_LIMITS, v)
  );
}

export function getPlanLimits(tier: unknown): PlanLimitSpec {
  return isPlanTier(tier) ? PLAN_LIMITS[tier] : PLAN_LIMITS.solo;
}
