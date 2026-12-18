import { PrismaPg } from '@prisma/adapter-pg';
import { Redis } from 'ioredis';
import {
  FileStoreRequestEventSchema,
  KafkaGroups,
  KafkaPublisher,
  KafkaTopics,
  ServiceClient,
  buildApp,
  createKafka,
  ensureTopics,
  kafkaHealthy,
  startJsonConsumer,
} from '@lovable/common';
import { AccountClient } from './clients/account-client.js';
import { loadConfig } from './config.js';
import { FileStorageConsumer } from './consumers/file-storage-consumer.js';
import { PrismaClient } from './generated/prisma/client.js';
import { KubernetesPodRuntime } from './k8s/pod-runtime.js';
import { PrismaFileRepository, PrismaMemberRepository, PrismaProjectRepository } from './repositories/prisma.js';
import { workspaceRoutes } from './routes/index.js';
import { DeploymentService } from './services/deployment-service.js';
import { FileService } from './services/file-service.js';
import { MemberService } from './services/member-service.js';
import { ProjectService } from './services/project-service.js';
import { TemplateService } from './services/template-service.js';
import { S3ObjectStorage } from './storage/object-storage.js';

const config = loadConfig();

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });
const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 3 });
const kafka = createKafka('workspace-service', config.KAFKA_BROKERS);
const publisher = new KafkaPublisher(kafka);
const storage = new S3ObjectStorage({
  endpoint: config.S3_ENDPOINT,
  accessKey: config.S3_ACCESS_KEY,
  secretKey: config.S3_SECRET_KEY,
  region: config.S3_REGION,
  forcePathStyle: config.S3_FORCE_PATH_STYLE,
});

const projectRepo = new PrismaProjectRepository(prisma);
const memberRepo = new PrismaMemberRepository(prisma);
const fileRepo = new PrismaFileRepository(prisma);

const account = new AccountClient(
  new ServiceClient({
    baseUrl: config.ACCOUNT_SERVICE_URL,
    contextPath: config.ACCOUNT_CONTEXT_PATH,
    internalApiKey: config.INTERNAL_API_KEY,
  }),
);

let consumer: Awaited<ReturnType<typeof startJsonConsumer>> | undefined;

const app = await buildApp({
  serviceName: 'workspace-service',
  contextPath: config.CONTEXT_PATH,
  jwtSecret: config.JWT_SECRET,
  internalApiKey: config.INTERNAL_API_KEY,
  logLevel: config.LOG_LEVEL,
  readiness: {
    postgres: () => prisma.$queryRaw`SELECT 1`,
    redis: () => redis.ping(),
    kafka: () => kafkaHealthy(kafka),
    storage: () => storage.ping(),
  },
  routes: async (instance) => {
    const log = instance.log;
    const template = new TemplateService(
      storage,
      fileRepo,
      { templateBucket: config.S3_TEMPLATE_BUCKET, targetBucket: config.S3_PROJECT_BUCKET, templateName: config.TEMPLATE_NAME },
      log,
    );
    const files = new FileService(projectRepo, fileRepo, storage, config.S3_PROJECT_BUCKET);
    const deployment = new DeploymentService({
      runtime: new KubernetesPodRuntime(config.PREVIEW_NAMESPACE),
      store: {
        set: async (key, value, ttl) => void (await redis.set(key, value, 'EX', ttl)),
        setNx: async (key, value, ttl) => (await redis.set(key, value, 'EX', ttl, 'NX')) === 'OK',
        del: async (key) => void (await redis.del(key)),
      },
      settings: { baseDomain: config.PREVIEW_DOMAIN, proxyPort: config.PREVIEW_PROXY_PORT, projectBucket: config.S3_PROJECT_BUCKET },
      log,
    });
    await instance.register(
      workspaceRoutes({
        projects: new ProjectService(projectRepo, template, account),
        members: new MemberService(projectRepo, memberRepo, account),
        files,
        deployment,
      }),
    );

    await storage.ensureBuckets([config.S3_PROJECT_BUCKET, config.S3_TEMPLATE_BUCKET]);

    // Kafka saga participant
    await publisher.connect();
    await ensureTopics(kafka, [KafkaTopics.FILE_STORAGE_REQUEST, KafkaTopics.FILE_STORE_RESPONSES]);
    const handler = new FileStorageConsumer(files, fileRepo, publisher, log);
    consumer = await startJsonConsumer(kafka, {
      groupId: KafkaGroups.WORKSPACE,
      topic: KafkaTopics.FILE_STORAGE_REQUEST,
      schema: FileStoreRequestEventSchema,
      handler: (event) => handler.handle(event),
      log,
    });
  },
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, 'shutting down');
  await app.close();
  await consumer?.disconnect().catch(() => undefined);
  await publisher.disconnect().catch(() => undefined);
  await prisma.$disconnect();
  redis.disconnect();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ host: '0.0.0.0', port: config.PORT });
