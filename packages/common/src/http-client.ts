import type { z } from 'zod';
import { HttpError, type HttpStatusName } from './errors.js';

/** What a Feign interceptor used to pull from the SecurityContext: the caller's token + request id. */
export interface CallContext {
  authorization?: string | undefined;
  requestId?: string | undefined;
}

export class UpstreamError extends HttpError {
  constructor(
    readonly upstreamStatus: number,
    readonly url: string,
    readonly body: string,
  ) {
    super('BAD_GATEWAY' satisfies HttpStatusName, `Upstream ${url} responded ${upstreamStatus}`);
  }
}

export interface ServiceClientOptions {
  /** e.g. http://workspace-service.lovable-core.svc.cluster.local */
  baseUrl: string;
  /** Spring context path of the target service, e.g. "/workspace". */
  contextPath?: string;
  internalApiKey?: string | undefined;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/** Small typed JSON-over-HTTP client; the base for the per-service clients (replaces Feign). */
export class ServiceClient {
  private readonly base: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: ServiceClientOptions) {
    this.base = opts.baseUrl.replace(/\/+$/, '') + (opts.contextPath ?? '');
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  private async request(path: string, ctx: CallContext, query?: Record<string, string>): Promise<Response> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
    const headers: Record<string, string> = { accept: '*/*' };
    if (ctx.authorization) headers['authorization'] = ctx.authorization;
    if (ctx.requestId) headers['x-request-id'] = ctx.requestId;
    if (this.opts.internalApiKey) headers['x-internal-api-key'] = this.opts.internalApiKey;
    const res = await this.fetchImpl(url, { headers, signal: AbortSignal.timeout(this.timeoutMs) });
    if (!res.ok) throw new UpstreamError(res.status, url.pathname, await res.text().catch(() => ''));
    return res;
  }

  async getText(path: string, ctx: CallContext, query?: Record<string, string>): Promise<string> {
    return (await this.request(path, ctx, query)).text();
  }

  /** Returns `undefined` for an empty body (Spring serialises `Optional.empty()` as 200 + empty body). */
  async getJson<S extends z.ZodType>(
    path: string,
    schema: S,
    ctx: CallContext,
    query?: Record<string, string>,
  ): Promise<z.output<S> | undefined> {
    const text = await (await this.request(path, ctx, query)).text();
    if (text.trim() === '' || text.trim() === 'null') return undefined;
    return schema.parse(JSON.parse(text));
  }
}
