import { HttpError } from '@lovable/common';
import type { PodInfo, PodRuntime } from '../k8s/pod-runtime.js';

type Logger = { info(o: unknown, m?: string): void; warn(o: unknown, m?: string): void; error(o: unknown, m?: string): void; debug(o: unknown, m?: string): void };

export interface KeyValueStore {
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** SET key value NX EX ttl; true if the key was created. */
  setNx(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  del(key: string): Promise<void>;
}

export interface DeploymentSettings {
  baseDomain: string;
  proxyPort: string;
  /** bucket holding `<projectId>/<path>` objects (same as S3_PROJECT_BUCKET) */
  projectBucket: string;
}

export interface DeploymentDeps {
  runtime: PodRuntime;
  store: KeyValueStore;
  settings: DeploymentSettings;
  log: Logger;
  /** injectable for tests; production uses a timer-based sleep (never a blocking one) */
  sleep?: (ms: number) => Promise<void>;
}

const POOL_LABEL = 'status';
const PROJECT_LABEL = 'project-id';
const IDLE = 'idle';
const BUSY = 'busy';
const ROUTE_TTL_SECONDS = 6 * 60 * 60;
const VITE_POLL_INTERVAL_MS = 3_000;
const VITE_MAX_ATTEMPTS = 90; // 90 x 3s = 3 min
const LOCK_TTL_SECONDS = 600;

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Port of KubernetesDeploymentServiceImpl. `deploy` keeps the Java HTTP semantics (the request waits
 * until Vite is up) but all work happens in `deployProject`, which has no HTTP dependencies and can be
 * moved to a background job later.
 */
export class DeploymentService {
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly deps: DeploymentDeps) {
    this.sleep = deps.sleep ?? realSleep;
  }

  async deploy(projectId: number): Promise<{ previewUrl: string }> {
    return { previewUrl: await this.deployProject(projectId) };
  }

  async deployProject(projectId: number): Promise<string> {
    const { baseDomain, proxyPort } = this.deps.settings;
    const domain = `project-${projectId}.${baseDomain}`;
    const url = proxyPort === '80' ? `http://${domain}` : `http://${domain}:${proxyPort}`;

    // Fix: two concurrent deploys of one project used to claim two pods. Serialise per project.
    await this.withProjectLock(projectId, async () => {
      const existing = await this.findActivePod(projectId);
      if (existing) {
        this.deps.log.info({ pod: existing.name, projectId }, 'found existing pod, resuming');
        await this.registerRoute(domain, existing);
        return;
      }
      await this.claimAndStartNewPod(projectId, domain);
    });
    return url;
  }

  private async findActivePod(projectId: number): Promise<PodInfo | undefined> {
    const pods = await this.deps.runtime.listPods(`${PROJECT_LABEL}=${projectId},${POOL_LABEL}=${BUSY}`);
    return pods.find((p) => p.phase === 'Running');
  }

  /** Fix: claim is an optimistic-locked patch; losers move on to the next idle pod. */
  private async claimIdlePod(projectId: number): Promise<PodInfo> {
    const idle = await this.deps.runtime.listPods(`${POOL_LABEL}=${IDLE}`);
    for (const pod of idle) {
      if (await this.deps.runtime.claimPod(pod, projectId)) return pod;
      this.deps.log.info({ pod: pod.name }, 'pod was claimed by someone else, trying next');
    }
    throw new HttpError('SERVICE_UNAVAILABLE', 'No idle runners available. Please scale up the runner-pool.');
  }

