import { Writable } from 'node:stream';
import {
  CoreV1Api,
  Exec,
  KubeConfig,
  PatchStrategy,
  setHeaderOptions,
  type V1Pod,
  type V1Status,
} from '@kubernetes/client-node';

export interface PodInfo {
  name: string;
  ip: string | undefined;
  phase: string | undefined;
  resourceVersion: string | undefined;
  labels: Record<string, string>;
}

export interface ExecOptions {
  /** Fire-and-forget (command ends with `&`): return after a short grace period like the Java 1 s sleep. */
  background?: boolean;
  timeoutMs?: number;
}

/** Everything the deployment service needs from Kubernetes (fabric8 `KubernetesClient` in Java). */
export interface PodRuntime {
  listPods(labelSelector: string): Promise<PodInfo[]>;
  /**
   * Atomically flips an idle pod to busy for `projectId`. Uses the pod's resourceVersion as an
   * optimistic lock, so exactly one concurrent caller wins. Returns false if someone else got it.
   */
  claimPod(pod: PodInfo, projectId: number): Promise<boolean>;
  getPod(name: string): Promise<PodInfo>;
  deletePod(name: string): Promise<void>;
  exec(podName: string, container: string, command: string[], opts?: ExecOptions): Promise<{ stdout: string; stderr: string }>;
}

const toInfo = (p: V1Pod): PodInfo => ({
  name: p.metadata?.name ?? '',
  ip: p.status?.podIP,
  phase: p.status?.phase,
  resourceVersion: p.metadata?.resourceVersion,
  labels: p.metadata?.labels ?? {},
});

export class KubernetesPodRuntime implements PodRuntime {
  private readonly core: CoreV1Api;
  private readonly execApi: Exec;

  constructor(private readonly namespace: string, kc: KubeConfig = defaultKubeConfig()) {
    this.core = kc.makeApiClient(CoreV1Api);
    this.execApi = new Exec(kc);
  }

  async listPods(labelSelector: string): Promise<PodInfo[]> {
    const list = await this.core.listNamespacedPod({ namespace: this.namespace, labelSelector });
    return list.items.map(toInfo);
  }

  async claimPod(pod: PodInfo, projectId: number): Promise<boolean> {
    try {
      await this.core.patchNamespacedPod(
        {
          name: pod.name,
          namespace: this.namespace,
          // resourceVersion in a merge patch => the API server rejects with 409 if the pod changed since we listed it.
          body: {
            metadata: {
              ...(pod.resourceVersion ? { resourceVersion: pod.resourceVersion } : {}),
              labels: { status: 'busy', 'project-id': String(projectId) },
            },
          },
        },
        setHeaderOptions('Content-Type', PatchStrategy.MergePatch),
      );
      return true;
    } catch (err) {
      if ((err as { code?: number }).code === 409) return false;
      throw err;
    }
  }

  async getPod(name: string): Promise<PodInfo> {
    return toInfo(await this.core.readNamespacedPod({ name, namespace: this.namespace }));
  }

  async deletePod(name: string): Promise<void> {
    await this.core.deleteNamespacedPod({ name, namespace: this.namespace });
  }

  async exec(podName: string, container: string, command: string[], opts: ExecOptions = {}) {
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const sink = (into: Buffer[]) =>
      new Writable({
        write(chunk: Buffer, _enc, cb) {
          into.push(Buffer.from(chunk));
          cb();
        },
      });

    return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
      let settled = false;
      let socket: { close(): void } | undefined;
      const done = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          socket?.close();
        } catch {
          /* already closed */
        }
        if (error) reject(error);
        else resolve({ stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') });
      };
      const timer = setTimeout(
        () => (opts.background ? done() : done(new Error(`exec timed out after ${opts.timeoutMs ?? 60_000}ms`))),
        opts.background ? 1_000 : (opts.timeoutMs ?? 60_000),
      );

      const onStatus = (status: V1Status) => {
        if (opts.background) return; // finished by the grace timer
        if (status.status === 'Failure') {
          done(new Error(`exec failed: ${status.message ?? 'non-zero exit'} ${Buffer.concat(err).toString('utf8').slice(-300)}`));
        } else done();
      };

      this.execApi
        .exec(this.namespace, podName, container, command, sink(out), sink(err), null, false, onStatus)
        .then((ws) => {
          socket = ws;
          ws.on('close', () => done());
        })
        .catch((e: unknown) => done(e instanceof Error ? e : new Error(String(e))));
    });
  }
}

export function defaultKubeConfig(): KubeConfig {
  const kc = new KubeConfig();
  kc.loadFromDefault(); // in-cluster service account, else ~/.kube/config
  return kc;
}
