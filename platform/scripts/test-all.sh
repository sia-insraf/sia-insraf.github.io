#!/usr/bin/env bash
# يعيد بناء قاعدة محلية نظيفة، يشغّل wrangler dev، ثم اختبارات الـ API والواجهة
set -euo pipefail
cd "$(dirname "$0")/.."
pkill -f "wrangler dev" 2>/dev/null || true
sleep 1
rm -rf .wrangler/state
npx wrangler d1 migrations apply sultan-db --local >/dev/null
node scripts/gen-seed.mjs >/dev/null
npx wrangler d1 execute sultan-db --local --file=seed/seed.sql >/dev/null
npx wrangler dev --port 8787 > tests/dev.log 2>&1 &
DEV=$!
trap 'kill $DEV 2>/dev/null || true' EXIT
for i in $(seq 1 60); do curl -s -o /dev/null http://localhost:8787/ && break; sleep 1; done
node tests/api.test.mjs
node tests/ui.test.mjs
