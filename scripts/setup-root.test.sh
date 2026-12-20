#!/usr/bin/env bash
# Real frozen-install regression in fresh temporary workspaces. Retains fixtures.
set -eu
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
node_root="$root/.toolchain/node-v24.14.0-linux-x64"
if [ "$(uname -s)" != Linux ] || [ "$(uname -m)" != x86_64 ] || [ ! -x "$node_root/bin/node" ]; then
  printf '%s\n' 'This integration test needs the workspace-local Linux x64 Node 24.14.0.' >&2; exit 1
fi
fixture="$(mktemp -d)"
make_fixture() {
  dir="$1"
  mkdir -p "$dir/scripts" "$dir/.toolchain"
  cp "$root/scripts/setup.mjs" "$root/scripts/install-state.mjs" "$root/scripts/check-install.mjs" "$root/scripts/pnpm-linux.sh" "$dir/scripts/"
  cp "$root/.nvmrc" "$root/.env.example" "$root/package.json" "$root/pnpm-lock.yaml" "$root/pnpm-workspace.yaml" "$dir/"
  ln -s "$node_root" "$dir/.toolchain/node-v24.14.0-linux-x64"
}
make_fixture "$fixture/fresh"
bash "$fixture/fresh/scripts/pnpm-linux.sh" setup:dev
"$node_root/bin/node" "$fixture/fresh/scripts/check-install.mjs"
printf 'CONFIG=keep-local-value\n' > "$fixture/fresh/.env"
bash "$fixture/fresh/scripts/pnpm-linux.sh" setup:dev
"$node_root/bin/node" "$fixture/fresh/scripts/check-install.mjs"
[ "$(cat "$fixture/fresh/.env")" = 'CONFIG=keep-local-value' ]
"$node_root/bin/node" -e 'const fs=require("node:fs");const m=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));if(m.node!=="24.14.0"||m.markerVersion!==2||m.platform!==process.platform||m.arch!==process.arch||m.modulesAbi!==process.versions.modules)process.exit(1)' "$fixture/fresh/node_modules/.b5-install-platform"

make_fixture "$fixture/unmarked"
mkdir "$fixture/unmarked/node_modules"
printf 'preserve' > "$fixture/unmarked/node_modules/keep.txt"
if bash "$fixture/unmarked/scripts/pnpm-linux.sh" setup:dev; then
  printf '%s\n' 'Unexpectedly accepted an unmarked installation.' >&2; exit 1
fi
[ "$(cat "$fixture/unmarked/node_modules/keep.txt")" = preserve ]
[ ! -e "$fixture/unmarked/node_modules/.pnpm" ]
printf 'Root setup fresh/repeat/refusal regression passed; fixtures retained at %s\n' "$fixture"
