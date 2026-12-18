import {
  BadRequestError,
  type ProjectPermission,
  ResourceNotFoundError,
  roleHasPermission,
  type CallContext,
} from '@lovable/common';
import type { AccountApi } from '../clients/account-client.js';
import type { ProjectRepository, ProjectWithRole } from '../repositories/types.js';
import type { TemplateService } from './template-service.js';

export class ProjectService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly template: TemplateService,
    private readonly account: AccountApi,
  ) {}

  async createProject(userId: number, name: string, ctx: CallContext) {
    if (!(await this.canCreateNewProject(userId, ctx))) {
      throw new BadRequestError('User cannot create a New Project with current plan, Upgrade plan now.');
    }
    const project = await this.projects.createWithOwner(name, userId);
    try {
      await this.template.initializeProjectFromTemplate(project.id);
    } catch (err) {
      // Java rolled the DB transaction back; we compensate (object-storage cleanup is done by the template service).
      await this.projects.purge(project.id);
      throw err;
    }
    return project;
  }

  getUserProjects(userId: number): Promise<ProjectWithRole[]> {
    return this.projects.findAllAccessibleByUser(userId);
  }

  async getUserProjectById(projectId: number, userId: number): Promise<ProjectWithRole> {
    const found = await this.projects.findAccessibleByIdWithRole(projectId, userId);
    if (!found) throw new ResourceNotFoundError('Project', projectId); // Java: 400 "Project not found"
    return found;
  }

  async updateProject(projectId: number, userId: number, name: string) {
    await this.getUserProjectById(projectId, userId);
    return this.projects.rename(projectId, name);
  }

  async softDelete(projectId: number, userId: number): Promise<void> {
    await this.getUserProjectById(projectId, userId);
    await this.projects.softDelete(projectId);
  }

  /** SecurityExpressions.hasPermission. Soft-deleted projects grant nothing. */
  async hasPermission(projectId: number, userId: number, permission: ProjectPermission): Promise<boolean> {
    const role = await this.projects.findRole(projectId, userId);
    return role !== null && roleHasPermission(role, permission);
  }

  /** Java NPE'd on a null plan; here a plan without maxProjects is treated as unlimited. */
  private async canCreateNewProject(userId: number, ctx: CallContext): Promise<boolean> {
    const plan = await this.account.getCurrentPlan(ctx);
    if (plan.maxProjects === null) return true;
    return (await this.projects.countOwnedByUser(userId)) < plan.maxProjects;
  }
}
