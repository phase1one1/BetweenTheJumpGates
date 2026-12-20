#!/usr/bin/env bash
# Isolated fake-command checks only; no real backup or database access.
set -eu
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
fixture="$(mktemp -d)/backup fixture with spaces"
mkdir -p "$fixture/scripts/db" "$fixture/.toolchain/node-v24.14.0-linux-x64/bin" "$fixture/.toolchain/postgresql-client-17.12-linux-x64/client/usr/lib/postgresql/17/bin" "$fixture/.toolchain/postgresql-client-17.12-linux-x64/libpq/usr/lib/x86_64-linux-gnu"
cp "$root/scripts/db/campaign-backup-linux.sh" "$fixture/scripts/db/"
printf 'fixture only\n' > "$fixture/scripts/db/backup.mjs"
node="$fixture/.toolchain/node-v24.14.0-linux-x64/bin/node"
bin="$fixture/.toolchain/postgresql-client-17.12-linux-x64/client/usr/lib/postgresql/17/bin"
lib="$fixture/.toolchain/postgresql-client-17.12-linux-x64/libpq/usr/lib/x86_64-linux-gnu"
cat > "$node" <<'SH'
#!/usr/bin/env bash
if [ "${1-}" = --version ]; then
  if [ "${B5_FAKE_NUL_TOOL-}" = node ]; then printf 'v24.14.0\0\n'; exit 0; fi
  printf '%s\n' "${B5_FAKE_NODE_VERSION:-v24.14.0}"; exit 0
fi
printf 'started\n' >> "$B5_BACKUP_WRAPPER_TEST_STARTS"
printf '%s\n' "$PATH" "$LD_LIBRARY_PATH" "$#" "$@" > "$B5_BACKUP_WRAPPER_TEST_LOG"
SH
chmod +x "$node"
cat > "$bin/pg_dump" <<'SH'
#!/usr/bin/env bash
if [ "${B5_FAKE_NUL_TOOL-}" = dump ]; then printf 'pg_dump (PostgreSQL) 17.12\0 (fixture)\n'; exit 0; fi
printf '%s\n' "${B5_FAKE_DUMP_VERSION:-pg_dump (PostgreSQL) 17.12 (fixture)}"
SH
cat > "$bin/pg_restore" <<'SH'
#!/usr/bin/env bash
if [ "${B5_FAKE_NUL_TOOL-}" = restore ]; then printf 'pg_restore (PostgreSQL) 17.12\0 (fixture)\n'; exit 0; fi
printf '%s\n' "${B5_FAKE_RESTORE_VERSION:-pg_restore (PostgreSQL) 17.12 (fixture)}"
SH
chmod +x "$bin/pg_dump" "$bin/pg_restore"
printf 'fixture\n' > "$lib/libpq.so.5"
export B5_BACKUP_WRAPPER_TEST_LOG="$fixture/invocation.log"
export B5_BACKUP_WRAPPER_TEST_STARTS="$fixture/starts.log"
LD_LIBRARY_PATH='/existing libs' bash "$fixture/scripts/db/campaign-backup-linux.sh"
mapfile -t observed < "$B5_BACKUP_WRAPPER_TEST_LOG"
case "${observed[0]}" in "$bin:"*) ;; *) printf '%s\n' 'Wrong PATH prefix.' >&2; exit 1 ;; esac
[ "${observed[1]}" = "$lib:/existing libs" ] && [ "${observed[2]}" = 1 ] && [ "${observed[3]}" = "$fixture/scripts/db/backup.mjs" ]
env -u LD_LIBRARY_PATH bash "$fixture/scripts/db/campaign-backup-linux.sh"
mapfile -t observed < "$B5_BACKUP_WRAPPER_TEST_LOG"
[ "${observed[1]}" = "$lib" ]
before="$(wc -l < "$B5_BACKUP_WRAPPER_TEST_STARTS")"
if bash "$fixture/scripts/db/campaign-backup-linux.sh" --unexpected; then printf '%s\n' 'Unexpected argument accepted.' >&2; exit 1; fi
if B5_FAKE_NODE_VERSION=v24.14.1 bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Wrong Node version accepted.' >&2; exit 1; fi
if B5_FAKE_DUMP_VERSION='pg_dump (PostgreSQL) 17.120' bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Wrong pg_dump version accepted.' >&2; exit 1; fi
if B5_FAKE_RESTORE_VERSION='pg_restore (PostgreSQL) 16.12' bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Wrong pg_restore version accepted.' >&2; exit 1; fi
if B5_FAKE_DUMP_VERSION=$'pg_dump (PostgreSQL) 17.12\nunexpected' bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Multiline version accepted.' >&2; exit 1; fi
if B5_FAKE_NODE_VERSION=$'v24.14.0\n' bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Extra Node version line accepted.' >&2; exit 1; fi
if B5_FAKE_DUMP_VERSION=$'pg_dump (PostgreSQL) 17.12\n' bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Extra dump version line accepted.' >&2; exit 1; fi
if B5_FAKE_RESTORE_VERSION=$'pg_restore (PostgreSQL) 17.12\n' bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Extra restore version line accepted.' >&2; exit 1; fi
for bad_tool in node dump restore; do
  if B5_FAKE_NUL_TOOL="$bad_tool" bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf 'NUL in %s version accepted.\n' "$bad_tool" >&2; exit 1; fi
done
printf -v long_suffix '%1100s' ''
if B5_FAKE_NODE_VERSION="v24.14.0 $long_suffix" bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Oversized Node version accepted.' >&2; exit 1; fi
if B5_FAKE_DUMP_VERSION="pg_dump (PostgreSQL) 17.12 $long_suffix" bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Oversized dump version accepted.' >&2; exit 1; fi
if B5_FAKE_RESTORE_VERSION="pg_restore (PostgreSQL) 17.12 $long_suffix" bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Oversized restore version accepted.' >&2; exit 1; fi
mv "$bin/pg_restore" "$bin/retained-pg-restore-fixture"
if bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Missing pg_restore accepted.' >&2; exit 1; fi
mv "$bin/retained-pg-restore-fixture" "$bin/pg_restore"
mv "$node" "$fixture/.toolchain/node-v24.14.0-linux-x64/bin/retained-node-fixture"
if bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Missing workspace Node accepted.' >&2; exit 1; fi
mv "$fixture/.toolchain/node-v24.14.0-linux-x64/bin/retained-node-fixture" "$node"
mv "$lib/libpq.so.5" "$lib/retained-libpq-fixture"
if bash "$fixture/scripts/db/campaign-backup-linux.sh"; then printf '%s\n' 'Missing workspace libpq accepted.' >&2; exit 1; fi
[ "$before" = "$(wc -l < "$B5_BACKUP_WRAPPER_TEST_STARTS")" ]
printf 'Offline backup launcher tests passed; fixture retained at %s\n' "$fixture"