  private async claimAndStartNewPod(projectId: number, domain: string): Promise<void> {
    const deps = this.deps;
    const { runtime, log } = deps;
    const pod = await this.claimIdlePod(projectId);
    const podName = pod.name;
    log.info({ podName, projectId }, 'claimed pod');

    try {
      // Step 1: initial sync from object storage (blocking). `rclone copy` never deletes anything in /app;
      // the rm only clears leftovers of a previous tenant BEFORE node_modules/logs exist.
      const src = `s3:${deps.settings.projectBucket}/${projectId}/`;
      await runtime.exec(podName, 'syncer', ['sh', '-c', `rm -rf /app/* && rclone copy ${src} /app/`]);
      // Step 2: background poll loop replacing `mc mirror --watch` (copy --update: never deletes node_modules/logs)
      await runtime.exec(
        podName,
        'syncer',
        ['sh', '-c', `sh -c 'while true; do rclone copy --update ${src} /app/ >> /app/sync.log 2>&1; sleep 2; done &'`],
        { background: true },
      );
      // Step 3: pre-cached node_modules, npm install (delta only), then Vite in the background
      const startCmd =
        "sh -c '" +
        'cp -rn /node-cache/node_modules /app/node_modules 2>/dev/null || true && ' +
        'cd /app && ' +
        'npm install --legacy-peer-deps >> /app/dev.log 2>&1 && ' +
        'npm run dev -- --host 0.0.0.0 --port 5173 >> /app/dev.log 2>&1 &' +
        "'";
      await runtime.exec(podName, 'runner', ['sh', '-c', startCmd], { background: true });

      // Step 4: don't register the route before Vite listens
      await this.waitForVite(podName);

      // Step 5: register route so the preview proxy can forward traffic
      await this.registerRoute(domain, await runtime.getPod(podName));
      log.info({ domain }, 'deployment successful');
    } catch (err) {
      log.error({ err, projectId, podName }, 'deployment failed, releasing pod');
      await runtime.deletePod(podName).catch((e) => log.warn({ e, podName }, 'could not delete pod'));
      const reason = err instanceof Error ? err.message : String(err);
      throw new HttpError('INTERNAL_SERVER_ERROR', `Failed to deploy project ${projectId}: ${reason}`);
    }
  }

  /** Polls /app/dev.log every 3 s (max 3 min) for Vite's "Local:" banner. Registers anyway on timeout, like Java. */
  private async waitForVite(podName: string): Promise<void> {
    const { runtime, log } = this.deps;
    log.info({ podName }, 'waiting for Vite');
    for (let attempt = 1; attempt <= VITE_MAX_ATTEMPTS; attempt++) {
      await this.sleep(VITE_POLL_INTERVAL_MS);
      try {
        const { stdout } = await runtime.exec(podName, 'runner', ['sh', '-c', "cat /app/dev.log 2>/dev/null || echo ''"], {
          timeoutMs: 5_000,
        });
        if (stdout.includes('Local:') || stdout.includes('localhost:5173')) {
          log.info({ podName, seconds: attempt * 3 }, 'Vite is ready');
          return;
        }
      } catch (e) {
        log.warn({ e }, 'error checking Vite status');
      }
    }
    log.warn({ podName }, 'Vite did not confirm ready in 3 minutes; registering route anyway (proxy retries)');
  }

  private async registerRoute(domain: string, pod: PodInfo): Promise<void> {
    if (!pod.ip) throw new Error('Pod is running but has no IP!');
    await this.deps.store.set(`route:${domain}`, `${pod.ip}:5173`, ROUTE_TTL_SECONDS);
    this.deps.log.info({ domain, ip: pod.ip }, 'route registered');
  }

  private async withProjectLock<T>(projectId: number, fn: () => Promise<T>): Promise<T> {
    const key = `lock:deploy:project-${projectId}`;
    const deadline = Date.now() + (VITE_MAX_ATTEMPTS * VITE_POLL_INTERVAL_MS + 60_000);
    while (!(await this.deps.store.setNx(key, '1', LOCK_TTL_SECONDS))) {
      if (Date.now() > deadline) throw new HttpError('SERVICE_UNAVAILABLE', `Deployment of project ${projectId} is already in progress`);
      await this.sleep(1_000);
    }
    try {
      return await fn();
    } finally {
      await this.deps.store.del(key).catch(() => undefined);
    }
  }
}
