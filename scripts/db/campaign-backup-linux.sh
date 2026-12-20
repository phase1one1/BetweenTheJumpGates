#!/usr/bin/env bash
# Explicit opt-in launcher for the development backup prototype.
set -eu
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
if [ "$#" -ne 0 ]; then
  printf '%s\n' 'Usage: bash scripts/db/campaign-backup-linux.sh' >&2
  exit 2
fi
runtime="$root/.toolchain/postgresql-client-17.12-linux-x64"
bin="$runtime/client/usr/lib/postgresql/17/bin"
lib="$runtime/libpq/usr/lib/x86_64-linux-gnu"
node="$root/.toolchain/node-v24.14.0-linux-x64/bin/node"
if [ "$(uname -s)" != Linux ] || [ "$(uname -m)" != x86_64 ] || [ ! -x "$node" ] || [ ! -x "$bin/pg_dump" ] || [ ! -x "$bin/pg_restore" ] || [ ! -r "$lib/libpq.so.5" ] || ! command -v timeout >/dev/null 2>&1; then
  printf '%s\n' 'Workspace Node or PostgreSQL client is unavailable; see docs/reviews/pg-client-local-bootstrap.md.' >&2
  exit 1
fi
timeout_bin="$(command -v timeout)"
export PATH="$bin${PATH:+:$PATH}"
export LD_LIBRARY_PATH="$lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
probe_version() {
  # Preserve trailing newlines, reject NUL and bound captured output as well as time.
  probe_output="$(set +e; set -o pipefail; "$timeout_bin" 10s "$1" --version 2>/dev/null | head -c 1025 | tr '\000' '\001'; result=$?; printf '\034'; exit "$result")" || return 1
  probe_output="${probe_output%$'\034'}"
  local probe_bytes
  probe_bytes="$(printf '%s' "$probe_output" | wc -c)"
  [ "$probe_bytes" -le 1024 ] || return 1
  case "$probe_output" in *$'\001'*) return 1 ;; esac
  case "$probe_output" in *$'\n') probe_output="${probe_output%$'\n'}" ;; esac
  case "$probe_output" in *$'\n'*) return 1 ;; esac
}
probe_version "$node" || { printf '%s\n' 'Workspace Node version check failed.' >&2; exit 1; }
node_version="$probe_output"
[ "$node_version" = 'v24.14.0' ] || { printf '%s\n' 'Workspace Node version mismatch.' >&2; exit 1; }
for name in pg_dump pg_restore; do
  probe_version "$bin/$name" || { printf 'Workspace %s version check failed.\n' "$name" >&2; exit 1; }
  version="$probe_output"
  case "$version" in
    "$name (PostgreSQL) 17.12"|"$name (PostgreSQL) 17.12 "*) ;;
    *) printf 'Workspace %s version mismatch.\n' "$name" >&2; exit 1 ;;
  esac
done
exec "$node" "$root/scripts/db/backup.mjs"
