# Frontend (Lovable-style UI)

React 18 + Vite + TypeScript + Tailwind. Talks only to the api-gateway.

```bash
cp .env.example .env        # VITE_API_URL=http://localhost:8080, VITE_API_PREFIX= (match the gateway's API_PREFIX)
pnpm --filter @lovable/frontend dev       # http://localhost:5173  (its origin is on the gateway CORS list)
pnpm --filter @lovable/frontend build && pnpm --filter @lovable/frontend preview   # http://localhost:4173
```

Pages: `/` prompt box + project grid, `/login`, `/signup`, `/projects/:id` (chat on the left, Preview/Code on the right, Share dialog).
Chat streams from `POST /intelligence/chat/stream` (SSE over fetch) and renders the model's `<message>`, `<tool>`, `<file>` tags live.
CORS origins are configured in the gateway (`CORS_ORIGINS`).
