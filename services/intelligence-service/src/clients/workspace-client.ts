import { FileTreeDtoSchema, PlanDtoSchema, UpstreamError, type CallContext, type PlanDto, type ProjectPermissionName, type ServiceClient } from '@lovable/common';
import { z } from 'zod';

/** Replaces the Feign `WorkspaceClient` (path "/workspace"). Forwards the caller's bearer token. */
export class WorkspaceClient {
  constructor(private readonly http: ServiceClient) {}

  async getFileTree(projectId: number, ctx: CallContext): Promise<string[]> {
    const tree = await this.http.getJson(`/internal/v1/projects/${projectId}/files/tree`, FileTreeDtoSchema, ctx);
    return (tree?.files ?? []).map((f) => f.path);
  }

  getFileContent(projectId: number, path: string, ctx: CallContext): Promise<string> {
    return this.http.getText(`/internal/v1/projects/${projectId}/files/content`, ctx, { path });
  }

  /** The enum *name* (EDIT) travels over HTTP, like Spring's enum binding. */
  async checkPermission(projectId: number, permission: ProjectPermissionName, ctx: CallContext): Promise<boolean> {
    const allowed = await this.http.getJson(`/internal/v1/projects/${projectId}/permissions/check`, z.boolean(), ctx, { permission });
    return allowed === true;
  }
}

/** Replaces the Feign `AccountClient.getCurrentSubscribedPLanByUser` (only used for token limits). */
export class AccountPlanClient {
  constructor(private readonly http: ServiceClient) {}

  async getCurrentPlan(ctx: CallContext): Promise<PlanDto> {
    const plan = await this.http.getJson('/internal/v1/billing/current-plan', PlanDtoSchema, ctx);
    if (!plan) throw new UpstreamError(200, '/internal/v1/billing/current-plan', 'empty plan');
    return plan;
  }
}

export interface WorkspaceApi {
  getFileTree: WorkspaceClient['getFileTree'];
  getFileContent: WorkspaceClient['getFileContent'];
  checkPermission: WorkspaceClient['checkPermission'];
}
export interface AccountPlanApi {
  getCurrentPlan: AccountPlanClient['getCurrentPlan'];
}
