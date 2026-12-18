import http from 'node:http';
import type { Duplex } from 'node:stream';
import httpProxy from 'http-proxy';

export interface PreviewLogger {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

/** Looks up `route:<hostname>` (value `ip:port`, `host:port` or a bare host). null = unknown preview. */
export type RouteLookup = (hostname: string) => Promise<string | null>;

export interface PreviewServerOptions {
  lookup: RouteLookup;
  log: PreviewLogger;
  /** Vite needs 15-60s after npm install: 10 x 4s like the original. */
  maxRetries?: number;
  retryDelayMs?: number;
  /** port used when the stored target has none (original: 5173) */
  defaultPort?: number;
}

export const STARTING_UP_PAGE = `
                    <html>
                        <body style="font-family:sans-serif;text-align:center;padding:60px">
                            <h2>Preview Starting Up...</h2>
                            <p>Your project is still booting. Please refresh in a few seconds.</p>
                            <script>setTimeout(() => location.reload(), 5000);</script>
                        </body>
                    </html>
                `;

/** `Host: project-1.localhost:8090` -> `project-1.localhost` */
export const hostnameOf = (hostHeader: string | undefined): string => (hostHeader ?? '').split(':')[0] ?? '';

/** "localhost:5173" (local) or "10.0.0.5:5173" (k8s pod ip) keep their port, bare hosts get :5173. */
export const targetUrl = (target: string, defaultPort = 5173): string =>
  target.includes(':') ? `http://${target}` : `http://${target}:${defaultPort}`;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Port of k8s/proxy/index.js (wildcard preview proxy). */
export function createPreviewServer(opts: PreviewServerOptions): http.Server {
  const { lookup, log } = opts;
  const maxRetries = opts.maxRetries ?? 10;
  const retryDelay = opts.retryDelayMs ?? 4000;
  const proxy = httpProxy.createProxyServer({ ws: true, xfwd: true, changeOrigin: true });
  // http-proxy emits 'error' for every failure when no callback is given; always handled per call below,
  // this guards the ones that slip through so they can never crash the process.
  proxy.on('error', (err) => log.warn(`proxy error: ${err.message}`));

  const safeLookup = async (hostname: string): Promise<string | null> => {
    try {
      return (await lookup(hostname)) || null;
    } catch (err) {
      log.error(`Redis Error: ${(err as Error).message}`);
      return null;
    }
  };

  function attempt(req: http.IncomingMessage, res: http.ServerResponse, target: string, attempts: number): void {
    proxy.web(req, res, { target }, (err) => {
      const n = attempts + 1;
      log.warn(`Proxy attempt ${n}/${maxRetries} failed for ${target}: ${err.message}`);
      if (res.headersSent || res.destroyed) return; // response already started: nothing we can do
      if (n < maxRetries) {
        void sleep(retryDelay).then(() => attempt(req, res, target, n));
        return;
      }
      log.error(`All ${maxRetries} proxy attempts failed for ${target}`);
      res.writeHead(502, { 'Content-Type': 'text/html' });
      res.end(STARTING_UP_PAGE);
    });
  }

  const server = http.createServer((req, res) => {
    void (async () => {
      if (req.url === '/__health') {
        res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"UP"}');
        return;
      }
      const hostname = hostnameOf(req.headers.host);
      const found = await safeLookup(hostname);
      if (!found) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end(`Preview not found or spinning up for ${hostname}.`);
        return;
      }
      const target = targetUrl(found, opts.defaultPort);
      log.info(`HTTP: ${hostname} -> ${target}${req.url ?? ''}`);
      attempt(req, res, target, 0);
    })();
  });

  server.on('upgrade', (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    void (async () => {
      const hostname = hostnameOf(req.headers.host);
      const found = await safeLookup(hostname);
      if (!found) {
        socket.destroy();
        return;
      }
      const target = targetUrl(found, opts.defaultPort);
      log.info(`WS: ${hostname} -> ${target}`);
      proxy.ws(req, socket, head, { target }, (e) => {
        log.error(`Proxy Error (WS): ${hostname} -> ${e.message}`);
        socket.destroy();
      });
    })();
  });

  server.on('close', () => proxy.close());
  return server;
}
