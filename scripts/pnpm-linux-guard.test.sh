#!/usr/bin/env bash
# Offline wrapper tests; all writes are confined to a retained temporary fixture.
set -eu
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
fixture="$(mktemp -d)"
mkdir -p "$fixture/scripts" "$fixture/.toolchain/node-v24.14.0-linux-x64/bin"
cp "$root/scripts/pnpm-linux.sh" "$fixture/scripts/"
printf '24.14.0\n' > "$fixture/.nvmrc"
printf 'placeholder\n' > "$fixture/scripts/check-install.mjs"
cat > "$fixture/.toolchain/node-v24.14.0-linux-x64/bin/node" <<'SH'
#!/usr/bin/env bash
printf 'check\n' >> "$B5_WRAPPER_TEST_LOG"
[ "${B5_WRAPPER_TEST_PASS:-0}" = 1 ]
SH
cat > "$fixture/.toolchain/node-v24.14.0-linux-x64/bin/corepack" <<'SH'
#!/usr/bin/env bash
printf 'corepack %s\n' "$*" >> "$B5_WRAPPER_TEST_LOG"
SH
chmod +x "$fixture/.toolchain/node-v24.14.0-linux-x64/bin/node" "$fixture/.toolchain/node-v24.14.0-linux-x64/bin/corepack"
export B5_WRAPPER_TEST_LOG="$fixture/log"
for name in setup:dev doctor check:install; do
  B5_WRAPPER_TEST_PASS=0 bash "$fixture/scripts/pnpm-linux.sh" "$name"
  B5_WRAPPER_TEST_PASS=0 bash "$fixture/scripts/pnpm-linux.sh" run "$name"
done
if grep -q '^check$' "$B5_WRAPPER_TEST_LOG"; then printf '%s\n' 'Bootstrap unexpectedly required a completed install.' >&2; exit 1; fi
before="$(wc -l < "$B5_WRAPPER_TEST_LOG")"
if B5_WRAPPER_TEST_PASS=0 bash "$fixture/scripts/pnpm-linux.sh" spike:server; then printf '%s\n' 'Stale install was accepted.' >&2; exit 1; fi
after="$(wc -l < "$B5_WRAPPER_TEST_LOG")"
[ "$after" -eq "$((before + 1))" ]
if B5_WRAPPER_TEST_PASS=0 bash "$fixture/scripts/pnpm-linux.sh" run test; then printf '%s\n' 'Stale test was accepted.' >&2; exit 1; fi
B5_WRAPPER_TEST_PASS=1 bash "$fixture/scripts/pnpm-linux.sh" test
tail -n 2 "$B5_WRAPPER_TEST_LOG" | grep -q '^corepack pnpm test$'
before="$(wc -l < "$B5_WRAPPER_TEST_LOG")"
printf '24.15.0\n' > "$fixture/.nvmrc"
if B5_WRAPPER_TEST_PASS=1 bash "$fixture/scripts/pnpm-linux.sh" setup:dev; then printf '%s\n' 'Mismatched Node pin was accepted.' >&2; exit 1; fi
after="$(wc -l < "$B5_WRAPPER_TEST_LOG")"
[ "$before" -eq "$after" ]
printf '24.14.0\n\n' > "$fixture/.nvmrc"
if B5_WRAPPER_TEST_PASS=1 bash "$fixture/scripts/pnpm-linux.sh" doctor; then printf '%s\n' 'Multiline Node pin was accepted.' >&2; exit 1; fi
[ "$before" -eq "$(wc -l < "$B5_WRAPPER_TEST_LOG")" ]
printf 'Wrapper guard tests passed; fixtures retained at %s\n' "$fixture"
