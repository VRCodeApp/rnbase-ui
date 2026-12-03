#!/usr/bin/env bash
set -euo pipefail

fixture=$(cd "$(dirname "$0")" && pwd)
repo=$(git -C "$fixture" rev-parse --show-toplevel)
app=${1:?Usage: bash stage.sh /path/to/new-app [built-checkout [existing-collection-app]]}
build=${2:-$repo}
build=$(cd "$build" && pwd)
seed=${3:-}

for package in react utils; do
  if [[ ! -d "$build/npm/@rnbase-ui/$package/dist/native" ]]; then
    echo "Build the public packages in $build with vp run build:rn first." >&2
    exit 1
  fi
done

mkdir "$app"
app=$(cd "$app" && pwd)
if [[ -n "$seed" ]]; then
  # Reuse the existing dependencies in a separate scratch app.
  cp -cR "$seed/." "$app"
  seed_packages=$(mktemp -d "${TMPDIR:-/tmp}/rnbase-anchor-packages.XXXXXX")
  trap 'rm -rf "$seed_packages"' EXIT
  mv "$app/node_modules/@rnbase-ui" "$seed_packages/packages"
  mkdir "$app/node_modules/@rnbase-ui"
else
  cp "$fixture/../collections/package.template.json" "$app/package.json"
  (
    cd "$app"
    template=$(npm pack --silent @react-native-community/template@0.88.1)
    tar -xzf "$template" --strip-components=2 \
      package/template/{ios,Gemfile,index.js,app.json,babel.config.js}
    mv ios/_xcode.env ios/.xcode.env
  )
fi

cd "$app"
git -C "$build" rev-parse HEAD > source-commit.txt
for package in react utils; do
  pnpm -C "$build/npm/@rnbase-ui/$package" --silent pack --ignore-scripts --pack-destination "$app"
  if [[ -n "$seed" ]]; then
    target="$app/node_modules/@rnbase-ui/$package"
    mkdir "$target"
    tar -xzf "rnbase-ui-$package-0.1.0.tgz" --strip-components=1 -C "$target"
    node -e 'const assert = require("node:assert/strict");
      const [original, replacement] = process.argv.slice(1).map(require);
      assert.deepEqual(original.dependencies, replacement.dependencies);
      assert.deepEqual(original.peerDependencies, replacement.peerDependencies);' \
      "$seed_packages/packages/$package/package.json" "$target/package.json"
  fi
done
shasum -a 256 rnbase-ui-*.tgz > package-sha256.txt
if [[ -z "$seed" ]]; then
  npm install --no-audit --no-fund
fi
for package in react utils; do
  diff -qr "$build/npm/@rnbase-ui/$package/dist/native" \
    "$app/node_modules/@rnbase-ui/$package/dist/native"
done
cp "$fixture/../../native-conformance/anchor-device-fixture.jsx" App.jsx
cp "$fixture/metro.config.cjs.template" metro.config.js
: > resolution.ndjson
