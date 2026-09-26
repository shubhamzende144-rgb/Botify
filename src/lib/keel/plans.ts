export const PLANS = {
  starter: { label: "Starter", monthlyMessageLimit: 2000 },
  growth: { label: "Growth", monthlyMessageLimit: 20000 },
  scale: { label: "Scale", monthlyMessageLimit: 100000 },
} as const;

export type PlanId = keyof typeof PLANS;

export function planLimit(plan: string): number {
  if (plan in PLANS) return PLANS[plan as PlanId].monthlyMessageLimit;
  return PLANS.starter.monthlyMessageLimit;
}

export function isPlan(value: string): value is PlanId {
  return value in PLANS;
}
