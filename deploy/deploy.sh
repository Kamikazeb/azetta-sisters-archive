#!/usr/bin/env bash
# Update the live site from the main branch: pull, build, migrate, restart.
#   bash deploy/deploy.sh
# Run as the user that owns /var/www/tarakna. Safe to run again.
set -euo pipefail
ROOT="${TARAKNA_ROOT:-/var/www/tarakna}"
cd "$ROOT"

if [ -z "${SKIP_PULL:-}" ]; then
  echo "▸ Fetching main"
  git fetch origin main
  git checkout main
  git reset --hard origin/main
fi

echo "▸ Backend: install, build, migrate"
cd "$ROOT/backend"
npm ci --no-audit --no-fund
npx medusa build
cp .env .medusa/server/.env
# Uploaded and seeded images live in backend/static, outside the build folder.
mkdir -p static
ln -sfn "$ROOT/backend/static" .medusa/server/static
(cd .medusa/server && npm ci --omit=dev --no-audit --no-fund 2>/dev/null || npm install --omit=dev --no-audit --no-fund)
(cd .medusa/server && npx medusa db:migrate)
pm2 startOrReload "$ROOT/deploy/ecosystem.config.cjs" --only tarakna-backend --update-env

echo "▸ Waiting for the backend"
for i in $(seq 1 60); do curl -fs http://127.0.0.1:9000/health >/dev/null && break; sleep 2; done

echo "▸ Website: install, build"
cd "$ROOT"
npm ci --no-audit --no-fund
npm run build
pm2 startOrReload "$ROOT/deploy/ecosystem.config.cjs" --only tarakna-storefront --update-env
pm2 save
echo "✓ Deployed $(git rev-parse --short HEAD)"
