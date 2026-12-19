# Migration notes: Java/Spring → TypeScript/Fastify/Gemini

Status: **Phases 1 (scaffold + `common`) and 2 (account-service) done.** Phase 3 (workspace-service) next.

**Decided (owner, after phase 2):** context paths `/account`, `/workspace`, `/intelligence`; ports 9050/9020/9030/8080; DBs `account_db`, `workspace_db`, `intelligence_db`; public routes `/account/auth/**` and `/account/webhooks/**`; local Kafka `localhost:29092`, Redis `redis://localhost:6379`, object storage (S3 API, RustFS) `http://localhost:9000` (rustfsadmin/rustfsadmin). These are final defaults (env-overridable), not assumptions; where 1.2/1.6 below still say "assumption", read "decided".

## 0. Repo layout and safety

- Converted **in place**: the TS project lives at the repo root; the original Java modules were moved with `git mv`
  to `legacy-java/` (read-only reference, to be deleted only after the owner confirms the port is done).
- Git baseline: tag `java-baseline` = last commit before the conversion. Read old files with
  `git show java-baseline:<path>` (paths are the *original* ones, e.g. `account-service/pom.xml`).
- The `origin` remote (github.com/AnshKapil-47/distributed-lovable) was **removed**; nothing is ever pushed.
- `k8s/` and `.github/workflows/` stay in place and are rewritten in phase 7.
- (An earlier draft built under `ts/`; all references to `ts/` below mean the repo root.)

## 1. Inventory of the Java system

### 1.1 Endpoints (as read from the controllers)

| Service | Method + path (Java) | Auth in Java | Notes |
|---|---|---|---|
| account | `POST /auth/signup` | public | body `{username(@Email), name(1..30), password(4..50)}` → `AuthResponse{token,user{id,username,name}}`, 200. Duplicate → 400 `User already exists with username: X` |
| account | `POST /auth/login` | public | Spring `AuthenticationManager` + BCrypt; bad creds → 401 `Authentication failed: ...` |
| account | `GET /api/me/subscription` | JWT | → `SubscriptionResponse{plan,status,currentPeriodEnd,tokensUsedThisCycle}`; no active sub → empty `Subscription` mapped (all nulls) |
| account | `POST /api/payments/checkout` | JWT | `{planId}` → `{checkoutUrl}` |
| account | `POST /api/payments/portal` | JWT | → `{portalUrl}`; no Stripe customer → 400 |
| account | `POST /webhooks/payment` | public | raw body + `Stripe-Signature` |
| account | `GET /internal/v1/users/{id}` | open (`/internal/**` permitAll) | → `UserDto`; 404 `User with id N` |
| account | `GET /internal/v1/users/by-email?email=` | open | `Optional<UserDto>` → 200 + empty body when absent |
| account | `GET /internal/v1/billing/current-plan` | open, **but uses the forwarded JWT's user** | → `PlanDto` |
| workspace | `GET /projects`, `POST /projects` (201), `GET/PATCH/DELETE /projects/{id}` (DELETE 204), `POST /projects/{id}/deploy` → `{previewUrl}` | JWT | |
| workspace | `GET /projects/{projectId}/files` → `FileTreeDto`; `GET .../files/content?path=` → text | JWT | `path` is a **query param** |
| workspace | `GET/POST /projects/{projectId}/members`, `PATCH/DELETE .../members/{memberId}` | JWT | |
| workspace | `GET /internal/v1/projects/{id}/files/tree`, `.../files/content?path=`, `.../permissions/check?permission=EDIT` | JWT (only `/actuator/**` is public) | `permission` is the Java enum **name** |
| intelligence | `POST /chat/stream` `{message, projectId}` → SSE of `StreamResponse{text}` | JWT + `canEditProject` | |
| intelligence | `GET /chat/projects/{projectId}` → `ChatResponse[]` | JWT | |

### 1.2 Context paths (inferred, **important**)

The Feign clients use `path="/account"` / `"/workspace"`, the k8s probes hit `/account/actuator/health`,
`/workspace/actuator/health`, `/intelligence/actuator/health`. So each Spring service runs with
`server.servlet.context-path=/<name>` and the gateway forwards `/<name>/**` unchanged. **Every real URL the
frontend uses is therefore prefixed**, e.g. `POST /account/auth/login`, `GET /workspace/projects`,
`POST /intelligence/chat/stream`.

TS decision: each service mounts all routes under `CONTEXT_PATH` (defaults `/account`, `/workspace`,
`/intelligence`), gateway proxies by prefix with no rewrite. Assumption — verify against the config repo
(`spring.cloud.gateway.routes`). Ports from k8s: account 9050, workspace 9020, intelligence 9030, gateway 8080.

