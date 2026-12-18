import type { SubscriptionStatus } from '@lovable/common';
import type { PrismaClient } from '../generated/prisma/client.js';
import type {
  PlanRecord,
  PlanRepository,
  SubscriptionPatch,
  SubscriptionRecord,
  SubscriptionRepository,
  UserRecord,
  UserRepository,
} from './types.js';

// Hibernate used BIGINT ids; Prisma returns bigint, the rest of the service works with number.
const num = (v: bigint): number => Number(v);

const toUser = (u: {
  id: bigint;
  username: string | null;
  password: string | null;
  name: string | null;
  stripeCustomerId: string | null;
  deletedAt: Date | null;
}): UserRecord => ({ ...u, id: num(u.id) });

const toPlan = (p: {
  id: bigint;
  name: string | null;
  stripePriceId: string | null;
  maxProjects: number | null;
  maxTokensPerDay: number | null;
  unlimitedAi: boolean | null;
}): PlanRecord => ({
  id: num(p.id),
  name: p.name,
  stripePriceId: p.stripePriceId,
  maxProjects: p.maxProjects,
  maxTokensPerDay: p.maxTokensPerDay,
  unlimitedAi: p.unlimitedAi,
});

type SubWithPlan = Parameters<typeof toSub>[0];
function toSub(s: {
  id: bigint;
  userId: bigint;
  status: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean | null;
  plan: Parameters<typeof toPlan>[0];
}): SubscriptionRecord {
  return {
    id: num(s.id),
    userId: num(s.userId),
    plan: toPlan(s.plan),
    status: s.status as SubscriptionStatus | null,
    stripeSubscriptionId: s.stripeSubscriptionId,
    currentPeriodStart: s.currentPeriodStart,
    currentPeriodEnd: s.currentPeriodEnd,
    cancelAtPeriodEnd: s.cancelAtPeriodEnd,
  };
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: PrismaClient) {}

  async findById(id: number) {
    const u = await this.db.user.findUnique({ where: { id: BigInt(id) } });
    return u ? toUser(u) : null;
  }
  async findByUsername(username: string) {
    const u = await this.db.user.findFirst({ where: { username } });
    return u ? toUser(u) : null;
  }
  async findByUsernameIgnoreCase(username: string) {
    const u = await this.db.user.findFirst({ where: { username: { equals: username, mode: 'insensitive' } } });
    return u ? toUser(u) : null;
  }
  async create(input: { username: string; name: string; passwordHash: string }) {
    const now = new Date();
    const u = await this.db.user.create({
      data: { username: input.username, name: input.name, password: input.passwordHash, createdAt: now, updatedAt: now },
    });
    return toUser(u);
  }
  async setStripeCustomerId(id: number, stripeCustomerId: string) {
    await this.db.user.update({ where: { id: BigInt(id) }, data: { stripeCustomerId, updatedAt: new Date() } });
  }
}

export class PrismaPlanRepository implements PlanRepository {
  constructor(private readonly db: PrismaClient) {}

  async findById(id: number) {
    const p = await this.db.plan.findUnique({ where: { id: BigInt(id) } });
    return p ? toPlan(p) : null;
  }
  async findByStripePriceId(stripePriceId: string) {
    const p = await this.db.plan.findUnique({ where: { stripePriceId } });
    return p ? toPlan(p) : null;
  }
}

export class PrismaSubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly db: PrismaClient) {}

  async findByUserIdAndStatusIn(userId: number, statuses: readonly SubscriptionStatus[]) {
    const s: SubWithPlan | null = await this.db.subscription.findFirst({
      where: { userId: BigInt(userId), status: { in: [...statuses] } },
      include: { plan: true },
      orderBy: { id: 'desc' },
    });
    return s ? toSub(s) : null;
  }
  async existsByStripeSubscriptionId(id: string) {
    return (await this.db.subscription.count({ where: { stripeSubscriptionId: id } })) > 0;
  }
  async findByStripeSubscriptionId(id: string) {
    const s = await this.db.subscription.findFirst({ where: { stripeSubscriptionId: id }, include: { plan: true } });
    return s ? toSub(s) : null;
  }
  async create(input: { userId: number; planId: number; stripeSubscriptionId: string; status: SubscriptionStatus }) {
    const now = new Date();
    await this.db.subscription.create({
      data: {
        userId: BigInt(input.userId),
        planId: BigInt(input.planId),
        stripeSubscriptionId: input.stripeSubscriptionId,
        status: input.status,
        cancelAtPeriodEnd: false,
        createdAt: now,
        updatedAt: now,
      },
    });
  }
  async update(id: number, patch: SubscriptionPatch) {
    const { planId, ...rest } = patch;
    await this.db.subscription.update({
      where: { id: BigInt(id) },
      data: { ...rest, ...(planId !== undefined ? { planId: BigInt(planId) } : {}), updatedAt: new Date() },
    });
  }
}
