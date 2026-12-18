import type { FileRepository } from '../repositories/types.js';
import type { ObjectStorage } from '../storage/object-storage.js';

type Logger = { info(o: unknown, m?: string): void; warn(o: unknown, m?: string): void; error(o: unknown, m?: string): void };

export interface TemplateSettings {
  templateBucket: string;
  targetBucket: string;
  templateName: string;
}

/** Port of ProjectTemplateServiceImpl: copy `starter-projects/<template>/**` -> `projects/<id>/**`. */
export class TemplateService {
  constructor(
    private readonly storage: ObjectStorage,
    private readonly files: FileRepository,
    private readonly settings: TemplateSettings,
    private readonly log: Logger,
  ) {}

  async initializeProjectFromTemplate(projectId: number): Promise<void> {
    const { templateBucket, targetBucket, templateName } = this.settings;
    const prefix = `${templateName}/`;
    const sourceKeys = (await this.storage.listKeys(templateBucket, prefix)).filter((k) => !k.endsWith('/'));
    if (sourceKeys.length === 0) {
      this.log.warn({ templateBucket, prefix }, 'template is empty or missing; project starts with no files');
    }

    const copied: string[] = [];
    try {
      // modest parallelism: templates are a few dozen small files
      const queue = [...sourceKeys];
      const worker = async () => {
        for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
          const destKey = `${projectId}/${key.slice(prefix.length)}`;
          await this.storage.copy(templateBucket, key, targetBucket, destKey);
          copied.push(destKey);
        }
      };
      await Promise.all(Array.from({ length: Math.min(8, sourceKeys.length) }, worker));

      await this.files.addMany(
        projectId,
        sourceKeys.map((key) => ({ path: key.slice(prefix.length), objectKey: `${projectId}/${key.slice(prefix.length)}` })),
      );
    } catch (err) {
      // Object storage is not transactional: remove what we copied so a failed create leaves nothing behind.
      await this.storage.remove(targetBucket, copied).catch((e) => this.log.warn({ e }, 'template cleanup failed'));
      throw err;
    }
  }
}
