#!/usr/bin/env bash
# Set BOMI_API_URL on existing Vercel project bomi (production). Usage:
#   ./scripts/hosted/configure-vercel-bomi-api-url.sh https://your-api-host.example.com
set -euo pipefail
URL="${1:-}"
if [[ -z "$URL" ]]; then
  echo "usage: $0 <BOMI_API_URL without trailing slash>" >&2
  exit 1
fi
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT/apps/web"
printf '%s' "$URL" | npx vercel env add BOMI_API_URL production
echo "Run: cd apps/web && npx vercel --prod"