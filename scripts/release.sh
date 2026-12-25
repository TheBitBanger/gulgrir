#!/usr/bin/env bash
# Checks the release compose.yml names and prints its notes from CHANGELOG.md, or, with
# "version" as argument, its version. Reports every problem and exits non-zero otherwise.
set -euo pipefail
cd "$(dirname "$0")/.."

want=${1:-notes}
if [[ $want != notes && $want != version ]]; then
  echo "Usage: scripts/release.sh [version]" >&2
  exit 2
fi

problems=()
version=$(sed -n 's|^ *image: ghcr\.io/thebitbanger/gulgrir:||p' compose.yml)
# Tags before r1 (v0.x) used another scheme and are ignored.
last=$(git tag --list | sed -n 's/^[rv]\([1-9][0-9]*\)$/\1/p' | sort -n | tail -1)
next=v$((${last:-0} + 1))

if [[ ! $version =~ ^v[1-9][0-9]*$ ]]; then
  problems+=("compose.yml names \"$version\", which is not a version like $next.")
elif [ -n "$(git tag --list "$version")" ]; then
  problems+=("$version is already released. The next release is $next.")
elif [ "$version" != "$next" ]; then
  problems+=("compose.yml names $version, but the next release is $next.")
fi

notes=$(awk -v heading="## $version" '/^## / { on = $0 == heading; next } on' CHANGELOG.md | sed '/./,$!d')
if ! grep -qxF "## $version" CHANGELOG.md; then
  problems+=("CHANGELOG.md has no section \"## $version\".")
elif ! grep -qE '^[^#]*[^#[:space:]]' <<<"$notes"; then
  problems+=("CHANGELOG.md has no notes under \"## $version\".")
fi

if [ ${#problems[@]} -gt 0 ]; then
  printf '%s\n' "${problems[@]}" >&2
  exit 1
fi
printf '%s\n' "${!want}"