### 1.3 Entities / tables (Hibernate default naming → snake_case)

`users`, `plan`, `subscription` (account); `projects`, `project_members` (PK project_id,user_id),
`project_files`, `processed_events` (workspace; `Preview` is not an entity); `chat_sessions` (PK project_id,user_id),
`chat_messages`, `chat_events`, `usage_logs` (unique user_id+date) (intelligence). Details are captured in each
service's Prisma schema as they are ported.

### 1.4 Kafka flows

1. intelligence `finalizeChats` → topic `file-storage-request-event`, key `project-<projectId>`, value `FileStoreRequestEvent{projectId,sagaId,filePath,content,userId}`.
2. workspace `FileStorageConsumer` (group `workspace-group`) saves to MinIO + `project_files`, writes `processed_events`, → topic `file-store-responses` value `FileStoreResponseEvent{sagaId,success,errorMessage,projectId}` (no key).
3. intelligence `IntelligenceSagaResponseHandler` (group `intelligence-group`) updates `chat_events.status` by `saga_id`.

### 1.5 Redis / MinIO

- Redis: `route:project-<id>.<baseDomain>` = `<podIp>:5173`, TTL 6 h. Proxy reads `route:<hostname>`.
- MinIO: bucket `starter-projects` prefix `react-vite-tailwind-daisyui-starter/` → bucket `projects` key `<projectId>/<path>`.
  Java mixes `${minio.project-bucket}` (saveFile) and a constant `"projects"` (getFileContent) — same value assumed.

### 1.6 Config keys found in Java → env vars

| Java key | Used by | TS env var |
|---|---|---|
| `jwt.secretKey` (k8s `JWT_SECRET`) | all + gateway | `JWT_SECRET` |
| `stripe.api.secret` (`STRIPE_API_KEY`) | account | `STRIPE_API_KEY` |
| `stripe.webhook.secret` (`STRIPE_WEBHOOK_SECRET`) | account | `STRIPE_WEBHOOK_SECRET` |
| `app.frontend.url` (`APP_FRONTEND_URL`) | account | `APP_FRONTEND_URL` |
| `minio.url`, `minio.access-key`, `minio.secret-key`, `minio.project-bucket` | workspace | `MINIO_URL` (→ endpoint/port/ssl parsed), `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_PROJECT_BUCKET` |
| `app.preview.namespace` / `domain` / `proxy-port` | workspace | `PREVIEW_NAMESPACE`, `PREVIEW_DOMAIN`, `PREVIEW_PROXY_PORT` |
| `app.security.public-routes` | gateway | `PUBLIC_ROUTES` (comma list of ant patterns) |
| `ACCOUNT_SERVICE_URI`, `WORKSPACE_SERVICE_URI` (Feign `url`) | workspace, intelligence | `ACCOUNT_SERVICE_URL`, `WORKSPACE_SERVICE_URL` |
| `spring.datasource.*` (`DB_PASSWORD`) | account, workspace, intelligence | `DATABASE_URL` |
| `spring.kafka.*` | workspace, intelligence | `KAFKA_BROKERS` |
| `spring.data.redis.*` | workspace | `REDIS_URL` |
| Spring AI `spring.ai.openai.*` (`AI_API_KEY`) | intelligence | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| `server.port` / `context-path` | all | `PORT`, `CONTEXT_PATH` |

Not in this repo (config repo): DB names/hosts, Kafka bootstrap, Redis host, MinIO URL, gateway routes, public routes,
JSON (de)serialiser type mapping for Kafka. Placeholders live in each `.env.example`.

## 2. Mapping decisions (Phase 1)

