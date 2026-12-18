import { buildApp, signAccessToken, type EventPublisher, type PlanDto, type ProjectRole } from '@lovable/common';
import type { AccountApi } from '../src/clients/account-client.js';
import { FileStorageConsumer } from '../src/consumers/file-storage-consumer.js';
import type {
  FileRepository,
  MemberRecord,
  MemberRepository,
  ProjectRecord,
  ProjectRepository,
  ProjectWithRole,
} from '../src/repositories/types.js';
import { workspaceRoutes } from '../src/routes/index.js';
import { FileService } from '../src/services/file-service.js';
import { MemberService } from '../src/services/member-service.js';
import { ProjectService } from '../src/services/project-service.js';
import { TemplateService } from '../src/services/template-service.js';
import type { ObjectStorage } from '../src/storage/object-storage.js';

export const JWT_SECRET = 'w'.repeat(40);

/** Shared in-memory state behind the three repository fakes. */
export class FakeDb {
  projects: ProjectRecord[] = [];
  members: MemberRecord[] = [];
  files: { projectId: number; path: string; objectKey: string }[] = [];
  processed = new Set<string>();
  seq = 0;

  project = new (class implements ProjectRepository {
    constructor(readonly db: FakeDb) {}
    async createWithOwner(name: string, ownerUserId: number) {
      const now = new Date(Date.now() + this.db.seq);
      const p: ProjectRecord = { id: ++this.db.seq, name, isPublic: false, createdAt: now, updatedAt: now, deletedAt: null };
      this.db.projects.push(p);
      this.db.members.push({ projectId: p.id, userId: ownerUserId, role: 'OWNER', invitedAt: now, acceptedAt: now });
      return p;
    }
    active(id: number) {
      return this.db.projects.find((p) => p.id === id && !p.deletedAt) ?? null;
    }
    async findAllAccessibleByUser(userId: number): Promise<ProjectWithRole[]> {
      return this.db.members
        .filter((m) => m.userId === userId && this.active(m.projectId))
        .map((m) => ({ project: this.active(m.projectId)!, role: m.role }))
        .sort((a, b) => b.project.updatedAt.getTime() - a.project.updatedAt.getTime());
    }
    async findAccessibleByIdWithRole(projectId: number, userId: number) {
      const m = this.db.members.find((x) => x.projectId === projectId && x.userId === userId);
      const p = this.active(projectId);
      return m && p ? { project: p, role: m.role } : null;
    }
    async findActiveById(id: number) {
      return this.active(id);
    }
    async rename(id: number, name: string) {
      const p = this.active(id)!;
      p.name = name;
      p.updatedAt = new Date();
      return p;
    }
    async softDelete(id: number) {
      this.db.projects.find((p) => p.id === id)!.deletedAt = new Date();
    }
    async purge(id: number) {
      this.db.projects = this.db.projects.filter((p) => p.id !== id);
      this.db.members = this.db.members.filter((m) => m.projectId !== id);
      this.db.files = this.db.files.filter((f) => f.projectId !== id);
    }
    async countOwnedByUser(userId: number) {
      return this.db.members.filter((m) => m.userId === userId && m.role === 'OWNER' && this.active(m.projectId)).length;
    }
    async findRole(projectId: number, userId: number) {
      return this.active(projectId) ? (this.db.members.find((m) => m.projectId === projectId && m.userId === userId)?.role ?? null) : null;
    }
  })(this);

  member = new (class implements MemberRepository {
    constructor(readonly db: FakeDb) {}
    async list(projectId: number) {
      return this.db.members.filter((m) => m.projectId === projectId);
    }
    async find(projectId: number, userId: number) {
      return this.db.members.find((m) => m.projectId === projectId && m.userId === userId) ?? null;
    }
    async add(m: { projectId: number; userId: number; role: ProjectRole }) {
      const rec: MemberRecord = { ...m, invitedAt: new Date('2025-01-01T00:00:00Z'), acceptedAt: null };
      this.db.members.push(rec);
      return rec;
    }
    async updateRole(projectId: number, userId: number, role: ProjectRole) {
      const m = (await this.find(projectId, userId))!;
      m.role = role;
      return m;
    }
    async remove(projectId: number, userId: number) {
      this.db.members = this.db.members.filter((m) => !(m.projectId === projectId && m.userId === userId));
    }
    async countOwners(projectId: number) {
      return this.db.members.filter((m) => m.projectId === projectId && m.role === 'OWNER').length;
    }
  })(this);

