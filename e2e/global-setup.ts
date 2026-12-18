// Brings up the whole stack for the e2e test:
//   docker compose (postgres, redis, kafka, object storage)  -> prisma migrate deploy (3 DBs, fresh schema)
//   -> pnpm build -> template seed -> fake Gemini (or real, see below) -> 3 services + gateway + preview-proxy
// Everything except the infra containers runs as local node processes (Dockerfiles come with phase 7).
//
// Env knobs:
//   E2E_REAL_GEMINI=1   use the real Gemini API (needs GEMINI_API_KEY; GEMINI_MODEL optional). Default: fake.
//   E2E_SKIP_BUILD=1    reuse existing dist/ folders
//   E2E_KEEP_INFRA=1    leave the docker containers running afterwards (default for dev: they are left running
//                       unless E2E_DOWN=1, which also removes volumes)
import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const logDir = join(import.meta.dirname, '.logs');
const DB = (name: string) => `postgresql://postgres:postgres@localhost:5432/${name}`;
const procs: { name: string; child: ChildProcess }[] = [];

const sh = (cmd: string, env: NodeJS.ProcessEnv = {}) =>
  execSync(cmd, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });

async function waitFor(url: string, name: string, timeoutMs = 120_000) {
  const end = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < end) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) return;
      last = `HTTP ${res.status}`;
    } catch (e) {
      last = (e as Error).message;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${name} did not become ready (${url}): ${last}. See ${join(logDir, name + '.log')}`);
}

function start(name: string, cwd: string, args: string[], env: NodeJS.ProcessEnv) {
  const log = createWriteStream(join(logDir, `${name}.log`));
  const child = spawn(process.execPath, args, { cwd: join(root, cwd), env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout?.pipe(log);
  child.stderr?.pipe(log);
  child.on('exit', (code) => log.write(`\n[exit ${code}]\n`));
  procs.push({ name, child });
}

export default async function setup() {
  mkdirSync(logDir, { recursive: true });
  const real = process.env['E2E_REAL_GEMINI'] === '1';
  if (real && !process.env['GEMINI_API_KEY']) throw new Error('E2E_REAL_GEMINI=1 needs GEMINI_API_KEY in the environment');

  // Random per run: nothing secret is stored, nothing is reused.
  const common = {
    JWT_SECRET: randomBytes(32).toString('hex'),
    LOG_LEVEL: 'info',
    KAFKA_BROKERS: 'localhost:29092',
    REDIS_URL: 'redis://localhost:6379',
  };

  sh('docker compose up -d --wait postgres redis kafka object-storage');
  for (const [svc, db] of [['account-service', 'account_db'], ['workspace-service', 'workspace_db'], ['intelligence-service', 'intelligence_db']] as const) {
    sh(`pnpm --filter @lovable/${svc} migrate:deploy`, { DATABASE_URL: DB(db) });
  }
  if (process.env['E2E_SKIP_BUILD'] !== '1') sh('pnpm build');

  const dist = ['dist/main.js'];
  const geminiEnv: NodeJS.ProcessEnv = real
    ? { GEMINI_API_KEY: process.env['GEMINI_API_KEY']!, ...(process.env['GEMINI_MODEL'] ? { GEMINI_MODEL: process.env['GEMINI_MODEL'] } : {}) }
    : { GEMINI_API_KEY: 'fake-key', GEMINI_BASE_URL: 'http://localhost:8099', GEMINI_MODEL: 'fake-model' };
  if (!real) start('fake-gemini', 'services/intelligence-service', ['scripts/fake-gemini.mjs', '8099'], {});

  // The seed uploads the starter template into the starter-projects bucket (buckets are created on demand).
  sh('pnpm --filter @lovable/workspace-service seed:template');

  start('account', 'services/account-service', dist, { ...common, DATABASE_URL: DB('account_db'), STRIPE_DISABLED: 'true' });
  start('workspace', 'services/workspace-service', dist, { ...common, DATABASE_URL: DB('workspace_db') });
  start('intelligence', 'services/intelligence-service', dist, { ...common, ...geminiEnv, DATABASE_URL: DB('intelligence_db'), MAX_TOOL_TURNS: '5' });
  start('gateway', 'services/api-gateway', dist, { ...common });
  start('preview-proxy', 'services/preview-proxy', dist, { ...common });

  try {
    await Promise.all([
      waitFor('http://localhost:9050/ready', 'account'),
      waitFor('http://localhost:9020/ready', 'workspace'),
      waitFor('http://localhost:9030/ready', 'intelligence'),
      waitFor('http://localhost:8080/health', 'gateway'),
      waitFor('http://localhost:8090/__health', 'preview-proxy'),
    ]);
  } catch (err) {
    for (const { name } of procs) {
      try {
        const tail = readFileSync(join(logDir, `${name}.log`), 'utf8').split('\n').slice(-15).join('\n');
        console.error(`--- ${name} (last lines) ---\n${tail}`);
      } catch { /* no log yet */ }
    }
    await teardown();
    throw err;
  }
  process.env['E2E_GEMINI_MODE'] = real ? 'real' : 'fake';
  process.env['E2E_GATEWAY'] = 'http://localhost:8080';
  process.env['E2E_PREVIEW_PROXY_PORT'] = '8090';
  return teardown;
}

async function teardown() {
  for (const { child } of procs.splice(0)) child.kill(); // works on Windows too (TerminateProcess)
  if (process.env['E2E_DOWN'] === '1') sh('docker compose down -v');
}
