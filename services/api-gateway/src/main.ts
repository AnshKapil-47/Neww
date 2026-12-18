import { loadConfig } from './config.js';
import { buildGateway } from './app.js';

const config = loadConfig();
const app = await buildGateway({
  jwtSecret: config.JWT_SECRET,
  upstreams: { account: config.ACCOUNT_SERVICE_URL, workspace: config.WORKSPACE_SERVICE_URL, intelligence: config.INTELLIGENCE_SERVICE_URL },
  apiPrefix: config.API_PREFIX,
  publicRoutes: config.PUBLIC_ROUTES,
  corsOrigins: config.CORS_ORIGINS,
  logLevel: config.LOG_LEVEL,
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => void app.close().then(() => process.exit(0)));
}
await app.listen({ host: '0.0.0.0', port: config.PORT });
