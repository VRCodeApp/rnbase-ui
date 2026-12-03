#!/usr/bin/env bash
set -euo pipefail

fixture=$(cd "$(dirname "$0")" && pwd)
repo=$(git -C "$fixture" rev-parse --show-toplevel)
app=${1:?Usage: bash stage.sh /path/to/new-app-directory [fixture.jsx]}
source=${2:-"$fixture/../../native-conformance/collection-device-fixture.jsx"}
source=$(cd "$(dirname "$source")" && pwd)/$(basename "$source")
if [[ ! -f "$source" ]]; then
  echo "Fixture not found: $source" >&2
  exit 1
fi

for package in react utils; do
  if [[ ! -d "$repo/npm/@rnbase-ui/$package/dist/native" ]]; then
    echo "Build the public packages in $repo with vp run build:rn first." >&2
    exit 1
  fi
done

mkdir "$app"
cd "$app"
git -C "$repo" rev-parse HEAD > source-commit.txt
git -C "$repo/repos/com/github/mui/base-ui" rev-parse HEAD > upstream-commit.txt
for package in react utils; do
  pnpm -C "$repo/npm/@rnbase-ui/$package" --silent pack --ignore-scripts --pack-destination "$PWD"
done
shasum -a 256 rnbase-ui-*.tgz > package-sha256.txt

template=$(npm pack --silent @react-native-community/template@0.88.1)
tar -xzf "$template" --strip-components=2 \
  package/template/{android,ios,Gemfile,index.js,app.json,babel.config.js}
mv ios/_xcode.env ios/.xcode.env
cp "$fixture/metro.config.cjs.template" metro.config.js
cp "$fixture/package.template.json" package.json
cp "$source" App.jsx
shasum -a 256 App.jsx > fixture-sha256.txt
npm install --no-audit --no-fund