  file = new (class implements FileRepository {
    constructor(readonly db: FakeDb) {}
    failNextRecord = false;
    async list(projectId: number) {
      return this.db.files.filter((f) => f.projectId === projectId).map((f) => ({ path: f.path }));
    }
    async addMany(projectId: number, files: { path: string; objectKey: string }[]) {
      this.db.files.push(...files.map((f) => ({ projectId, ...f })));
    }
    async isProcessed(sagaId: string) {
      return this.db.processed.has(sagaId);
    }
    async recordSavedFile(i: { projectId: number; path: string; objectKey: string; sagaId: string }) {
      if (this.failNextRecord) throw new Error('db down');
      if (this.db.processed.has(i.sagaId)) return 'duplicate' as const;
      const existing = this.db.files.find((f) => f.projectId === i.projectId && f.path === i.path);
      if (existing) existing.objectKey = i.objectKey;
      else this.db.files.push({ projectId: i.projectId, path: i.path, objectKey: i.objectKey });
      this.db.processed.add(i.sagaId);
      return 'recorded' as const;
    }
  })(this);
}

export class FakeStorage implements ObjectStorage {
  buckets = new Map<string, Map<string, string>>();
  puts = 0;
  failCopy = false;
  bucket(b: string) {
    if (!this.buckets.has(b)) this.buckets.set(b, new Map());
    return this.buckets.get(b)!;
  }
  async putText(b: string, key: string, content: string) {
    this.puts++;
    this.bucket(b).set(key, content);
  }
  async getText(b: string, key: string) {
    return this.bucket(b).get(key) ?? null;
  }
  async listKeys(b: string, prefix: string) {
    return [...this.bucket(b).keys()].filter((k) => k.startsWith(prefix));
  }
  async copy(sb: string, sk: string, db: string, dk: string) {
    if (this.failCopy && this.bucket(db).size >= 1) throw new Error('storage down');
    this.bucket(db).set(dk, this.bucket(sb).get(sk)!);
  }
  async remove(b: string, keys: string[]) {
    keys.forEach((k) => this.bucket(b).delete(k));
  }
  async ping() {}
}

export class FakePublisher implements EventPublisher {
  sent: { topic: string; key: string | null; value: Record<string, unknown> }[] = [];
  async publish(topic: string, key: string | null, value: unknown) {
    this.sent.push({ topic, key, value: value as Record<string, unknown> });
  }
}

export class FakeAccount implements AccountApi {
  users = [
    { id: 1, username: 'owner@x.io', name: 'Owner' },
    { id: 2, username: 'editor@x.io', name: 'Editor' },
    { id: 3, username: 'viewer@x.io', name: 'Viewer' },
    { id: 4, username: 'stranger@x.io', name: 'Stranger' },
  ];
  plan: PlanDto = { id: 1, name: 'PRO', maxProjects: 2, maxTokensPerDay: 1000, unlimitedAi: false, price: null };
  async getUserByEmail(email: string) {
    return this.users.find((u) => u.username.toLowerCase() === email.toLowerCase());
  }
  async getUserById(id: number) {
    return this.users.find((u) => u.id === id);
  }
  async getCurrentPlan() {
    return this.plan;
  }
}

export const TEMPLATE_PREFIX = 'react-vite-tailwind-daisyui-starter/';

export async function makeHarness() {
  const db = new FakeDb();
  const storage = new FakeStorage();
  const account = new FakeAccount();
  const publisher = new FakePublisher();
  const deployCalls: number[] = [];
  const log = { info() {}, warn() {}, error() {}, debug() {} };

  storage.bucket('starter-projects').set(`${TEMPLATE_PREFIX}package.json`, '{"name":"starter"}');
  storage.bucket('starter-projects').set(`${TEMPLATE_PREFIX}src/App.tsx`, 'export default function App(){}');

  const template = new TemplateService(
    storage,
    db.file,
    { templateBucket: 'starter-projects', targetBucket: 'projects', templateName: 'react-vite-tailwind-daisyui-starter' },
    log,
  );
  const files = new FileService(db.project, db.file, storage, 'projects');
  const projects = new ProjectService(db.project, template, account);
  const members = new MemberService(db.project, db.member, account);
  const consumer = new FileStorageConsumer(files, db.file, publisher, log);

  const app = await buildApp({
    serviceName: 'workspace-service',
    contextPath: '/workspace',
    jwtSecret: JWT_SECRET,
    logLevel: 'silent',
    routes: workspaceRoutes({
      projects,
      members,
      files,
      deployment: { deploy: async (id: number) => (deployCalls.push(id), { previewUrl: `http://project-${id}.localhost:8090` }) },
    }),
  });
  return { app, db, storage, account, publisher, consumer, deployCalls };
}

export const as = async (userId: number) => ({
  authorization: `Bearer ${await signAccessToken({ userId, username: `u${userId}@x.io`, name: `U${userId}` }, JWT_SECRET)}`,
});
