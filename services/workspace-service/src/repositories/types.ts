import type { ProjectRole } from '@lovable/common';

export interface ProjectRecord {
  id: number;
  name: string;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface MemberRecord {
  projectId: number;
  userId: number;
  role: ProjectRole;
  invitedAt: Date | null;
  acceptedAt: Date | null;
}

export interface ProjectWithRole {
  project: ProjectRecord;
  role: ProjectRole;
}

export interface ProjectRepository {
  /** Project + OWNER membership in one transaction (Java: ProjectServiceImpl.createProject). */
  createWithOwner(name: string, ownerUserId: number): Promise<ProjectRecord>;
  /** Not soft-deleted, ordered by updatedAt DESC. */
  findAllAccessibleByUser(userId: number): Promise<ProjectWithRole[]>;
  findAccessibleByIdWithRole(projectId: number, userId: number): Promise<ProjectWithRole | null>;
  findActiveById(projectId: number): Promise<ProjectRecord | null>;
  rename(projectId: number, name: string): Promise<ProjectRecord>;
  softDelete(projectId: number): Promise<void>;
  /** Compensation when template initialisation fails after createWithOwner. */
  purge(projectId: number): Promise<void>;
  /** Projects the user OWNs that are not soft-deleted. */
  countOwnedByUser(userId: number): Promise<number>;
  /** Role of the user in a project that is not soft-deleted. */
  findRole(projectId: number, userId: number): Promise<ProjectRole | null>;
}

export interface MemberRepository {
  list(projectId: number): Promise<MemberRecord[]>;
  find(projectId: number, userId: number): Promise<MemberRecord | null>;
  add(member: { projectId: number; userId: number; role: ProjectRole }): Promise<MemberRecord>;
  updateRole(projectId: number, userId: number, role: ProjectRole): Promise<MemberRecord>;
  remove(projectId: number, userId: number): Promise<void>;
  countOwners(projectId: number): Promise<number>;
}

export interface FileRepository {
  list(projectId: number): Promise<{ path: string }[]>;
  addMany(projectId: number, files: { path: string; objectKey: string }[]): Promise<void>;
  isProcessed(sagaId: string): Promise<boolean>;
  /**
   * One DB transaction: upsert project_files row + insert processed_events(sagaId).
   * Returns 'duplicate' if the saga was already recorded (idempotency).
   */
  recordSavedFile(input: { projectId: number; path: string; objectKey: string; sagaId: string }): Promise<'recorded' | 'duplicate'>;
}
