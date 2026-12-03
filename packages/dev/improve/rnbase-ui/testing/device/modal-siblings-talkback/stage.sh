#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
  echo "Usage: stage.sh BARE_RN_SEED PACK_DIRECTORY NEW_APP_DIRECTORY" >&2
  exit 2
fi

fixture="$(cd "$(dirname "$0")" && pwd)"
packed="$(cd "$2" && pwd)"
app="$3"
bash "$fixture/../screen-reader/stage.sh" "$1" "$packed" "$app"
cp "$fixture/App.tsx.txt" "$app/App.tsx"
shasum -a 256 "$packed/react.tgz" "$packed/utils.tgz" "$app/App.tsx" > "$app/package-sha256.txt"
