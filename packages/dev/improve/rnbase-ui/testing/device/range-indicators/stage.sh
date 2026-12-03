#!/usr/bin/env bash
set -euo pipefail

fixture=$(cd "$(dirname "$0")" && pwd)
app=${1:?Usage: stage.sh new-app retained-app-staging tarball-directory source-commit}
seed=$(cd "${2:?Provide the compatible RN debug app staging directory}" && pwd)
archives=$(cd "${3:?Provide the directory containing both packed packages}" && pwd)
commit=${4:?Provide the source commit used to build these packages}

mkdir -p "$(dirname "$app")"
mkdir "$app"
cp -cR "$seed/." "$app"
app=$(cd "$app" && pwd)
temp=$(mktemp -d "${TMPDIR:-/tmp}/rnbase-range-packages.XXXXXX")
trap 'rm -rf "$temp"' EXIT
mv "$app/node_modules/@rnbase-ui" "$temp/packages"
mkdir "$app/node_modules/@rnbase-ui"
for package in react utils; do
  target="$app/node_modules/@rnbase-ui/$package"
  archive="rnbase-ui-$package-0.1.0.tgz"
  mkdir "$target"
  cp "$archives/$archive" "$app/$archive"
  tar -xzf "$app/$archive" --strip-components=1 -C "$target"
  node -e 'const assert = require("node:assert/strict");
    const [original, replacement] = process.argv.slice(1).map(require);
    assert.deepEqual(original.dependencies, replacement.dependencies);
    assert.deepEqual(original.peerDependencies, replacement.peerDependencies);' \
    "$temp/packages/$package/package.json" "$target/package.json"
done

cp "$fixture/App.jsx.template" "$app/App.jsx"
cp "$fixture/../anchor/metro.config.cjs.template" "$app/metro.config.js"
cd "$app"
printf '%s\n' "$commit" > source-commit.txt
shasum -a 256 rnbase-ui-*.tgz > package-sha256.txt
: > resolution.ndjson
