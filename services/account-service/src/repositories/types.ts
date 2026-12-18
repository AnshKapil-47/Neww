import type { SubscriptionStatus } from '@lovable/common';

export interface UserRecord {
  id: number;
  username: string | null;
  password: string | null;
  name: string | null;
  stripeCustomerId: string | null;
  deletedAt: Date | null;
}

export interface PlanRecord {
  id: number;
  name: string | null;
  stripePriceId: string | null;
  maxProjects: number | null;
  maxTokensPerDay: number | null;
  unlimitedAi: boolean | null;
}

export interface SubscriptionRecord {
  id: number;
  userId: number;
  plan: PlanRecord;
  status: SubscriptionStatus | null;
  stripeSubscriptionId: string | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean | null;
}

export type SubscriptionPatch = Partial<
  Pick<
    SubscriptionRecord,
    'status' | 'currentPeriodStart' | 'currentPeriodEnd' | 'cancelAtPeriodEnd'
  > & { planId: number }
>;

export interface UserRepository {
  findById(id: number): Promise<UserRecord | null>;
  findByUsername(username: string): Promise<UserRecord | null>;
  findByUsernameIgnoreCase(username: string): Promise<UserRecord | null>;
  create(input: { username: string; name: string; passwordHash: string }): Promise<UserRecord>;
  setStripeCustomerId(id: number, stripeCustomerId: string): Promise<void>;
}

export interface PlanRepository {
  findById(id: number): Promise<PlanRecord | null>;
  findByStripePriceId(stripePriceId: string): Promise<PlanRecord | null>;
}

export interface SubscriptionRepository {
  findByUserIdAndStatusIn(
    userId: number,
    statuses: readonly SubscriptionStatus[],
  ): Promise<SubscriptionRecord | null>;
  existsByStripeSubscriptionId(id: string): Promise<boolean>;
  findByStripeSubscriptionId(id: string): Promise<SubscriptionRecord | null>;
  create(input: {
    userId: number;
    planId: number;
    stripeSubscriptionId: string;
    status: SubscriptionStatus;
  }): Promise<void>;
  update(id: number, patch: SubscriptionPatch): Promise<void>;
}
