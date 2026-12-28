#!/usr/bin/env bash
# Restore a backup archive into a THROWAWAY local PostgreSQL database and verify
# that business data, RLS, policies, grants, functions, triggers and row counts
# survived the restore.
#
# Usage:
#   scripts/verify-restore.sh <backup.sql.gz> <local_target_database_url> [expected_policies]
#
# Safety:
#   - Refuses any target that is not localhost / 127.0.0.1.
#   - Refuses a target equal to DATABASE_URL.
#   - Refuses a target that already contains tables in the public schema.
#
# Expected restore noise: the dump contains Supabase-managed schemas (auth,
# storage, vault, realtime, graphql, extensions). On stock PostgreSQL those
# emit errors (e.g. the Supabase-only column option "pg_attver", the missing
# supabase_vault extension). Any error involving the public schema is a FAIL.
set -euo pipefail

ARCHIVE="${1:-}"
TARGET="${2:-}"
EXPECTED_POLICIES="${3:-36}"

if [ -z "$ARCHIVE" ] || [ -z "$TARGET" ]; then
  echo "Usage: $0 <backup.sql.gz> <local_target_database_url> [expected_policies]" >&2
  exit 2
fi
if [ ! -f "$ARCHIVE" ]; then
  echo "ERROR: archive not found: $ARCHIVE" >&2
  exit 1
fi
if ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: psql is not installed or not on PATH" >&2
  exit 1
fi

# --- Safety: local throwaway database only ---------------------------------
case "$TARGET" in
  *supabase.co*|*supabase.com*|*supabase.*)
    echo "ERROR: refusing to restore into a Supabase/remote host." >&2
    exit 1
    ;;
esac
if ! printf '%s' "$TARGET" | grep -Eq '^postgres(ql)?://[^@/]+@(localhost|127\.0\.0\.1)(:[0-9]+)?/'; then
  echo "ERROR: target must be a local throwaway database (localhost / 127.0.0.1)." >&2
  exit 1
fi
if [ -n "${DATABASE_URL:-}" ] && [ "$TARGET" = "${DATABASE_URL}" ]; then
  echo "ERROR: target equals DATABASE_URL (production)." >&2
  exit 1
fi

# --- Archive integrity ------------------------------------------------------
if [ -f "${ARCHIVE}.sha256" ]; then
  ( cd "$(dirname "$ARCHIVE")" && sha256sum -c "$(basename "${ARCHIVE}.sha256")" )
else
  echo "WARN: no checksum file next to the archive; verifying gzip integrity only." >&2
fi
gzip -t "$ARCHIVE"

# --- Target must be empty ---------------------------------------------------
EXISTING_TABLES="$(psql "$TARGET" -At -v ON_ERROR_STOP=1 -c "select count(*) from pg_tables where schemaname = 'public'")"
if [ "$EXISTING_TABLES" != "0" ]; then
  echo "ERROR: target database already has $EXISTING_TABLES public table(s); restore drills need a fresh database." >&2
  exit 1
fi

# --- Stub Supabase roles so GRANT statements apply --------------------------
# These roles exist in every Supabase project; on a stock PostgreSQL cluster
# they must exist before the dump's GRANT / ALTER ... OWNER statements run.
psql "$TARGET" -v ON_ERROR_STOP=1 -q <<'SQL'
do $$
declare
  r text;
begin
  foreach r in array array[
    'anon','authenticated','dashboard_user','pgbouncer',
    'supabase_admin','supabase_auth_admin','supabase_storage_admin','supabase_realtime_admin'
  ] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin', r);
    end if;
  end loop;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;
SQL

# --- Restore ----------------------------------------------------------------
ERRLOG="$(mktemp)"
COUNTS_FILE="$(mktemp)"
cleanup() {
  rm -f "$ERRLOG" "$COUNTS_FILE" 2>/dev/null || true
}
trap cleanup EXIT

set +e
gunzip -c "$ARCHIVE" | psql "$TARGET" -v ON_ERROR_STOP=0 -q >/dev/null 2>"$ERRLOG"
set -e

TOTAL_ERRORS="$(grep -c 'ERROR:' "$ERRLOG" || true)"
PUBLIC_ERRORS="$(grep 'ERROR:' "$ERRLOG" | grep -ciE 'public\.|schema "public"' || true)"
echo "Restore errors: total=$TOTAL_ERRORS (Supabase-managed schemas expected), involving public schema=$PUBLIC_ERRORS"

FAILED=0
if [ "$PUBLIC_ERRORS" != "0" ]; then
  echo "FAIL  restore errors involving the public schema:"
  grep 'ERROR:' "$ERRLOG" | grep -iE 'public\.|schema "public"' | head -20
  FAILED=1
fi

