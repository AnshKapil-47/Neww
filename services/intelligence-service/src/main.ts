import { PrismaPg } from '@prisma/adapter-pg';
import {
  FileStoreResponseEventSchema,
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
import { AccountPlanClient, WorkspaceClient } from './clients/workspace-client.js';
import { loadConfig } from './config.js';
import { SagaResponseHandler } from './consumers/saga-response-handler.js';
import { PrismaClient } from './generated/prisma/client.js';
import { GeminiStreamer } from './llm/model.js';
import { PrismaChatRepository, PrismaUsageRepository } from './repositories/prisma.js';
import { intelligenceRoutes } from './routes/index.js';
import { ChatService } from './services/chat-service.js';
import { AiGenerationService } from './services/generation-service.js';
import { UsageService } from './services/usage-service.js';

const config = loadConfig();

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });
const kafka = createKafka('intelligence-service', config.KAFKA_BROKERS);
const publisher = new KafkaPublisher(kafka);

const chatRepo = new PrismaChatRepository(prisma);
const workspace = new WorkspaceClient(
  new ServiceClient({
    baseUrl: config.WORKSPACE_SERVICE_URL,
    contextPath: config.WORKSPACE_CONTEXT_PATH,
    internalApiKey: config.INTERNAL_API_KEY,
  }),
);
const account = new AccountPlanClient(
  new ServiceClient({
    baseUrl: config.ACCOUNT_SERVICE_URL,
    contextPath: config.ACCOUNT_CONTEXT_PATH,
    internalApiKey: config.INTERNAL_API_KEY,
  }),
);

let consumer: Awaited<ReturnType<typeof startJsonConsumer>> | undefined;

const app = await buildApp({
  serviceName: 'intelligence-service',
  contextPath: config.CONTEXT_PATH,
  jwtSecret: config.JWT_SECRET,
  internalApiKey: config.INTERNAL_API_KEY,
  logLevel: config.LOG_LEVEL,
  readiness: {
    postgres: () => prisma.$queryRaw`SELECT 1`,
    kafka: () => kafkaHealthy(kafka),
  },
  routes: async (instance) => {
    const log = instance.log;
    const usage = new UsageService(new PrismaUsageRepository(prisma), account, {
      enforce: config.ENFORCE_TOKEN_LIMITS,
      timeZone: config.USAGE_TIMEZONE,
    });
    const generation = new AiGenerationService({
      model: new GeminiStreamer(config.GEMINI_API_KEY, config.GEMINI_MODEL, config.GEMINI_TEMPERATURE, config.GEMINI_BASE_URL || undefined),
      workspace,
      chats: chatRepo,
      usage,
      publisher,
      settings: { maxToolTurns: config.MAX_TOOL_TURNS },
      log,
    });
    await instance.register(intelligenceRoutes({ generation, chats: new ChatService(chatRepo), workspace }));

    await publisher.connect();
    await ensureTopics(kafka, [KafkaTopics.FILE_STORAGE_REQUEST, KafkaTopics.FILE_STORE_RESPONSES]);
    const handler = new SagaResponseHandler(chatRepo, log);
    consumer = await startJsonConsumer(kafka, {
      groupId: KafkaGroups.INTELLIGENCE,
      topic: KafkaTopics.FILE_STORE_RESPONSES,
      schema: FileStoreResponseEventSchema,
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
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ host: '0.0.0.0', port: config.PORT });
