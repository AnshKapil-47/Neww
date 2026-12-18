import { beforeEach, describe, expect, it } from 'vitest';
import { DeploymentService, type KeyValueStore } from '../src/services/deployment-service.js';
import type { ExecOptions, PodInfo, PodRuntime } from '../src/k8s/pod-runtime.js';

const pod = (name: string, over: Partial<PodInfo> = {}): PodInfo => ({
  name, ip: `10.0.0.${name.length}`, phase: 'Running', resourceVersion: `rv-${name}`, labels: {}, ...over,
});

class FakeRuntime implements PodRuntime {
  idle: PodInfo[] = [];
  busy: PodInfo[] = [];
  /** pods that another request grabbed between our list and our patch */
  lostRace = new Set<string>();
  claims: string[] = [];
  deleted: string[] = [];
  execs: { pod: string; container: string; cmd: string; opts?: ExecOptions }[] = [];
  viteLogAfterPolls = 2;
  polls = 0;
  failExec?: (cmd: string) => boolean;

  async listPods(selector: string) {
    return selector.includes('status=idle') ? this.idle : this.busy;
  }
  async claimPod(p: PodInfo) {
    if (this.lostRace.has(p.name)) return false;
    this.claims.push(p.name);
    return true;
  }
  async getPod(name: string) {
    return this.idle.concat(this.busy).find((p) => p.name === name)!;
  }
  async deletePod(name: string) {
    this.deleted.push(name);
  }
  async exec(podName: string, container: string, command: string[], opts?: ExecOptions) {
    const cmd = command.join(' ');
    this.execs.push({ pod: podName, container, cmd, ...(opts ? { opts } : {}) });
    if (this.failExec?.(cmd)) throw new Error('exec failed: mc not found');
    if (cmd.includes('cat /app/dev.log')) {
      this.polls++;
      return { stdout: this.polls >= this.viteLogAfterPolls ? '  VITE v6  ready\n  ➜  Local:   http://localhost:5173/' : 'installing...', stderr: '' };
    }
    return { stdout: '', stderr: '' };
  }
}

class FakeStore implements KeyValueStore {
  data = new Map<string, { value: string; ttl: number }>();
  lockBusyFor = 0; // number of setNx attempts that fail before the lock is free
  async set(key: string, value: string, ttl: number) {
    this.data.set(key, { value, ttl });
  }
  async setNx(key: string, value: string, ttl: number) {
    if (this.lockBusyFor > 0) return (this.lockBusyFor--, false);
    if (this.data.has(key)) return false;
    this.data.set(key, { value, ttl });
    return true;
  }
  async del(key: string) {
    this.data.delete(key);
  }
}

const log = { info() {}, warn() {}, error() {}, debug() {} };
let runtime: FakeRuntime;
let store: FakeStore;
let sleeps: number[];
let svc: DeploymentService;

beforeEach(() => {
  runtime = new FakeRuntime();
  store = new FakeStore();
  sleeps = [];
  svc = new DeploymentService({
    runtime,
    store,
    settings: { baseDomain: 'localhost', proxyPort: '8090', projectBucket: 'projects' },
    log,
    sleep: async (ms) => void sleeps.push(ms),
  });
});

describe('DeploymentService', () => {
  it('reuses a Running busy pod for the project: no claim, route re-registered', async () => {
    runtime.busy = [pod('runner-a', { phase: 'Pending' }), pod('runner-b')];
    const res = await svc.deploy(7);
    expect(res).toEqual({ previewUrl: 'http://project-7.localhost:8090' });
    expect(runtime.claims).toEqual([]);
    expect(runtime.execs).toEqual([]);
    expect(store.data.get('route:project-7.localhost')).toEqual({ value: `${runtime.busy[1]!.ip}:5173`, ttl: 21600 });
  });

  it('port 80 gives a URL without the port', async () => {
    runtime.busy = [pod('r')];
    const s = new DeploymentService({ runtime, store, settings: { baseDomain: 'previews.example.com', proxyPort: '80', projectBucket: 'projects' }, log });
    expect((await s.deploy(1)).previewUrl).toBe('http://project-1.previews.example.com');
  });

  it('claims an idle pod, syncs from object storage, starts Vite, waits for "Local:", registers the route', async () => {
    runtime.idle = [pod('idle-1')];
    const res = await svc.deploy(42);
    expect(res.previewUrl).toBe('http://project-42.localhost:8090');
    expect(runtime.claims).toEqual(['idle-1']);

    const [sync, watch, start] = runtime.execs;
    expect(sync).toMatchObject({ container: 'syncer' });
    expect(sync!.cmd).toContain('rm -rf /app/* && rclone copy s3:projects/42/ /app/');
    expect(watch).toMatchObject({ container: 'syncer', opts: { background: true } });
    expect(watch!.cmd).toContain('while true; do rclone copy --update s3:projects/42/ /app/ >> /app/sync.log 2>&1; sleep 2; done');
    expect(start).toMatchObject({ container: 'runner', opts: { background: true } });
    expect(start!.cmd).toContain('npm install --legacy-peer-deps');
    expect(start!.cmd).toContain('npm run dev -- --host 0.0.0.0 --port 5173');

    expect(runtime.polls).toBe(2);
    expect(sleeps).toEqual([3000, 3000]); // polled every 3 s, via (injectable) async sleep
    expect(store.data.get('route:project-42.localhost')?.ttl).toBe(21600);
    expect(store.data.has('lock:deploy:project-42')).toBe(false); // lock released
  });

  it('race fix: a pod claimed by a concurrent request is skipped, the next idle pod is used', async () => {
    runtime.idle = [pod('idle-1'), pod('idle-2')];
    runtime.lostRace.add('idle-1');
    await svc.deploy(5);
    expect(runtime.claims).toEqual(['idle-2']);
    expect(runtime.execs.every((e) => e.pod === 'idle-2')).toBe(true);
  });

  it('no idle runners -> 503 with the Java message', async () => {
    await expect(svc.deploy(1)).rejects.toMatchObject({
      statusCode: 503,
      message: 'No idle runners available. Please scale up the runner-pool.',
    });
  });

  it('failure after claiming deletes the pod and reports the project id', async () => {
    runtime.idle = [pod('idle-1')];
    runtime.failExec = (cmd) => cmd.includes('rclone copy s3:projects/9/ /app/') && !cmd.includes('while');
    await expect(svc.deploy(9)).rejects.toMatchObject({
      statusCode: 500,
      message: expect.stringContaining('Failed to deploy project 9'),
    });
    expect(runtime.deleted).toEqual(['idle-1']);
    expect(store.data.has('route:project-9.localhost')).toBe(false);
    expect(store.data.has('lock:deploy:project-9')).toBe(false);
  });

  it('gives up waiting after 90 polls (3 min) but still registers the route, like Java', async () => {
    runtime.idle = [pod('idle-1')];
    runtime.viteLogAfterPolls = Infinity;
    await svc.deploy(3);
    expect(runtime.polls).toBe(90);
    expect(store.data.has('route:project-3.localhost')).toBe(true);
  });

  it('per-project lock: a concurrent deploy waits instead of claiming a second pod', async () => {
    runtime.busy = [pod('r')];
    store.lockBusyFor = 2;
    await svc.deploy(8);
    expect(sleeps).toEqual([1000, 1000]);
  });

  it('a pod without an IP cannot be registered', async () => {
    runtime.busy = [pod('r', { ip: undefined })];
    await expect(svc.deploy(2)).rejects.toThrow('Pod is running but has no IP!');
  });
});
