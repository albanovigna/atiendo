#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
corepack enable
corepack prepare pnpm@10.24.0 --activate
pnpm --filter api exec prisma migrate deploy
pnpm --filter api exec prisma db seed
exec node apps/api/dist/main.js
