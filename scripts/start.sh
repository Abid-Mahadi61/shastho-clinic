#!/bin/sh
# Container start: apply migrations, seed an empty database once, then serve.
set -e
npx prisma migrate deploy
if [ "${SEED_IF_EMPTY:-1}" = "1" ]; then
  node scripts/seed-if-empty.mjs
fi
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
