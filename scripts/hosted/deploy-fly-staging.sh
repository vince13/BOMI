#!/usr/bin/env bash
# Deploy NestJS API to Fly.io (WP05). Run from repo root after `fly auth login` or FLY_API_TOKEN is set.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
if ! command -v fly >/dev/null 2>&1; then
  export PATH="$HOME/.fly/bin:$PATH"
fi
if ! fly auth whoami >/dev/null 2>&1; then
  echo "fly: not authenticated. Run: fly auth login (or set FLY_API_TOKEN)" >&2
  exit 1
fi
if [[ -z "${SUPABASE_JWT_SECRET:-}" ]]; then
  set -a
  # shellcheck disable=SC1091
  . "$ROOT/.env.local"
  set +a
fi
if [[ -z "${SUPABASE_JWT_SECRET:-}" ]]; then
  echo "SUPABASE_JWT_SECRET missing in .env.local" >&2
  exit 1
fi
node scripts/hosted/print-staging-server-secrets-for-host.mjs | fly secrets import --config infrastructure/fly.toml
fly deploy --config infrastructure/fly.toml --remote-only
echo "Deployed. Set BOMI_API_URL to: https://$(fly status --config infrastructure/fly.toml --json | node -e "let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>{const j=JSON.parse(s);console.log(j.Hostname||j.hostname||'bomi-api-staging.fly.dev')})")"