#!/bin/sh
set -eu
name="findmytree-test-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
# Isolated test container; no ports exposed and no production credentials.
docker run -d --name "$name" -e POSTGRES_PASSWORD=test-only postgres:17-alpine >/dev/null
for attempt in $(seq 1 30); do
  # The image first runs a temporary socket-only server during init; wait for the real one (TCP).
  if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec -i "$name" psql -U postgres -v ON_ERROR_STOP=1 < tests/backend/bootstrap.sql
for migration in supabase/migrations/*.sql; do docker exec -i "$name" psql -U postgres -v ON_ERROR_STOP=1 < "$migration"; done
docker exec -i "$name" psql -U postgres -v ON_ERROR_STOP=1 < tests/backend/access.sql
