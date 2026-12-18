import { PlanDtoSchema, UserDtoSchema, UpstreamError, type ServiceClient, type CallContext, type PlanDto, type UserDto } from '@lovable/common';

/** Replaces the Feign `AccountClient` (path "/account"). Forwards the caller's bearer token. */
export class AccountClient {
  constructor(private readonly http: ServiceClient) {}

  /** `Optional<UserDto>`: undefined when no user has that e-mail. */
  getUserByEmail(email: string, ctx: CallContext): Promise<UserDto | undefined> {
    return this.http.getJson('/internal/v1/users/by-email', UserDtoSchema, ctx, { email });
  }

  async getUserById(id: number, ctx: CallContext): Promise<UserDto | undefined> {
    try {
      return await this.http.getJson(`/internal/v1/users/${id}`, UserDtoSchema, ctx);
    } catch (err) {
      if (err instanceof UpstreamError && err.upstreamStatus === 404) return undefined;
      throw err;
    }
  }

  async getCurrentPlan(ctx: CallContext): Promise<PlanDto> {
    const plan = await this.http.getJson('/internal/v1/billing/current-plan', PlanDtoSchema, ctx);
    if (!plan) throw new UpstreamError(200, '/internal/v1/billing/current-plan', 'empty plan');
    return plan;
  }
}

export interface AccountApi {
  getUserByEmail: AccountClient['getUserByEmail'];
  getUserById: AccountClient['getUserById'];
  getCurrentPlan: AccountClient['getCurrentPlan'];
}