# --- Helpers ----------------------------------------------------------------
q() { psql "$TARGET" -At -v ON_ERROR_STOP=1 -c "$1"; }
check_eq() {
  local name="$1" got="$2" want="$3"
  if [ "$got" = "$want" ]; then
    echo "PASS  $name ($got)"
  else
    echo "FAIL  $name: got '$got', expected '$want'"
    FAILED=1
  fi
}

# --- Structure, RLS, policies, grants, functions ----------------------------
check_eq "public tables" "$(q "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'")" "13"
check_eq "tables with RLS enabled" "$(q "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity")" "13"
check_eq "RLS policies" "$(q "select count(*) from pg_policies where schemaname = 'public'")" "$EXPECTED_POLICIES"
check_eq "anon can read products" "$(q "select has_table_privilege('anon','public.products','SELECT')")" "t"
check_eq "anon cannot read orders" "$(q "select has_table_privilege('anon','public.orders','SELECT')")" "f"
check_eq "authenticated can read orders" "$(q "select has_table_privilege('authenticated','public.orders','SELECT')")" "t"
check_eq "service_role can insert orders" "$(q "select has_table_privilege('service_role','public.orders','INSERT')")" "t"
check_eq "authenticated can execute has_role" "$(q "select has_function_privilege('authenticated','public.has_role(uuid,public.app_role)','EXECUTE')")" "t"
check_eq "authenticated cannot execute dashboard_summary" "$(q "select has_function_privilege('authenticated','public.dashboard_summary()','EXECUTE')")" "f"
check_eq "service_role can execute dashboard_summary" "$(q "select has_function_privilege('service_role','public.dashboard_summary()','EXECUTE')")" "t"
check_eq "anon cannot execute apply_order_effects" "$(q "select has_function_privilege('anon','public.apply_order_effects(uuid,uuid)','EXECUTE')")" "f"
check_eq "legacy grant_owner_admin removed" "$(q "select count(*) from pg_proc where proname = 'grant_owner_admin'")" "0"

if [ "$(q "select to_regclass('auth.users') is not null")" = "t" ]; then
  check_eq "auth.users triggers (post-hardening)" "$(q "select coalesce(string_agg(tgname, ',' order by tgname), '') from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal")" "on_auth_user_created_profile,on_auth_user_email_sync"
else
  echo "FAIL  auth.users was not restored from the dump"
  FAILED=1
fi
check_eq "ensure_rls event trigger present" "$(q "select count(*) from pg_event_trigger where evtname = 'ensure_rls'")" "1"

# --- Row counts: archive COPY blocks vs restored tables ---------------------
gunzip -c "$ARCHIVE" | awk '
  /^COPY public\./ { tbl = $2; sub(/^public\./, "", tbl); incopy = 1; cnt[tbl] = 0; next }
  /^\\\.$/ { incopy = 0; next }
  incopy { cnt[tbl]++ }
  END { for (t in cnt) printf "%s %d\n", t, cnt[t] }
' | sort > "$COUNTS_FILE"

while read -r table expected; do
  [ -n "$table" ] || continue
  got="$(q "select count(*) from public.\"$table\"")"
  check_eq "row count public.$table" "$got" "$expected"
done < "$COUNTS_FILE"

# --- Functional checks ------------------------------------------------------
ANON_PRODUCTS="$(psql "$TARGET" -At -q -v ON_ERROR_STOP=1 -c "begin; set local role anon; select count(*) from public.products; rollback;" 2>/dev/null | head -1)"
if [ "${ANON_PRODUCTS:-0}" -gt 0 ] 2>/dev/null; then
  echo "PASS  anon reads active products through RLS ($ANON_PRODUCTS)"
else
  echo "FAIL  anon could not read products after restore (got '$ANON_PRODUCTS')"
  FAILED=1
fi

if psql "$TARGET" -At -v ON_ERROR_STOP=1 -c "begin; set local role anon; select count(*) from public.orders; rollback;" >/dev/null 2>&1; then
  echo "FAIL  anon was able to read orders after restore"
  FAILED=1
else
  echo "PASS  anon is denied orders after restore"
fi

EXPECTED_ORDERS="$(awk '$1 == "orders" { print $2 }' "$COUNTS_FILE")"
SVC_ORDERS="$(psql "$TARGET" -At -q -v ON_ERROR_STOP=1 -c "begin; set local role service_role; select total_orders from public.dashboard_summary(); rollback;" 2>/dev/null | head -1)"
check_eq "service_role dashboard_summary() total_orders" "$SVC_ORDERS" "$EXPECTED_ORDERS"

if [ "$FAILED" = "0" ]; then
  echo "RESTORE VERIFICATION PASSED"
else
  echo "RESTORE VERIFICATION FAILED"
  exit 1
fi
