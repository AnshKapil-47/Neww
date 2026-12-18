#!/usr/bin/env bash
# End-to-end test: docker compose infra + all services as local processes, driven through the API gateway.
#   scripts/e2e.sh                       fake Gemini (no API key needed)
#   E2E_REAL_GEMINI=1 GEMINI_API_KEY=... scripts/e2e.sh   real Gemini API
#   E2E_SKIP_BUILD=1 / E2E_DOWN=1        reuse dist/ / remove containers + volumes afterwards
set -euo pipefail
cd "$(dirname "$0")/.."
exec pnpm e2e
