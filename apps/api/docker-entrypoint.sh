#!/bin/sh
set -eu
cd /repo/apps/api
attempt=0
until pnpm exec prisma migrate deploy; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 15 ]; then
    echo "PostgreSQL did not accept migrations."
    exit 1
  fi
  echo "Waiting for PostgreSQL..."
  sleep 2
done
pnpm exec prisma db seed
exec node dist/main.js
