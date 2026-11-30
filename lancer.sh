#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' 'Node.js 24 LTS est requis : https://nodejs.org/' >&2
  exit 1
fi
exec node scripts/launch.mjs "$@"
