#!/usr/bin/env bash
# Workspace-local Linux x64 Node installation. Never replaces an existing runtime.
set -eu
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
if [ "$(uname -s)" != Linux ] || [ "$(uname -m)" != x86_64 ]; then
  printf '%s\n' 'This installer supports Linux x64 only.' >&2; exit 1
fi
for tool in curl sha256sum tar xz awk mktemp realpath; do
  if ! command -v "$tool" >/dev/null 2>&1; then printf 'Missing required tool: %s\n' "$tool" >&2; exit 1; fi
done
mapfile -t version_lines < "$root/.nvmrc"
if [ "${#version_lines[@]}" -ne 1 ]; then printf '%s\n' '.nvmrc must contain exactly one version line.' >&2; exit 1; fi
version="${version_lines[0]%$'\r'}"
case "$version" in *[!0-9.]*|'') printf '%s\n' 'Invalid .nvmrc version.' >&2; exit 1 ;; esac
if ! printf '%s\n' "$version" | awk '/^[0-9]+\.[0-9]+\.[0-9]+$/ { ok=1 } END { exit !ok }'; then
  printf '%s\n' '.nvmrc must contain an exact Node version.' >&2; exit 1
fi
runtime="node-v${version}-linux-x64"
archive="${runtime}.tar.xz"
toolchain="$root/.toolchain"
if [ -L "$toolchain" ]; then printf '%s\n' 'Refusing symlinked .toolchain.' >&2; exit 1; fi
mkdir -p -- "$toolchain"
toolchain="$(cd -- "$toolchain" && pwd -P)"
case "$toolchain/" in "$root"/*) ;; *) printf '%s\n' 'Toolchain resolves outside the workspace.' >&2; exit 1 ;; esac
target="$toolchain/$runtime"
stage="$(mktemp -d "$toolchain/.node-install-XXXXXXXX")"
printf 'Downloading official Node %s release into %s\n' "$version" "$stage"
base="https://nodejs.org/dist/v${version}"
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --tlsv1.2 --retry 2 "$base/SHASUMS256.txt" -o "$stage/SHASUMS256.txt"
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --tlsv1.2 --retry 2 "$base/$archive" -o "$stage/$archive"
expected="$(awk -v file="$archive" '$2 == file { print $1 }' "$stage/SHASUMS256.txt")"
if ! printf '%s\n' "$expected" | awk '/^[0-9a-f]{64}$/ { n++ } END { exit n != 1 }'; then
  # Some awk implementations do not support interval expressions; validate below instead.
  if [ "${#expected}" -ne 64 ] || printf '%s' "$expected" | grep -q '[^0-9a-f]'; then
    printf '%s\n' 'Missing or ambiguous official archive checksum.' >&2; exit 1
  fi
fi
actual="$(sha256sum "$stage/$archive")"; actual="${actual%% *}"
if [ "$actual" != "$expected" ]; then printf '%s\n' 'Node archive checksum mismatch; no runtime installed.' >&2; exit 1; fi
tar -xJf "$stage/$archive" -C "$stage"
verified="$stage/$runtime/bin/node"
if [ ! -x "$verified" ] || [ "$("$verified" --version)" != "v$version" ]; then
  printf '%s\n' 'Verified archive did not contain the expected Node executable.' >&2; exit 1
fi
if [ -e "$target" ] || [ -L "$target" ]; then
  if [ -L "$target" ] || [ -L "$target/bin" ] || [ -L "$target/bin/node" ] || [ ! -x "$target/bin/node" ]; then
    printf '%s\n' 'Existing runtime is unexpected or symlinked; it was not modified.' >&2; exit 1
  fi
  installed="$(sha256sum "$target/bin/node")"; installed="${installed%% *}"
  reference="$(sha256sum "$verified")"; reference="${reference%% *}"
  if [ "$installed" != "$reference" ] || [ "$("$target/bin/node" --version)" != "v$version" ]; then
    printf '%s\n' 'Existing runtime does not match the official binary; it was not modified.' >&2; exit 1
  fi
  printf 'Existing workspace Node binary matches the official release: %s\n' "$target/bin/node"
else
  # Both verified paths resolve under the workspace-local .toolchain directory.
  case "$(realpath "$stage/$runtime")/" in "$toolchain"/*) ;; *) printf '%s\n' 'Unexpected staged path.' >&2; exit 1 ;; esac
  case "$(realpath -m "$target")/" in "$toolchain"/*) ;; *) printf '%s\n' 'Unexpected target path.' >&2; exit 1 ;; esac
  mv -T -n -- "$stage/$runtime" "$target"
  if [ -e "$stage/$runtime" ]; then printf '%s\n' 'Target appeared concurrently; no runtime replaced.' >&2; exit 1; fi
  printf 'Installed workspace Node: %s\n' "$target/bin/node"
fi
printf 'Archive SHA-256 verified against official SHASUMS256.txt. Staging files retained at %s.\n' "$stage"
printf '%s\n' 'No global packages, shell profiles, services or existing runtime were modified.'
