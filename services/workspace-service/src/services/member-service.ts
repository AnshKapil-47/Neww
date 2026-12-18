import {
  BadRequestError,
  ProjectRole,
  ResourceNotFoundError,
  type CallContext,
} from '@lovable/common';
import type { AccountApi } from '../clients/account-client.js';
import type { MemberRecord, MemberRepository, ProjectRepository } from '../repositories/types.js';

export interface MemberResponse {
  userId: number;
  username: string | null;
  name: string | null;
  projectRole: ProjectRole;
  invitedAt: string | null;
}

export class MemberService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly members: MemberRepository,
    private readonly account: AccountApi,
  ) {}

  /**
   * Java's mapper left `username`/`name` null (ProjectMember has no such fields). We resolve them from
   * account-service; a lookup failure degrades to null instead of failing the whole listing.
   */
  async getProjectMembers(projectId: number, ctx: CallContext): Promise<MemberResponse[]> {
    const members = await this.members.list(projectId);
    return Promise.all(members.map((m) => this.toResponse(m, ctx)));
  }

  async inviteMember(
    projectId: number,
    requesterId: number,
    request: { username: string; role: ProjectRole },
    ctx: CallContext,
  ): Promise<MemberResponse> {
    await this.requireProject(projectId);
    const invitee = await this.account.getUserByEmail(request.username, ctx);
    if (!invitee) throw new ResourceNotFoundError('User', request.username);
    if (invitee.id === requesterId) throw new BadRequestError('Cannot invite yourself');
    if (await this.members.find(projectId, invitee.id)) throw new BadRequestError('Cannot invite once again');

    const member = await this.members.add({ projectId, userId: invitee.id, role: request.role });
    return this.toResponse(member, ctx, invitee);
  }

  async updateMemberRole(projectId: number, memberId: number, role: ProjectRole, ctx: CallContext): Promise<MemberResponse> {
    await this.requireProject(projectId);
    const member = await this.requireMember(projectId, memberId);
    if (member.role === ProjectRole.OWNER && role !== ProjectRole.OWNER) await this.assertNotLastOwner(projectId);
    return this.toResponse(await this.members.updateRole(projectId, memberId, role), ctx);
  }

  async removeProjectMember(projectId: number, memberId: number): Promise<void> {
    await this.requireProject(projectId);
    const member = await this.requireMember(projectId, memberId);
    if (member.role === ProjectRole.OWNER) await this.assertNotLastOwner(projectId);
    await this.members.remove(projectId, memberId);
  }

  // Java allowed removing/demoting the only OWNER, leaving a project nobody could manage.
  private async assertNotLastOwner(projectId: number): Promise<void> {
    if ((await this.members.countOwners(projectId)) <= 1) {
      throw new BadRequestError('A project must keep at least one owner');
    }
  }

  private async requireProject(projectId: number): Promise<void> {
    if (!(await this.projects.findActiveById(projectId))) throw new ResourceNotFoundError('Project', projectId);
  }

  private async requireMember(projectId: number, userId: number): Promise<MemberRecord> {
    const m = await this.members.find(projectId, userId);
    if (!m) throw new ResourceNotFoundError('Member', userId); // Java: NoSuchElement/RuntimeException -> 500
    return m;
  }

  private async toResponse(
    m: MemberRecord,
    ctx: CallContext,
    known?: { username: string; name: string | null },
  ): Promise<MemberResponse> {
    const user = known ?? (await this.account.getUserById(m.userId, ctx).catch(() => undefined));
    return {
      userId: m.userId,
      username: user?.username ?? null,
      name: user?.name ?? null,
      projectRole: m.role,
      invitedAt: m.invitedAt?.toISOString() ?? null,
    };
  }
}
