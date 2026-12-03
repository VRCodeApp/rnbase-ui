#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
  echo "Usage: stage.sh BARE_RN_SEED PACK_DIRECTORY NEW_APP_DIRECTORY" >&2
  exit 2
fi
seed="$(cd "$1" && pwd)"
packed="$(cd "$2" && pwd)"
fixture="$(cd "$(dirname "$0")" && pwd)"
app="$3"
mkdir "$app"

for file in package.json package-lock.json index.js app.json babel.config.js; do
  cp "$seed/$file" "$app/"
done
cp "$fixture/../../native-conformance/screen-reader-device-fixture.tsx" "$app/App.tsx"
cp "$fixture/metro.config.cjs.template" "$app/metro.config.cjs"
if [[ "$(uname -s)" == Darwin ]]; then
  cp -cR "$seed/node_modules" "$app/node_modules"
else
  cp -R "$seed/node_modules" "$app/node_modules"
fi
mkdir "$app/seed-packages"
for name in react utils; do
  mv "$app/node_modules/@rnbase-ui/$name" "$app/seed-packages/$name"
  mkdir "$app/node_modules/@rnbase-ui/$name"
  tar -xf "$packed/$name.tgz" --strip-components=1 -C "$app/node_modules/@rnbase-ui/$name"
done
shasum -a 256 "$packed/react.tgz" "$packed/utils.tgz" "$app/App.tsx" > "$app/package-sha256.txt"
