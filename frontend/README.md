# Frontend (Lovable-style UI)

React 18 + Vite 6 + TypeScript + Tailwind 3.4, with light and dark themes. Talks only to the api-gateway.

```bash
cp .env.example .env        # VITE_API_URL=http://localhost:8080, VITE_API_PREFIX= (match the gateway's API_PREFIX)
pnpm --filter @lovable/frontend dev       # http://localhost:5173  (its origin is on the gateway CORS list)
pnpm --filter @lovable/frontend build && pnpm --filter @lovable/frontend preview   # http://localhost:4173
pnpm --filter @lovable/frontend test
```

Optional: `VITE_APP_NAME` renames the product everywhere in the UI (default "Lovable").

Routes: `/` landing, `/login`, `/signup`, `/templates`, then (signed in) `/dashboard`, `/projects`, `/settings`, `/settings/plan`, and `/projects/:id` (chat on the left, Code / Preview on the right, Share dialog).
Chat streams from `POST /intelligence/chat/stream` (SSE over fetch) and renders the model's `<message>`, `<tool>`, `<file>` tags live; files appear in the Monaco code view as they are written.
Shortcuts: Ctrl/Cmd+K search, Ctrl/Cmd+B sidebar. CORS origins are configured in the gateway (`CORS_ORIGINS`).
Design notes and what is local-only or not replicated: `MIGRATION_NOTES.md` section 11c.
