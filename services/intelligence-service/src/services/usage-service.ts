import { HttpError, type CallContext } from '@lovable/common';
import type { AccountPlanApi } from '../clients/workspace-client.js';
import type { UsageRepository } from '../repositories/types.js';

export interface UsageSettings {
  /** ENFORCE_TOKEN_LIMITS */
  enforce: boolean;
  timeZone: string;
}

/** yyyy-mm-dd of `now` in `timeZone` (en-CA formats as ISO). */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Port of UsageServiceImpl; the limit check only runs when ENFORCE_TOKEN_LIMITS=true. */
export class UsageService {
  constructor(
    private readonly repo: UsageRepository,
    private readonly account: AccountPlanApi,
    private readonly settings: UsageSettings,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async recordTokenUsage(userId: number, tokens: number): Promise<void> {
    if (tokens <= 0) return;
    await this.repo.addTokens(userId, localDate(this.clock(), this.settings.timeZone), tokens);
  }

  async checkDailyTokensUsage(userId: number, ctx: CallContext): Promise<void> {
    if (!this.settings.enforce) return;
    const plan = await this.account.getCurrentPlan(ctx);
    if (plan.unlimitedAi) return;
    // Java unboxed a null limit (NPE); a plan without a limit is treated as "no limit".
    if (plan.maxTokensPerDay === null) return;
    const used = await this.repo.getTokens(userId, localDate(this.clock(), this.settings.timeZone));
    if (used >= plan.maxTokensPerDay) throw new HttpError('TOO_MANY_REQUESTS', 'Daily limit reached, Upgrade now');
  }
}
