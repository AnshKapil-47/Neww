import { Client } from 'minio';

/** Seam over MinIO so services are testable without a server. */
export interface ObjectStorage {
  putText(bucket: string, key: string, content: string, contentType: string): Promise<void>;
  /** Returns null when the object does not exist. */
  getText(bucket: string, key: string): Promise<string | null>;
  listKeys(bucket: string, prefix: string): Promise<string[]>;
  copy(srcBucket: string, srcKey: string, destBucket: string, destKey: string): Promise<void>;
  remove(bucket: string, keys: string[]): Promise<void>;
  ping(): Promise<void>;
}

export interface MinioSettings {
  url: string;
  accessKey: string;
  secretKey: string;
}

export class MinioObjectStorage implements ObjectStorage {
  private readonly client: Client;

  constructor(settings: MinioSettings) {
    const u = new URL(settings.url);
    const useSSL = u.protocol === 'https:';
    this.client = new Client({
      endPoint: u.hostname,
      port: u.port ? Number(u.port) : useSSL ? 443 : 80,
      useSSL,
      accessKey: settings.accessKey,
      secretKey: settings.secretKey,
    });
  }

  async putText(bucket: string, key: string, content: string, contentType: string): Promise<void> {
    const body = Buffer.from(content, 'utf8');
    await this.client.putObject(bucket, key, body, body.length, { 'Content-Type': contentType });
  }

  async getText(bucket: string, key: string): Promise<string | null> {
    try {
      const stream = await this.client.getObject(bucket, key);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer));
      return Buffer.concat(chunks).toString('utf8');
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'NoSuchKey' || code === 'NotFound') return null;
      throw err;
    }
  }

  async listKeys(bucket: string, prefix: string): Promise<string[]> {
    const keys: string[] = [];
    for await (const item of this.client.listObjectsV2(bucket, prefix, true)) {
      if (item.name) keys.push(item.name);
    }
    return keys;
  }

  async copy(srcBucket: string, srcKey: string, destBucket: string, destKey: string): Promise<void> {
    await this.client.copyObject(destBucket, destKey, `/${srcBucket}/${srcKey}`);
  }

  async remove(bucket: string, keys: string[]): Promise<void> {
    if (keys.length > 0) await this.client.removeObjects(bucket, keys);
  }

  async ping(): Promise<void> {
    await this.client.listBuckets();
  }

  /** Idempotent; replaces the "create buckets" init job so the service works against any S3 endpoint. */
  async ensureBuckets(buckets: string[]): Promise<void> {
    for (const bucket of buckets) {
      if (!(await this.client.bucketExists(bucket))) await this.client.makeBucket(bucket);
    }
  }
}

/** Port of ProjectFileServiceImpl.determineContentType (URLConnection guess + fallbacks). */
export function determineContentType(path: string): string {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  switch (ext) {
    case 'html':
    case 'htm':
      return 'text/html';
    case 'css':
      return 'text/css';
    case 'json':
      return 'application/json';
    case 'js':
    case 'jsx':
    case 'ts':
    case 'tsx':
      return 'text/javascript';
    case 'svg':
      return 'image/svg+xml';
    case 'md':
      return 'text/markdown';
    default:
      return 'text/plain';
  }
}
