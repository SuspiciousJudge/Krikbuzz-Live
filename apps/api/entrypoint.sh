#!/bin/sh
set -e

echo "[Entrypoint] Pushing schema to database..."
npx prisma db push --skip-generate

echo "[Entrypoint] Running seed..."
npx ts-node --transpile-only prisma/seed.ts || echo "[Entrypoint] Seed warning (non-fatal)"

echo "[Entrypoint] Starting API..."
exec node dist/apps/api/src/index.js
