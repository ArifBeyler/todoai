#!/usr/bin/env bash
# Runs every supabase/tests/*.sql file against a database that already has all
# migrations applied (a local `supabase start`, or a branch). Each file is one
# transaction ending in ROLLBACK, so nothing stays.
#
#   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run test:sql
#
# Never point DATABASE_URL at production.
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to a local or branch database (never production).}"
command -v psql >/dev/null || { echo "psql is required" >&2; exit 1; }

failed=0
for file in supabase/tests/*.sql; do
  if output=$(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f "$file" 2>&1); then
    echo "ok   $file"
  else
    echo "FAIL $file"
    echo "$output" | grep -E "ERROR|FAIL" | head -5 | sed 's/^/     /'
    failed=$((failed + 1))
  fi
done

if [ "$failed" -gt 0 ]; then
  echo "$failed SQL test file(s) failed" >&2
  exit 1
fi
echo "All SQL tests passed"
