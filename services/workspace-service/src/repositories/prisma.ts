import type { ProjectRole } from '@lovable/common';
import type { PrismaClient } from '../generated/prisma/client.js';
import type {
  FileRepository,
  MemberRecord,
  MemberRepository,
  ProjectRecord,
  ProjectRepository,
  ProjectWithRole,
} from './types.js';

const num = (v: bigint): number => Number(v);

interface ProjectRow {
  id: bigint;
  name: string;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}
const toProject = (p: ProjectRow): ProjectRecord => ({ ...p, id: num(p.id) });

interface MemberRow {
  projectId: bigint;
  userId: bigint;
  projectRole: string;
  invitedAt: Date | null;
  acceptedAt: Date | null;
}
const toMember = (m: MemberRow): MemberRecord => ({
  projectId: num(m.projectId),
  userId: num(m.userId),
  role: m.projectRole as ProjectRole,
  invitedAt: m.invitedAt,
  acceptedAt: m.acceptedAt,
});

export class PrismaProjectRepository implements ProjectRepository {
  constructor(private readonly db: PrismaClient) {}

  async createWithOwner(name: string, ownerUserId: number): Promise<ProjectRecord> {
    const now = new Date();
    const project = await this.db.project.create({
      data: {
        name,
        isPublic: false,
        members: {
          create: { userId: BigInt(ownerUserId), projectRole: 'OWNER', invitedAt: now, acceptedAt: now },
        },
      },
    });
    return toProject(project);
  }

  async findAllAccessibleByUser(userId: number): Promise<ProjectWithRole[]> {
    const rows = await this.db.projectMember.findMany({
      where: { userId: BigInt(userId), project: { deletedAt: null } },
      include: { project: true },
      orderBy: { project: { updatedAt: 'desc' } },
    });
    return rows.map((r) => ({ project: toProject(r.project), role: r.projectRole as ProjectRole }));
  }

  async findAccessibleByIdWithRole(projectId: number, userId: number): Promise<ProjectWithRole | null> {
    const row = await this.db.projectMember.findFirst({
      where: { projectId: BigInt(projectId), userId: BigInt(userId), project: { deletedAt: null } },
      include: { project: true },
    });
    return row ? { project: toProject(row.project), role: row.projectRole as ProjectRole } : null;
  }

  async findActiveById(projectId: number): Promise<ProjectRecord | null> {
    const p = await this.db.project.findFirst({ where: { id: BigInt(projectId), deletedAt: null } });
    return p ? toProject(p) : null;
  }

  async rename(projectId: number, name: string): Promise<ProjectRecord> {
    return toProject(await this.db.project.update({ where: { id: BigInt(projectId) }, data: { name } }));
  }

  async softDelete(projectId: number): Promise<void> {
    await this.db.project.update({ where: { id: BigInt(projectId) }, data: { deletedAt: new Date() } });
  }

  async purge(projectId: number): Promise<void> {
    const id = BigInt(projectId);
    await this.db.$transaction([
      this.db.projectFile.deleteMany({ where: { projectId: id } }),
      this.db.projectMember.deleteMany({ where: { projectId: id } }),
      this.db.project.deleteMany({ where: { id } }),
    ]);
  }

  countOwnedByUser(userId: number): Promise<number> {
    return this.db.projectMember.count({
      where: { userId: BigInt(userId), projectRole: 'OWNER', project: { deletedAt: null } },
    });
  }

  async findRole(projectId: number, userId: number): Promise<ProjectRole | null> {
    const m = await this.db.projectMember.findFirst({
      where: { projectId: BigInt(projectId), userId: BigInt(userId), project: { deletedAt: null } },
      select: { projectRole: true },
    });
    return (m?.projectRole as ProjectRole | undefined) ?? null;
  }
}

export class PrismaMemberRepository implements MemberRepository {
  constructor(private readonly db: PrismaClient) {}

  async list(projectId: number) {
    const rows = await this.db.projectMember.findMany({
      where: { projectId: BigInt(projectId) },
      orderBy: { invitedAt: 'asc' },
    });
    return rows.map(toMember);
  }
  async find(projectId: number, userId: number) {
    const m = await this.db.projectMember.findUnique({
      where: { projectId_userId: { projectId: BigInt(projectId), userId: BigInt(userId) } },
    });
    return m ? toMember(m) : null;
  }
  async add(member: { projectId: number; userId: number; role: ProjectRole }) {
    return toMember(
      await this.db.projectMember.create({
        data: {
          projectId: BigInt(member.projectId),
          userId: BigInt(member.userId),
          projectRole: member.role,
          invitedAt: new Date(),
        },
      }),
    );
  }
  async updateRole(projectId: number, userId: number, role: ProjectRole) {
    return toMember(
      await this.db.projectMember.update({
        where: { projectId_userId: { projectId: BigInt(projectId), userId: BigInt(userId) } },
        data: { projectRole: role },
      }),
    );
  }
  async remove(projectId: number, userId: number) {
    await this.db.projectMember.delete({
      where: { projectId_userId: { projectId: BigInt(projectId), userId: BigInt(userId) } },
    });
  }
  countOwners(projectId: number) {
    return this.db.projectMember.count({ where: { projectId: BigInt(projectId), projectRole: 'OWNER' } });
  }
}

export class PrismaFileRepository implements FileRepository {
  constructor(private readonly db: PrismaClient) {}

  async list(projectId: number) {
    const rows = await this.db.projectFile.findMany({
      where: { projectId: BigInt(projectId) },
      select: { path: true },
      orderBy: { path: 'asc' },
    });
    return rows;
  }

  async addMany(projectId: number, files: { path: string; objectKey: string }[]) {
    if (files.length === 0) return;
    await this.db.projectFile.createMany({
      data: files.map((f) => ({ projectId: BigInt(projectId), path: f.path, minioObjectKey: f.objectKey })),
      skipDuplicates: true,
    });
  }

  async isProcessed(sagaId: string) {
    return (await this.db.processedEvent.count({ where: { sagaId } })) > 0;
  }

  async recordSavedFile(input: { projectId: number; path: string; objectKey: string; sagaId: string }) {
    const projectId = BigInt(input.projectId);
    try {
      await this.db.$transaction([
        this.db.projectFile.upsert({
          where: { projectId_path: { projectId, path: input.path } },
          create: { projectId, path: input.path, minioObjectKey: input.objectKey },
          update: { minioObjectKey: input.objectKey, updatedAt: new Date() },
        }),
        this.db.processedEvent.create({ data: { sagaId: input.sagaId } }),
      ]);
      return 'recorded' as const;
    } catch (err) {
      // Unique violation on saga_id => a concurrent delivery of the same saga won the race.
      if ((err as { code?: string }).code === 'P2002' && (await this.isProcessed(input.sagaId))) {
        return 'duplicate' as const;
      }
      throw err;
    }
  }
}
