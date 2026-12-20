#!/usr/bin/env bash
# Offline launcher fixture only; no PostgreSQL process or connection is used.
set -eu
source_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
fixture="$(mktemp -d)/fixture with spaces"
mkdir -p "$fixture/scripts/db" "$fixture/.toolchain/postgresql-client-17.12-linux-x64/client/usr/lib/postgresql/17/bin" "$fixture/.toolchain/postgresql-client-17.12-linux-x64/libpq/usr/lib/x86_64-linux-gnu"
cp "$source_root/scripts/db/pg-client-linux.sh" "$fixture/scripts/db/"
bin="$fixture/.toolchain/postgresql-client-17.12-linux-x64/client/usr/lib/postgresql/17/bin"
lib="$fixture/.toolchain/postgresql-client-17.12-linux-x64/libpq/usr/lib/x86_64-linux-gnu"
printf 'fixture\n' > "$lib/libpq.so.5"
for name in pg_dump pg_restore; do
  cat > "$bin/$name" <<'SH'
#!/usr/bin/env bash
if [ "$#" -eq 1 ] && [ "$1" = --version ]; then
  name="${0##*/}"
  if [ "${B5_FAKE_NUL_VERSION-}" = 1 ]; then printf '%s\0%s\n' "$name (PostgreSQL) 17.12" ' (fixture)'; exit 0; fi
  printf '%s\n' "${B5_FAKE_TOOL_VERSION:-$name (PostgreSQL) 17.12 (fixture)}"
  exit 0
fi
printf 'started\n' >> "$B5_LAUNCH_TEST_STARTS"
printf '%s\n' "$PATH" "$LD_LIBRARY_PATH" "$#" "$@" > "$B5_LAUNCH_TEST_LOG"
printf '%s\0' "$@" > "$B5_LAUNCH_TEST_ARGS"
SH
  chmod +x "$bin/$name"
done
export B5_LAUNCH_TEST_LOG="$fixture/invocation.log"
export B5_LAUNCH_TEST_STARTS="$fixture/starts.log"
export B5_LAUNCH_TEST_ARGS="$fixture/arguments.bin"
for name in pg_dump pg_restore; do
  LD_LIBRARY_PATH='/existing libs' bash "$fixture/scripts/db/pg-client-linux.sh" "$name" --fixture 'argument with spaces'
  mapfile -t observed < "$B5_LAUNCH_TEST_LOG"
  case "${observed[0]}" in "$bin:"*) ;; *) printf '%s\n' 'Wrong PATH prefix.' >&2; exit 1 ;; esac
  [ "${observed[1]}" = "$lib:/existing libs" ]
  [ "${observed[2]}" = 2 ] && [ "${observed[3]}" = --fixture ] && [ "${observed[4]}" = 'argument with spaces' ]
done
env -u LD_LIBRARY_PATH bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump --fixture
mapfile -t observed < "$B5_LAUNCH_TEST_LOG"
[ "${observed[1]}" = "$lib" ]
bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump '' $'line one\nline two' '$(not a command)' '--looks-like-an-option'
mapfile -d '' -t arguments < "$B5_LAUNCH_TEST_ARGS"
[ "${#arguments[@]}" = 4 ] && [ "${arguments[0]}" = '' ] && [ "${arguments[1]}" = $'line one\nline two' ] && [ "${arguments[2]}" = '$(not a command)' ] && [ "${arguments[3]}" = '--looks-like-an-option' ]
before="$(wc -l < "$B5_LAUNCH_TEST_STARTS")"
if B5_FAKE_TOOL_VERSION='pg_dump (PostgreSQL) 17.120' bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump --fixture; then printf '%s\n' 'Wrong pg_dump version accepted.' >&2; exit 1; fi
if B5_FAKE_TOOL_VERSION='pg_restore (PostgreSQL) 16.12' bash "$fixture/scripts/db/pg-client-linux.sh" pg_restore --fixture; then printf '%s\n' 'Wrong pg_restore version accepted.' >&2; exit 1; fi
if B5_FAKE_TOOL_VERSION=$'pg_dump (PostgreSQL) 17.12\nunexpected' bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump --fixture; then printf '%s\n' 'Multiline version accepted.' >&2; exit 1; fi
if B5_FAKE_TOOL_VERSION=$'pg_dump (PostgreSQL) 17.12\n' bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump --fixture; then printf '%s\n' 'Trailing extra version line accepted.' >&2; exit 1; fi
if B5_FAKE_NUL_VERSION=1 bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump --fixture; then printf '%s\n' 'NUL in version accepted.' >&2; exit 1; fi
printf -v long_suffix '%1100s' ''
if B5_FAKE_TOOL_VERSION="pg_dump (PostgreSQL) 17.12 $long_suffix" bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump --fixture; then printf '%s\n' 'Oversized version accepted.' >&2; exit 1; fi
if bash "$fixture/scripts/db/pg-client-linux.sh" unknown; then printf '%s\n' 'Unknown command accepted.' >&2; exit 1; fi
if bash "$fixture/scripts/db/pg-client-linux.sh"; then printf '%s\n' 'Missing command accepted.' >&2; exit 1; fi
[ "$before" = "$(wc -l < "$B5_LAUNCH_TEST_STARTS")" ]
mv "$lib/libpq.so.5" "$lib/retained-libpq-fixture"
if bash "$fixture/scripts/db/pg-client-linux.sh" pg_dump --version; then printf '%s\n' 'Missing local libpq accepted.' >&2; exit 1; fi
[ "$before" = "$(wc -l < "$B5_LAUNCH_TEST_STARTS")" ]
printf 'Offline PostgreSQL launcher tests passed; fixture retained at %s\n' "$fixture"
