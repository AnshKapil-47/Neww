import { PrismaPg } from '@prisma/adapter-pg';
import { buildApp } from '@lovable/common';
import { loadConfig } from './config.js';
import { PrismaClient } from './generated/prisma/client.js';
import {
  PrismaPlanRepository,
  PrismaSubscriptionRepository,
  PrismaUserRepository,
} from './repositories/prisma.js';
import { accountRoutes } from './routes/index.js';
import { AuthService } from './services/auth-service.js';
import { PaymentService } from './services/payment-service.js';
import { createDisabledStripeGateway, createStripeGateway } from './services/stripe-gateway.js';
import { SubscriptionService } from './services/subscription-service.js';

const config = loadConfig();
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });

const users = new PrismaUserRepository(prisma);
const plans = new PrismaPlanRepository(prisma);
const subscriptionRepo = new PrismaSubscriptionRepository(prisma);

const subscriptions = new SubscriptionService(subscriptionRepo, users, plans, {
  name: config.FREE_TIER_NAME,
  maxProjects: config.FREE_TIER_MAX_PROJECTS,
  maxTokensPerDay: config.FREE_TIER_MAX_TOKENS_PER_DAY,
});

const app = await buildApp({
  serviceName: 'account-service',
  contextPath: config.CONTEXT_PATH,
  jwtSecret: config.JWT_SECRET,
  internalApiKey: config.INTERNAL_API_KEY,
  logLevel: config.LOG_LEVEL,
  readiness: { postgres: () => prisma.$queryRaw`SELECT 1` },
  // The payments service needs the app logger, which exists only after the app is built.
  routes: async (instance) => {
    const payments = new PaymentService(
      config.STRIPE_DISABLED ? createDisabledStripeGateway() : createStripeGateway(config.STRIPE_API_KEY!, config.STRIPE_WEBHOOK_SECRET!),
      users,
      plans,
      subscriptions,
      config.APP_FRONTEND_URL,
      instance.log,
    );
    await instance.register(accountRoutes({ auth: new AuthService(users, config.JWT_SECRET), subscriptions, payments, users }));
  },
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, 'shutting down');
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ host: '0.0.0.0', port: config.PORT });
