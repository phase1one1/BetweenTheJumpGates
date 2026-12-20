#!/usr/bin/env bash
# Explicit workspace-local client launcher. It does not connect by itself.
set -eu
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
runtime="$root/.toolchain/postgresql-client-17.12-linux-x64"
bin="$runtime/client/usr/lib/postgresql/17/bin"
lib="$runtime/libpq/usr/lib/x86_64-linux-gnu"
case "${1-}" in
  pg_dump|pg_restore) command_name="$1"; shift ;;
  *) printf '%s\n' 'Usage: bash scripts/db/pg-client-linux.sh pg_dump|pg_restore [arguments...]' >&2; exit 2 ;;
esac
if [ "$(uname -s)" != Linux ] || [ "$(uname -m)" != x86_64 ] || [ ! -x "$bin/$command_name" ] || [ ! -r "$lib/libpq.so.5" ] || ! command -v timeout >/dev/null 2>&1; then
  printf '%s\n' 'Workspace PostgreSQL 17.12 client or local libpq is unavailable; see docs/reviews/pg-client-local-bootstrap.md.' >&2
  exit 1
fi
timeout_bin="$(command -v timeout)"
export PATH="$bin${PATH:+:$PATH}"
export LD_LIBRARY_PATH="$lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
# Bound captured bytes and retain trailing newlines for strict line checking.
# The sentinel prevents command substitution from silently stripping them.
version="$(set +e; set -o pipefail; "$timeout_bin" 10s "$bin/$command_name" --version 2>/dev/null | head -c 1025 | tr '\000' '\001'; result=$?; printf '\034'; exit "$result")" || { printf 'Workspace %s version check failed.\n' "$command_name" >&2; exit 1; }
version="${version%$'\034'}"
version_bytes="$(printf '%s' "$version" | wc -c)"
if [ "$version_bytes" -gt 1024 ]; then printf 'Workspace %s version output too long.\n' "$command_name" >&2; exit 1; fi
case "$version" in *$'\001'*) printf 'Workspace %s returned invalid version bytes.\n' "$command_name" >&2; exit 1 ;; esac
case "$version" in *$'\n') version="${version%$'\n'}" ;; esac
case "$version" in
  *$'\n'*) printf 'Workspace %s returned a multiline version.\n' "$command_name" >&2; exit 1 ;;
  "$command_name (PostgreSQL) 17.12"|"$command_name (PostgreSQL) 17.12 "*) ;;
  *) printf 'Workspace %s version mismatch.\n' "$command_name" >&2; exit 1 ;;
esac
exec "$bin/$command_name" "$@"
