#!/usr/bin/env bash
# Run the pinned pnpm under the workspace-local Linux Node. No system-wide changes.
set -eu
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
if [ ! -f "$root/.nvmrc" ]; then
  printf '%s\n' 'Missing .nvmrc; workspace Node pin cannot be verified.' >&2
  exit 1
fi
mapfile -t node_pin < "$root/.nvmrc"
if [ "${#node_pin[@]}" -ne 1 ] || [ "${node_pin[0]%$'\r'}" != '24.14.0' ]; then
  printf '%s\n' 'Workspace Node wrapper and .nvmrc disagree; update the wrapper for the reviewed pin.' >&2
  exit 1
fi
node_bin="$root/.toolchain/node-v24.14.0-linux-x64/bin"
if [ "$(uname -s)" != Linux ] || [ "$(uname -m)" != x86_64 ] || [ ! -x "$node_bin/node" ]; then
  printf '%s\n' 'Workspace Node 24.14.0 Linux x64 is unavailable; see docs/adr/toolchain.md.' >&2
  exit 1
fi
export PATH="$node_bin:$PATH"
cd "$root"
# Setup and diagnostics must remain available before an installation exists.
# Every other wrapper command is gated; direct pnpm/node calls are outside this guard.
case "${1-}" in
  setup:dev|doctor|check:install|--version|-v|--help|-h) ;;
  run)
    case "${2-}" in
      setup:dev|doctor|check:install) ;;
      *) "$node_bin/node" "$root/scripts/check-install.mjs" ;;
    esac
    ;;
  *) "$node_bin/node" "$root/scripts/check-install.mjs" ;;
esac
exec corepack pnpm "$@"
