import { ResourceNotFoundError, SubscriptionStatus, type PlanDto } from '@lovable/common';
import type {
  PlanRecord,
  PlanRepository,
  SubscriptionRepository,
  UserRepository,
} from '../repositories/types.js';
import type { SubscriptionResponse } from '../schemas.js';

export interface FreeTier {
  name: string;
  maxProjects: number;
  maxTokensPerDay: number;
}

const CURRENT_STATUSES = [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE, SubscriptionStatus.TRIALING] as const;

export const toPlanDto = (plan: PlanRecord): PlanDto => ({
  id: plan.id,
  name: plan.name,
  maxProjects: plan.maxProjects,
  maxTokensPerDay: plan.maxTokensPerDay,
  unlimitedAi: plan.unlimitedAi,
  price: null, // Plan has no price column; Java's mapper left it null too
});

export class SubscriptionService {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly users: UserRepository,
    private readonly plans: PlanRepository,
    private readonly freeTier: FreeTier,
  ) {}

  /** GET /api/me/subscription. No subscription -> all-null body (Java mapped `new Subscription()`). */
  async getCurrentSubscription(userId: number): Promise<SubscriptionResponse> {
    const sub = await this.subscriptions.findByUserIdAndStatusIn(userId, CURRENT_STATUSES);
    if (!sub) return { plan: null, status: null, currentPeriodEnd: null, tokensUsedThisCycle: null };
    return {
      plan: toPlanDto(sub.plan),
      status: sub.status,
      currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
      tokensUsedThisCycle: null, // never populated in Java
    };
  }

  /**
   * GET /internal/v1/billing/current-plan.
   * Java returned `null` for users without a subscription, which made workspace-service NPE on
   * `plan.maxProjects()` (nobody could create a project before buying a plan). We return a free tier.
   */
  async getCurrentPlan(userId: number): Promise<PlanDto> {
    const sub = await this.subscriptions.findByUserIdAndStatusIn(userId, CURRENT_STATUSES);
    if (sub) return toPlanDto(sub.plan);
    return {
      id: null,
      name: this.freeTier.name,
      maxProjects: this.freeTier.maxProjects,
      maxTokensPerDay: this.freeTier.maxTokensPerDay,
      unlimitedAi: false,
      price: null,
    };
  }

  async activateSubscription(userId: number, planId: number, stripeSubscriptionId: string): Promise<void> {
    if (await this.subscriptions.existsByStripeSubscriptionId(stripeSubscriptionId)) return; // idempotent
    const user = await this.users.findById(userId);
    if (!user) throw new ResourceNotFoundError('User', userId);
    const plan = await this.plans.findById(planId);
    if (!plan) throw new ResourceNotFoundError('Plan', planId);
    await this.subscriptions.create({
      userId,
      planId,
      stripeSubscriptionId,
      status: SubscriptionStatus.INCOMPLETE,
    });
  }

  async updateSubscription(
    gatewaySubscriptionId: string,
    update: {
      status?: SubscriptionStatus | null;
      periodStart?: Date | null;
      periodEnd?: Date | null;
      cancelAtPeriodEnd?: boolean | null;
      planId?: number | null;
    },
  ): Promise<void> {
    const sub = await this.getSubscription(gatewaySubscriptionId);
    const patch: Parameters<SubscriptionRepository['update']>[1] = {};
    if (update.status && update.status !== sub.status) patch.status = update.status;
    if (update.periodStart && update.periodStart.getTime() !== sub.currentPeriodStart?.getTime()) {
      patch.currentPeriodStart = update.periodStart;
    }
    if (update.periodEnd && update.periodEnd.getTime() !== sub.currentPeriodEnd?.getTime()) {
      patch.currentPeriodEnd = update.periodEnd;
    }
    // Java compared two Boolean objects with `!=` (reference comparison); compare values here.
    if (update.cancelAtPeriodEnd != null && update.cancelAtPeriodEnd !== sub.cancelAtPeriodEnd) {
      patch.cancelAtPeriodEnd = update.cancelAtPeriodEnd;
    }
    if (update.planId != null && update.planId !== sub.plan.id) {
      const plan = await this.plans.findById(update.planId);
      if (!plan) throw new ResourceNotFoundError('Plan', update.planId);
      patch.planId = plan.id;
    }
    if (Object.keys(patch).length > 0) await this.subscriptions.update(sub.id, patch);
  }

  async cancelSubscription(gatewaySubscriptionId: string): Promise<void> {
    const sub = await this.getSubscription(gatewaySubscriptionId);
    await this.subscriptions.update(sub.id, { status: SubscriptionStatus.CANCELED });
  }

  /** Java mutated the entity without saving (no @Transactional) so renewals were silently lost. */
  async renewSubscriptionPeriod(gatewaySubscriptionId: string, periodStart: Date | null, periodEnd: Date | null): Promise<void> {
    const sub = await this.getSubscription(gatewaySubscriptionId);
    const becomesActive = sub.status === SubscriptionStatus.PAST_DUE || sub.status === SubscriptionStatus.INCOMPLETE;
    await this.subscriptions.update(sub.id, {
      currentPeriodStart: periodStart ?? sub.currentPeriodEnd,
      currentPeriodEnd: periodEnd,
      ...(becomesActive ? { status: SubscriptionStatus.ACTIVE } : {}),
    });
  }

  async markSubscriptionPastDue(gatewaySubscriptionId: string): Promise<void> {
    const sub = await this.getSubscription(gatewaySubscriptionId);
    if (sub.status === SubscriptionStatus.PAST_DUE) return;
    await this.subscriptions.update(sub.id, { status: SubscriptionStatus.PAST_DUE });
  }

  private async getSubscription(gatewaySubscriptionId: string) {
    const sub = await this.subscriptions.findByStripeSubscriptionId(gatewaySubscriptionId);
    if (!sub) throw new ResourceNotFoundError('Subscription', gatewaySubscriptionId);
    return sub;
  }
}
