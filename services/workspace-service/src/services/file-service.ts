import { BadRequestError, ResourceNotFoundError, type FileTreeDto } from '@lovable/common';
import type { FileRepository, ProjectRepository } from '../repositories/types.js';
import { determineContentType, type ObjectStorage } from '../storage/object-storage.js';

/** Normalises a user/LLM supplied path: strips a leading "/" and rejects traversal. */
export function cleanPath(path: string): string {
  const clean = path.startsWith('/') ? path.slice(1) : path;
  if (clean === '' || clean.split('/').some((seg) => seg === '..' || seg === '') || clean.includes('\0')) {
    throw new BadRequestError(`Invalid file path: ${path}`);
  }
  return clean;
}

export class FileService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly files: FileRepository,
    private readonly storage: ObjectStorage,
    private readonly bucket: string,
  ) {}

  /** Java did not filter soft-deleted projects here. */
  async getFileTree(projectId: number): Promise<FileTreeDto> {
    await this.requireProject(projectId);
    return { files: await this.files.list(projectId) };
  }

  async getFileContent(projectId: number, path: string): Promise<string> {
    await this.requireProject(projectId);
    const clean = cleanPath(path);
    const content = await this.storage.getText(this.bucket, `${projectId}/${clean}`);
    if (content === null) throw new ResourceNotFoundError('File', clean); // Java: 500 "Failed to read file content"
    return content;
  }

  /**
   * Saga step (FileStorageConsumer): write to object storage, then upsert project_files + processed_events in a
   * single DB transaction. Object key format `<projectId>/<cleanPath>` as in Java.
   */
  async storeFile(projectId: number, path: string, content: string, sagaId: string): Promise<'recorded' | 'duplicate'> {
    await this.requireProject(projectId);
    const clean = cleanPath(path);
    const objectKey = `${projectId}/${clean}`;
    await this.storage.putText(this.bucket, objectKey, content, determineContentType(clean));
    return this.files.recordSavedFile({ projectId, path: clean, objectKey, sagaId });
  }

  private async requireProject(projectId: number): Promise<void> {
    if (!(await this.projects.findActiveById(projectId))) throw new ResourceNotFoundError('Project', projectId);
  }
}
