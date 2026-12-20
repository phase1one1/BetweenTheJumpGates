#!/usr/bin/env bash
# Offline tests. Creates isolated temporary fixtures and never removes them.
set -eu
source_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
fixture="$(mktemp -d)"
mirror="$fixture/mirror"
work="$fixture/project"
mkdir -p "$mirror/node-v20.0.1-linux-x64/bin" "$work/scripts" "$fixture/bin"
printf '#!/bin/sh\nprintf "v20.0.1\\n"\n' > "$mirror/node-v20.0.1-linux-x64/bin/node"
chmod +x "$mirror/node-v20.0.1-linux-x64/bin/node"
tar -cJf "$mirror/node-v20.0.1-linux-x64.tar.xz" -C "$mirror" node-v20.0.1-linux-x64
digest="$(sha256sum "$mirror/node-v20.0.1-linux-x64.tar.xz")"; digest="${digest%% *}"
printf '%s  node-v20.0.1-linux-x64.tar.xz\n' "$digest" > "$mirror/SHASUMS256.txt"
cp "$source_root/scripts/install-node-linux.sh" "$work/scripts/"
printf '20.0.1\n' > "$work/.nvmrc"
cat > "$fixture/bin/curl" <<'SH'
#!/usr/bin/env bash
set -eu
url=''; output=''
while [ "$#" -gt 0 ]; do
  case "$1" in https://nodejs.org/dist/*) url="$1" ;; -o) shift; output="$1" ;; esac
  shift
done
[ -n "$url" ] && [ -n "$output" ]
file="${url##*/}"
if [ "${FAKE_NODE_CORRUPT:-0}" = 1 ] && [ "$file" != SHASUMS256.txt ]; then
  printf 'corrupt archive' > "$output"
else
  cp "$FAKE_NODE_MIRROR/$file" "$output"
  if [ "${FAKE_NODE_DUPLICATE:-0}" = 1 ] && [ "$file" = SHASUMS256.txt ]; then
    cat "$FAKE_NODE_MIRROR/$file" >> "$output"
  fi
fi
SH
chmod +x "$fixture/bin/curl"
export FAKE_NODE_MIRROR="$mirror"
export PATH="$fixture/bin:$PATH"
bash "$work/scripts/install-node-linux.sh"
test -x "$work/.toolchain/node-v20.0.1-linux-x64/bin/node"
bash "$work/scripts/install-node-linux.sh"
printf '#!/bin/sh\nprintf "unexpected\\n"\n' > "$work/.toolchain/node-v20.0.1-linux-x64/bin/node"
before="$(sha256sum "$work/.toolchain/node-v20.0.1-linux-x64/bin/node")"
if bash "$work/scripts/install-node-linux.sh"; then printf '%s\n' 'Unexpected runtime was accepted.' >&2; exit 1; fi
after="$(sha256sum "$work/.toolchain/node-v20.0.1-linux-x64/bin/node")"
[ "$before" = "$after" ]
linked="$fixture/symlink-project"
mkdir -p "$linked/scripts" "$linked/.toolchain/node-v20.0.1-linux-x64/bin"
cp "$source_root/scripts/install-node-linux.sh" "$linked/scripts/"
printf '20.0.1\n' > "$linked/.nvmrc"
ln -s "$mirror/node-v20.0.1-linux-x64/bin/node" "$linked/.toolchain/node-v20.0.1-linux-x64/bin/node"
if bash "$linked/scripts/install-node-linux.sh"; then printf '%s\n' 'Symlinked node executable was accepted.' >&2; exit 1; fi
test -L "$linked/.toolchain/node-v20.0.1-linux-x64/bin/node"
linked_bin="$fixture/symlink-bin-project"
mkdir -p "$linked_bin/scripts" "$linked_bin/.toolchain/node-v20.0.1-linux-x64"
cp "$source_root/scripts/install-node-linux.sh" "$linked_bin/scripts/"
printf '20.0.1\n' > "$linked_bin/.nvmrc"
ln -s "$mirror/node-v20.0.1-linux-x64/bin" "$linked_bin/.toolchain/node-v20.0.1-linux-x64/bin"
if bash "$linked_bin/scripts/install-node-linux.sh"; then printf '%s\n' 'Symlinked bin directory was accepted.' >&2; exit 1; fi
test -L "$linked_bin/.toolchain/node-v20.0.1-linux-x64/bin"
multiline="$fixture/multiline-project"
mkdir -p "$multiline/scripts"
cp "$source_root/scripts/install-node-linux.sh" "$multiline/scripts/"
printf '20.0.\n1\n' > "$multiline/.nvmrc"
if bash "$multiline/scripts/install-node-linux.sh"; then printf '%s\n' 'Multiline version was accepted.' >&2; exit 1; fi
[ ! -e "$multiline/.toolchain" ]
bad="$fixture/bad-project"
mkdir -p "$bad/scripts"
cp "$source_root/scripts/install-node-linux.sh" "$bad/scripts/"
printf '20.0.1\n' > "$bad/.nvmrc"
if FAKE_NODE_CORRUPT=1 bash "$bad/scripts/install-node-linux.sh"; then printf '%s\n' 'Corrupt archive was accepted.' >&2; exit 1; fi
[ ! -e "$bad/.toolchain/node-v20.0.1-linux-x64" ]
duplicate="$fixture/duplicate-checksum-project"
mkdir -p "$duplicate/scripts"
cp "$source_root/scripts/install-node-linux.sh" "$duplicate/scripts/"
printf '20.0.1\n' > "$duplicate/.nvmrc"
if FAKE_NODE_DUPLICATE=1 bash "$duplicate/scripts/install-node-linux.sh"; then printf '%s\n' 'Duplicate checksum records were accepted.' >&2; exit 1; fi
[ ! -e "$duplicate/.toolchain/node-v20.0.1-linux-x64" ]
race="$fixture/race-project"
mkdir -p "$race/scripts"
cp "$source_root/scripts/install-node-linux.sh" "$race/scripts/"
printf '20.0.1\n' > "$race/.nvmrc"
cat > "$fixture/bin/mv" <<'SH'
#!/usr/bin/env bash
set -eu
for destination in "$@"; do :; done
mkdir -p "$destination"
printf 'preserve' > "$destination/sentinel"
exec /usr/bin/mv "$@"
SH
chmod +x "$fixture/bin/mv"
if bash "$race/scripts/install-node-linux.sh"; then printf '%s\n' 'Concurrent target was accepted.' >&2; exit 1; fi
[ "$(cat "$race/.toolchain/node-v20.0.1-linux-x64/sentinel")" = preserve ]
[ ! -e "$race/.toolchain/node-v20.0.1-linux-x64/bin/node" ]
printf 'Offline installer tests passed; temporary fixtures retained at %s\n' "$fixture"