- `AuthUtil`/`JwtAuthFilter` → `packages/common` `jwt.ts` + `buildApp` onRequest hook; `requireAuth`, `currentUser(req)`.
- **JWT algorithm.** jjwt chooses HS256/384/512 by secret length when signing. TS *verifies* all three and *signs* HS256, which Java accepts for secrets ≥ 32 bytes. Secret is used as raw UTF-8 bytes (not base64), as in `Keys.hmacShaKeyFor`. Tested.
- `ApiError.status` is serialised by Jackson as the enum **name** (`"NOT_FOUND"`), `timestamp` as ISO-8601 → same in TS.
- `ProjectPermission`: names (`EDIT`) travel over HTTP, values (`project:edit`) are authorities. `parseProjectPermission` accepts both.
- Feign `RequestInterceptor` (copies caller's bearer token) → explicit `CallContext {authorization, requestId}` passed to `ServiceClient`.
- Eureka/Config server removed: env vars + k8s Service DNS names.
- Spring actuator health path kept under the context path so existing k8s probes keep working; new `/health` and `/ready` added.
- Unauthenticated access to protected routes returns **401** (Spring returned its default 403 with no entry point configured). Gateway already returns 401 so the frontend sees no change.
- Tooling: pnpm 11 requires `allowBuilds` in `pnpm-workspace.yaml` (esbuild/prisma).

## 3. Java bugs found while reading (and planned handling)

| # | Bug | Plan |
|---|---|---|
| 1 | `finalizeChats` NPE when `usage == null` | treat as 0 |
| 2 | ASSISTANT content hard-coded `"Assistant Message here..."` | store joined MESSAGE texts |
| 3 | `PromptUtils`: `""\" + LocalDateTime.now() + ""\"` is literal text | build prompt via function with real time |
| 4 | `IntelligenceSagaResponseHandler` failure branch only logs "Deleting event" | set `FAILED` |
| 5 | Kafka publish happens before `chatEventRepository.saveAll` → response can arrive before event exists | save first, then publish |
| 6 | Pod claim race in `claimAndStartNewPod` | `resourceVersion`-guarded patch / Redis lock |
| 7 | `ProjectController`/`ProjectServiceImpl`: `@PreAuthorize("@security.canEditProject(#projectId)")` on methods whose parameter is named `id` → expression receives null → **update/delete always denied** (and `getUserProjectById` works only because param is `projectId`... it is `Long projectId`, ok) | TS checks permission with the real id |
| 8 | `ProjectMemberController.inviteMember`: `@PathVariable @Valid InviteMemberRequest` (should be `@RequestBody`) → endpoint cannot work | TS reads JSON body |
| 9 | `FileController` and internal file endpoints have **no project permission check** (any authenticated user can read any project's files) | add `requireProjectPermission('VIEW')` on public routes; internal routes keep JWT check |
| 10 | `getFileTree` / `getFileContent` ignore soft-deleted projects | filter `deleted_at IS NULL` |
| 11 | `ChatServiceImpl` uses `getReferenceById` → lazy proxy; no session ⇒ 500 | return `[]` |
| 12 | `renewSubscriptionPeriod` mutates without `save`/`@Transactional` (no effect) | persist |
| 13 | Webhook case labels `customer.subscription.completed` / `invoice.payment.failed` are not real Stripe event names (`.updated`, `invoice.payment_failed`) | handle real names, keep old as aliases |
| 14 | `ProjectMemberServiceImpl` throws bare `RuntimeException`/`NoSuchElement` → 500 for expected cases ("Cannot invite yourself", member not found) | proper 400/404; owner removal rules copied (no owner protection exists in Java — noted, kept) |
| 16 | `getCurrentSubscribedPlanByUser` returns `null` for users with no subscription → workspace `plan.maxProjects()` NPE, nobody could create a project without buying a plan (the unused `FREE_TIER_PROJECTS_ALLOWED = 100` shows the intent) | `/internal/v1/billing/current-plan` returns a free-tier plan (`FREE_TIER_*` env, default 100 projects / 100k tokens). `/api/me/subscription` keeps Java's all-null body |
| 17 | Webhook signature failure → `RuntimeException` → 500; Stripe retries pointlessly | 400 |
| 18 | Controller DTOs carry `@Email/@Size` but no `@Valid` → never enforced | signup enforces them (zod); login only requires non-empty strings so legacy accounts still work |
| 15 | `JwtAuthFilter` prints the Authorization header to stdout | dropped (secret leak) |

(Entries 7–9, 13, 14 will be confirmed/adjusted when the owning service is ported.)

## 4. SSE format

Spring's `ServerSentEvent.builder().data(x).build()` emits `data:{"text":"..."}\n\n` (no space after the colon, no
`event:`/`id:`). TS will write the same bytes.

## 5. Route parity table

Filled in at the end of Phase 7 (see section 1.1 for the Java side).

## 6. Phase 2 — account-service (done)

- Layout: `services/account-service/src/{routes,services,repositories}`; repositories are interfaces with Prisma implementations, so services and routes are unit-tested with in-memory fakes (17 tests, incl. a real Stripe signature check) and the Prisma path was smoke-tested against Postgres (signup/login/current-plan/by-email/ready).
- Prisma 7 (driver adapter `@prisma/adapter-pg`, generated client in `src/generated`, git-ignored; `prisma generate` runs in `build`/`typecheck`). `prisma` CLI pinned to 7.10.x (pnpm initially resolved an 8.0 RC).
- Tables/columns follow Hibernate naming: `users`, `plan`, `subscription` (`stripe_customer_id`, `stripe_price_id`, `max_tokens_per_day`, `stripe_subscription_id`, `current_period_end`, ...). Ids are BIGINT (Prisma `BigInt`, converted to `number` in the repository layer). `created_at`/`updated_at` were app-managed by Hibernate (`@CreationTimestamp`), so the repositories set them. Schema changes use real Prisma migrations (`pnpm --filter <svc> migrate:dev`; `migrate:deploy` in prod). This project always uses fresh databases, never the old Java ones.
- Env vars: see `services/account-service/.env.example`.
- Behaviour kept: `/auth/**`, `/webhooks/**`, `/internal/**` need no JWT; `/internal/v1/billing/current-plan` still identifies the user from the forwarded bearer token (401 without it); `by-email` returns 200 + empty body when absent; case-insensitive lookup; `activateSubscription` is idempotent and creates an `INCOMPLETE` row; `invoice.paid` moves `PAST_DUE/INCOMPLETE` → `ACTIVE`.
- Differences (deliberate): webhook accepts the real Stripe event names (`customer.subscription.updated`, `invoice.payment_failed`) in addition to the Java ones; soft-deleted users cannot log in; Stripe SDK errors surface as 500 like Java's RuntimeException.
- `tokensUsedThisCycle` is always `null` (Java never populated it; it needs intelligence-service's `usage_logs`).

## 6a. Comparison with lovable-config-server (read-only clone at ../lovable-config-server; no secrets read or copied)
Ports and context paths match. Differences, our decided values kept:
- Java gateway exposes `/api/v1/<service>/**` with StripPrefix=2; Java public routes were only `/api/v1/account/auth/login`, `/auth/signup`, `/webhooks/**`, `/api/v1/workspace/public/**`. The TS gateway offers an optional `API_PREFIX` env (default empty; `/api/v1` reproduces Java).
- Java local DB names were `lovable-account-db` etc. on `localhost:9010`; k8s names `account_db` etc. (match ours).
- Kafka k8s `kafka.lovable-core.svc.cluster.local:9092`; preview defaults domain `localhost`, namespace `shuttle-apps`, proxy port 8090 (k8s env `PREVIEW_DOMAIN`/`PREVIEW_NAMESPACE`/`PROXY_PORT`).
- AI: Java used `google/gemini-3-flash-preview` via OpenRouter, temperature 0.2 -> `GEMINI_TEMPERATURE` default 0.2 in intelligence-service.
- Hibernate `ddl-auto: update`, DB session timezone Asia/Kolkata (TS stores UTC timestamps).

## 7. Phase 3 — workspace-service (done)
Design: project create = DB tx (project + OWNER member), template copy outside the tx with compensation (purge rows + MinIO objects) on failure; permission lookups require a non-deleted project; public file routes require VIEW; internal tree/content require VIEW + JWT; deploy requires VIEW; members list enriched with username/name via account-service. File-store saga: `processed_events` idempotency, MinIO put + one DB tx (upsert + processed marker), response published to `file-store-responses` after commit. Deployment: Redis lock `lock:deploy:project-<id>`, optimistic-lock pod claim (merge patch with resourceVersion, 409 = lost race), exec steps as in Java, Vite poll 90x3s, route `route:project-<id>.<domain>` = `<podIp>:5173` TTL 21600, response `{previewUrl}`; pod deleted on failure.
Java bugs fixed: member mapper left username/name null; soft-deleted projects counted toward the owned-project limit; deploy had no permission check; template copy not compensated on failure; file save and saga bookkeeping not atomic.
Deliberate differences: 404 instead of 400 for "Project not found"; 503 when no idle runner; buckets created at workspace startup (`ensureBuckets`) instead of an init job; last-owner protection on member removal/role change; `previewUrl` field name kept; empty `application/json` bodies accepted (Spring did; Fastify returned 400) via a lenient parser in `buildApp`; `ensureTopics` only creates missing topics (kafkajs logged benign ERRORs otherwise).

### 7a. Phase 3 follow-up — object storage and runner sync (owner decision after phase 3)
- **MinIO is gone.** RustFS `rustfs/rustfs:1.0.7` (pinned) in docker-compose (service `object-storage`, volume `objectdata`) and `k8s/stateful/object-storage.yaml` (renamed from minio.yaml; Service `object-storage`, secret keys `S3_ACCESS_KEY`/`S3_SECRET_KEY`, `fsGroup: 10001`). Buckets `projects` and `starter-projects` are created idempotently by workspace-service at startup, so no bucket-init job exists. Verified live against RustFS 1.0.7 (put/get/404/list/copy with spaces in keys/delete/ensureBuckets).
- **Env vars:** `MINIO_URL/ACCESS_KEY/SECRET_KEY/PROJECT_BUCKET/TEMPLATE_BUCKET` → `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION` (us-east-1), `S3_FORCE_PATH_STYLE` (true), `S3_PROJECT_BUCKET`, `S3_TEMPLATE_BUCKET`.
- **Client:** the `minio` npm package was replaced by `@aws-sdk/client-s3` behind the existing `ObjectStorage` interface (small change: `S3ObjectStorage`, same methods). `/ready` check key renamed `minio` → `storage`. The Prisma column `project_files.minio_object_key` keeps its Java name (internal; not worth a migration).
- **Runner syncer:** `minio/mc` → `rclone/rclone:1.76.1`, remote `s3` configured only by `RCLONE_CONFIG_S3_*` env vars (no config file; verified against RustFS). Deploy now runs `rm -rf /app/* && rclone copy s3:<bucket>/<id>/ /app/` then a background `while true; do rclone copy --update ... /app/ >> /app/sync.log 2>&1; sleep 2; done`. Only `copy` is used, so node_modules/logs are never deleted. Differences from `mc mirror --watch`: change detection is a 2s poll, not events; the initial `rm -rf /app/*` (from Java) is kept and only runs before node_modules exists. Bucket comes from `S3_PROJECT_BUCKET` (Java hard-coded `projects`). rclone prints a harmless "config file not found" NOTICE into sync.log.
- Remaining YAML touching old names (`k8s/services/workspace-service.yaml` still sets `MINIO_ROOT_*`) is rewritten in Phase 7.

## 8. Phase 4 — intelligence-service (done)
Files: `services/intelligence-service/` (Prisma schema + migration `init`, `src/llm/{prompt,parser,model,tools}.ts`, `services/{generation,usage,chat}-service.ts`, `consumers/saga-response-handler.ts`, `routes`, `scripts/fake-gemini.mjs`). Port 9030, context path `/intelligence`.

**Design.** `POST /chat/stream` (body `{message, projectId}`): JWT → EDIT permission via workspace `/internal/v1/projects/{id}/permissions/check?permission=EDIT` (caller's JWT forwarded; workspace 401 → 401, other failure → 403) → optional usage check → ensure session → file tree → SSE. Frames are `data:{"text":"..."}\n\n` (hijacked reply; `x-request-id` set by hand). Gemini via `@google/genai` (`apiVersion: v1beta`), **manual tool loop** (`automaticFunctionCalling.disable`), `read_files` declared with the Java name/descriptions verbatim, max `MAX_TOOL_TURNS` (8) model calls, the last one with function calling mode NONE; model turns (incl. thought signatures) are echoed back unchanged. Client disconnect aborts the Gemini request; nothing is saved (as in Java, finalize only ran on completion). Temperature `GEMINI_TEMPERATURE` 0.2, model `GEMINI_MODEL` (default `gemini-3-flash-preview`; `GEMINI_BASE_URL` override used by the fake server).
Prompt = Java text block copied by script (indentation rules applied, nothing edited). FILE_TREE = `\n\n ---- FILE_TREE ----\n[a, b]` (`List<FileNode>.toString()`).
History `GET /chat/projects/{projectId}`: own messages only, `[]` without a session.
Saga: `file-store-responses`, group `intelligence-group`: PENDING → CONFIRMED / FAILED (conditional update, idempotent, unknown sagas ignored).

**Java bugs fixed here:** (1) `Time now: """ + LocalDateTime.now() + """` was literal text → real timestamp via function. (2) Kafka was published BEFORE the DB save, so a fast response could miss its event → one DB transaction first, publish after; a publish failure marks the saga FAILED. (3) ASSISTANT `content` was the placeholder "Assistant Message here..." → joined MESSAGE texts (raw text if no tags). (4) `usage.getPromptTokens()` NPE when no usage → 0. (5) Failed saga only logged "Deleting event" → status FAILED. (6) "Thought for Ns" with no output was a huge negative number → clamped ≥ 0. (7) `<file>` without `path` was published with a null path → event FAILED, not published. (8) Usage row create+increment raced → atomic upsert/increment. (9) NPE on a plan with null `maxTokensPerDay` → treated as no limit. (10) Tool failure aborted the whole generation → the error text is returned to the model.
**Deliberate differences:** blank message / bad projectId → 400 (validation); usage is summed over all tool turns (prompt tokens are re-billed each turn); `completionTokens = total − prompt` (includes thinking tokens); "today" for `usage_logs` uses `USAGE_TIMEZONE` (default UTC, Java used the JVM zone); `ENFORCE_TOKEN_LIMITS` (default false = Java's commented-out check) → 429 `Daily limit reached, Upgrade now`; a mid-stream model error sends one frame `data:{"text":"Error: the AI request failed. Please try again."}` then closes (Spring just broke the connection); thought summaries are not streamed; `read_files` capped at 30 paths per call; DB gets `UNIQUE(saga_id)` and indexes.

**Other changes this phase:** `buildApp` `pluginTimeout` 90s (Kafka group join after a restart exceeded avvio's 10s and crashed startup); account-service `STRIPE_DISABLED=true` runs without Stripe keys (gateway code kept; payment endpoints answer 503; keys are required otherwise).

**Verified live** (Postgres, Kafka, RustFS, all three services): signup → project → stream with a fake Gemini (tool loop through the real SDK) and with the real Gemini API (key supplied only via process env, never stored): tool call, tagged output, 9 FILE_EDIT sagas CONFIRMED end to end, usage recorded, stranger → 403. Finding: with this SDK version the default API version path returned 404 for the model, `v1beta` is required.

## 9. Phase 5 — api-gateway + preview-proxy (done)
**api-gateway** (`services/api-gateway`, port 8080; Fastify + `@fastify/http-proxy` + `@fastify/cors`; no Eureka/config server). Replaces the Spring Cloud Gateway routes, `GatewayJwtAuthFilter` and `CorsConfig`.
- Routes: `<API_PREFIX>/<svc>/**` → `<SVC>_SERVICE_URL/<svc>/**` for `account`, `workspace`, `intelligence` (the upstream context path is the service name; Java's StripPrefix=2 of `/api/v1/<svc>` gives the same result). `API_PREFIX` is empty by default (decided); `/api/v1` reproduces the Java URLs exactly.
- Auth: global `onRequest` hook = the Java order −1 filter. Public routes are ant patterns (`PUBLIC_ROUTES`, default `/account/auth/**,/account/webhooks/**`, decided), matched on the path without the prefix. Otherwise `Authorization: Bearer` is required; failure → 401 `ApiError` JSON (`Missing or invalid Authorization header`, or the jose message for a bad/expired token). HS256/384/512, signature + expiry only (as jjwt `parseSignedClaims`). The Authorization header is forwarded; services re-validate it.
- CORS: origins `CORS_ORIGINS` (default doprogram.xyz, www.doprogram.xyz, localhost:5173), methods GET/POST/PUT/PATCH/DELETE/OPTIONS, credentials, max-age 3600, request headers reflected (= `*`). Preflights are answered before auth; CORS headers are also on 401s so browsers can read them.
- SSE: undici `bodyTimeout`/`headersTimeout` 0, frames pass through unbuffered (tested: first frame arrives before the upstream finishes). Empty-body JSON POSTs are forwarded.
- Differences/additions: upstream connection failure → 502 `ApiError` (`BAD_GATEWAY`); unknown route → 404 `ApiError`; `/health` and `/ready` open; Java's `/api/v1/workspace/public/**` public route is **not** carried over (owner decision: only account auth + webhooks are public); Java debug logging of reactor-netty is gone; `x-request-id` generated/propagated.
- Test quirk: `inject()` rejects for a refused upstream, so that case is tested over a real socket.

**preview-proxy** (`services/preview-proxy`, port 8090; port of `k8s/proxy/index.js`): Redis `route:<hostname>` (value `ip:port`; bare hosts get `:5173`); `http-proxy` with `ws`, `xfwd`, `changeOrigin`; 10 retries × 4s on connection errors while Vite boots; then 502 HTML "Preview Starting Up..." (auto-reload); unknown host → 404 text `Preview not found or spinning up for <host>.`; WebSocket upgrades proxied, unknown hosts' sockets destroyed. Redis failure = unknown preview (no crash). Additions: `/__health` for probes (Java had none), `REDIS_URL`/`PORT`/`LOG_LEVEL` validated with zod, default port 8090 instead of 80 (matches `PREVIEW_PROXY_PORT`; k8s sets PORT explicitly in Phase 7), pino logging, Redis credentials masked in logs. The old `k8s/proxy/{index.js,package.json,Dockerfile}` stay until Phase 7 replaces them.

**Verified live** (gateway → real services, Redis, fake Gemini): 401 without token; signup through the gateway with CORS header; preflight 204 (`authorization`, 3600); project create; `POST /deploy` reaches workspace (500 without a cluster, expected); SSE stream through the gateway and history (2 messages, 5 events); preview proxy resolved a Redis route to a local server, 404 for an unknown host, `/__health`.

## 10. Phase 6 — end-to-end test (done)
`pnpm e2e` (= `scripts/e2e.sh`, vitest config in `e2e/`). `e2e/global-setup.ts` runs `docker compose up -d --wait` (postgres, redis, kafka, object-storage), `prisma migrate deploy` for the three DBs, `pnpm build`, the template seed (`workspace-service seed:template`), then starts fake Gemini + account + workspace + intelligence + api-gateway + preview-proxy as local node processes (random per-run JWT secret, `STRIPE_DISABLED=true`) and waits for `/ready`. Process logs: `e2e/.logs/` (git-ignored; tails are printed if startup fails). Dockerised services come with phase 7.
Knobs: `E2E_REAL_GEMINI=1` + `GEMINI_API_KEY` (+ `GEMINI_MODEL`) uses the real API (content assertions on the generated file are skipped, structure assertions stay); `E2E_SKIP_BUILD=1`; `E2E_DOWN=1` runs `docker compose down -v` afterwards (default: infra is left running).
13 tests through the gateway: 401 without/with bad token; CORS preflight; signup/login/wrong password/JWT claims; free-tier subscription; payments disabled; project create from template (tree + content), OWNER listing; invite VIEWER, viewer can read but not manage, stranger 403; deploy without a cluster = clean 5xx `ApiError`; viewer/stranger cannot stream (EDIT needed); SSE frames (`data:{"text":...}`, no space) → Kafka saga → file stored by workspace-service; chat history (THOUGHT first, ordered events, tokens, real assistant text, private per user); blank message 400; preview-proxy Redis route + 404.
Verified: against existing DBs, from completely fresh volumes (`docker compose down -v`: migrations + bucket creation from zero), and with the real Gemini API (`gemini-3-flash-preview`, key passed on the command line only). Not covered (needs a cluster): the actual pod deploy/rclone sync.

## 11. New: frontend (requested after phase 6)
`frontend/` (workspace package `@lovable/frontend`): the Java project had no frontend in this repo (k8s only referenced the prebuilt image `anshkapil47/lovable-frontend`), so this is a **new** Lovable-style UI, not a port. React 18, Vite 6, TypeScript (strict), Tailwind 3, react-router 6; no other runtime deps.
- Pages: home (hero prompt box → creates a project named from the prompt and auto-sends the first message; project grid with role, delete), login/signup, workspace (chat | Preview / Code tabs, Share dialog with invite/remove members).
- Chat: `fetch` + ReadableStream SSE client (`lib/stream.ts`), tag parser (`lib/parse.ts`, same grammar as the backend `LlmResponseParser`) renders `<message>`, `<tool>`, `<file>` live (file cards with code, "Editing…" while open); saved history (THOUGHT/MESSAGE/TOOL_LOG/FILE_EDIT events) is rendered with the same components. After a generation the file list is re-polled (Kafka saga stores files asynchronously). Viewers get a read-only chat; Stop aborts the request (server then saves nothing, as designed).
- Auth: JWT in localStorage, decoded client-side only for display; 401 on any non-auth call logs out.
- Config: `VITE_API_URL` (gateway, default http://localhost:8080), `VITE_API_PREFIX` (= gateway `API_PREFIX`).
- **CORS (gateway):** allowed origins are now `http://doprogram.xyz`, `http://www.doprogram.xyz`, `http://localhost:5173` (vite dev), `http://127.0.0.1:5173`, `http://localhost:4173` (vite preview); methods GET/POST/PUT/PATCH/DELETE/OPTIONS; credentials; max-age 3600; request headers reflected; `x-request-id` is exposed. Override with `CORS_ORIGINS`. Add https origins when the site gets TLS.
- Tests: 11 unit tests (parser, SSE frames, JWT decode, project name) + 3 e2e tests that run the real client code (`api`, `streamChat`, `parseStream`) against the live gateway and check preflights for the three local origins. Production build verified (`vite build`, 61 kB gzip JS).
- Not verified: visual behaviour in a real browser (no browser available to me), the preview iframe (needs a cluster), mobile layout (the workspace is desktop-only for now). Phase 7 will add a Dockerfile (nginx, port 80, matches `k8s/services/frontend.yaml`) and a workflow.

### 11a. Frontend fixes after first manual run
- **Bug:** pressing Build created the project but the chat never answered. Cause: `ChatPanel` aborted its stream request in an unmount cleanup; React StrictMode (dev) mounts, unmounts and re-mounts, which aborted the auto-sent first prompt (`net::ERR_ABORTED`, nothing saved server-side). Fixed (no abort on unmount; the Stop button still aborts) and covered by a render test. Found by driving the real dev server with headless Chrome + the live backend and real Gemini.
- Added an `ErrorBoundary` so a render crash shows the error instead of a blank white page.
- The Code tab is now the default (preview needs a cluster) and shows the file the model is writing live ("Writing…"), new files appear in the tree immediately; after the generation the saved content is re-read.
- 13 frontend tests (2 render tests with jsdom + StrictMode).

### 11b. Frontend: Monaco code viewer
- The Code tab uses `@monaco-editor/react` + `monaco-editor` 0.58 (read-only, `vs-dark`), replacing the custom `<pre>` viewer. Streaming files are shown live and the editor follows the last line while `Writing…`.
- Monaco is bundled locally (`loader.config({ monaco })`, workers via Vite `?worker`), not loaded from a CDN, so it works offline and behind TLS-inspecting proxies. 0.58's package `exports` maps `monaco-editor/*` to `esm/vs/*.js`, so worker imports are `monaco-editor/language/json/json.worker?worker`, not `monaco-editor/esm/vs/...`.
- The editor is `React.lazy`-loaded (about 4 MB chunk, about 1.1 MB gzip): login and home pages are unaffected.
- TS/JS diagnostics are switched off (generated snippets import modules Monaco cannot resolve); highlighting stays. The TS service is typed via a cast because 0.58's d.ts only marks `languages.typescript` as deprecated.
- jsdom tests mock `CodeEditor` (Monaco needs a real browser); real rendering was checked in headless Chrome.

### 11c. Frontend: Lovable-style redesign (light + dark)
Request: "look very close to the lovable website, all its features, polished, with dark mode". The site was analysed with headless Chrome (computed styles, tokens, DOM, the hero SVG) and the public docs.
- **Design system.** Tailwind tokens mirror Lovable's: warm paper `#fbfaf8`, 26px cards, 28px prompt card, 52px/-0.04em headings, pill buttons, 56px sticky header. Colours are `oklch(var(--x) / <alpha>)` triplets in `index.css` (`:root` and `.dark`); the Monaco themes (`lovable-light`/`lovable-dark`) use the hex equivalents. Theme: light / dark / system, stored in `localStorage['lovable.theme']`, applied before first paint (script in `index.html`).
- **Font.** Lovable uses a proprietary face (Camera Plain); this app uses Inter Variable (`@fontsource-variable/inter`). Closest legal match, not identical.
- **Hero artwork** (`lib/hero-art.ts`, `components/HeroArt.tsx`). Lovable's art is four feathered hearts (blue, pink, red, orange) of which only the top is visible. It is regenerated here from measured geometry with our own generator (gradients only, no bitmaps or filters) and checked against frozen screenshots of the real page: mean difference about 1/255 for the hero, about 2.4/255 for the dark closing band (base colour `#1b1b1b`). The same artwork works on paper and, because its edges are alpha, in dark mode. A slow 40 s drift is skipped with `prefers-reduced-motion`.
- **Pages.** Landing (hero prompt with typewriter placeholder, marquee, features bento, FAQ, closing band, footer), login/signup (art panel; a prompt typed on the landing page survives sign-up via `sessionStorage`), dashboard ("Ready to build, {name}?" + Recently viewed / My projects / Shared with me / Templates), projects, templates (12 starter prompts), settings (account, plan and usage, billing portal), 404, and the editor (resizable chat column, Code/Preview tabs with both mounted, file tree, Share dialog with roles, device toggle, mobile pane switcher; the first file opens by default).
- **App shell.** Collapsible sidebar (Ctrl/Cmd+B), command palette (Ctrl/Cmd+K, cmdk), project menu (pin, open in new tab, copy link, rename, delete), keyboard-shortcuts dialog, user menu, toasts.
- **Local-only features (no backend support).** Pinned projects and "recently viewed" are kept in `localStorage` per user (`lovable.pinned:<user>`, `lovable.recent:<user>`); sidebar and chat widths per browser. Templates are prompts, not cloned projects. The Build menu's Chat and Plan modes are disabled ("Coming soon"). Voice input uses the browser Web Speech API and only appears where supported.
- **Not replicated because the backend has no equivalent:** GitHub / Supabase / other connectors, custom domains, visual edits, image or file attachments in the prompt, version history and restore, remix, folders, comments, referrals, and public pricing / enterprise / blog pages. There is no plan-list endpoint (the free tier comes from env config), so no pricing page; Settings → Plan shows the signed-in user's own plan from `GET /account/api/me/subscription`.
- **Branding caution.** The name and look are deliberately Lovable-like for this local clone. Before any public deployment, set `VITE_APP_NAME` and replace the logo and wording; the name, logo and visual identity belong to Lovable.
- **Tests.** 29 frontend tests (jsdom: markdown, file tree, theme, pins, landing, auth, dashboard, projects, templates, editor render). Visual checks were made in headless Chrome against `vite preview`, light and dark, desktop and 390px, with no console errors.
- A stale `pnpm dev` keeps the old Tailwind config in memory ("class `bg-canvas` does not exist"): restart it after pulling this change.
