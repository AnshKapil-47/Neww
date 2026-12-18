import {
  CopyObjectCommand,
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

/** Seam over S3-compatible storage (RustFS locally, any S3 endpoint elsewhere) so services are testable without a server. */
export interface ObjectStorage {
  putText(bucket: string, key: string, content: string, contentType: string): Promise<void>;
  /** Returns null when the object does not exist. */
  getText(bucket: string, key: string): Promise<string | null>;
  listKeys(bucket: string, prefix: string): Promise<string[]>;
  copy(srcBucket: string, srcKey: string, destBucket: string, destKey: string): Promise<void>;
  remove(bucket: string, keys: string[]): Promise<void>;
  ping(): Promise<void>;
}

export interface S3Settings {
  endpoint: string;
  accessKey: string;
  secretKey: string;
  region: string;
  forcePathStyle: boolean;
}

function errName(err: unknown): string {
  const e = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return e.name ?? e.Code ?? '';
}
function errStatus(err: unknown): number | undefined {
  return (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
}

export class S3ObjectStorage implements ObjectStorage {
  private readonly client: S3Client;

  constructor(settings: S3Settings) {
    this.client = new S3Client({
      endpoint: settings.endpoint,
      region: settings.region,
      forcePathStyle: settings.forcePathStyle,
      credentials: { accessKeyId: settings.accessKey, secretAccessKey: settings.secretKey },
    });
  }

  async putText(bucket: string, key: string, content: string, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: bucket, Key: key, Body: Buffer.from(content, 'utf8'), ContentType: contentType }),
    );
  }

  async getText(bucket: string, key: string): Promise<string | null> {
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      return (await res.Body?.transformToString('utf-8')) ?? '';
    } catch (err) {
      if (errName(err) === 'NoSuchKey' || errName(err) === 'NotFound' || errStatus(err) === 404) return null;
      throw err;
    }
  }

  async listKeys(bucket: string, prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let token: string | undefined;
    do {
      const res = await this.client.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
      );
      for (const o of res.Contents ?? []) if (o.Key) keys.push(o.Key);
      token = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (token);
    return keys;
  }

  async copy(srcBucket: string, srcKey: string, destBucket: string, destKey: string): Promise<void> {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: destBucket,
        Key: destKey,
        CopySource: encodeURIComponent(`${srcBucket}/${srcKey}`).replace(/%2F/g, '/'),
      }),
    );
  }

  async remove(bucket: string, keys: string[]): Promise<void> {
    for (let i = 0; i < keys.length; i += 1000) {
      const batch = keys.slice(i, i + 1000);
      await this.client.send(
        new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true } }),
      );
    }
  }

  async ping(): Promise<void> {
    await this.client.send(new ListBucketsCommand({}));
  }

  /** Idempotent; replaces the "create buckets" init job so the service works against any S3 endpoint. */
  async ensureBuckets(buckets: string[]): Promise<void> {
    for (const Bucket of buckets) {
      try {
        await this.client.send(new HeadBucketCommand({ Bucket }));
      } catch (err) {
        if (errStatus(err) !== 404 && errName(err) !== 'NotFound' && errName(err) !== 'NoSuchBucket') throw err;
        await this.client.send(new CreateBucketCommand({ Bucket }));
      }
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
