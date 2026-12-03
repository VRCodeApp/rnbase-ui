#!/usr/bin/env bash
set -euo pipefail

retained=${1:?Usage: stage.sh retained-app react-archive utils-archive source-revision new-app}
react_archive=${2:?Supply the packed React archive}
utils_archive=${3:?Supply the packed Utils archive}
revision=${4:?Supply the verified source revision}
app=${5:?Supply a new staging directory}
fixture=$(cd "$(dirname "$0")" && pwd)

node -e 'if (require(process.argv[1]).version !== "0.88.1") process.exit(1)' \
  "$(cd "$retained" && pwd)/node_modules/react-native/package.json"
mkdir "$app"
cp "$retained"/{app.json,babel.config.js,index.js,package.json} "$app/"
cp -cR "$retained/node_modules" "$app/node_modules"
cp "$fixture/../collections/metro.config.cjs.template" "$app/metro.config.js"
mv "$app/node_modules/@rnbase-ui" "$app/retained-rnbase-ui"
for package in react utils; do
  destination="$app/node_modules/@rnbase-ui/$package"
  mkdir -p "$destination"
  if [[ $package == react ]]; then archive=$react_archive; else archive=$utils_archive; fi
  tar -xzf "$archive" --strip-components=1 -C "$destination"
done
shasum -a 256 "$react_archive" "$utils_archive" > "$app/package-sha256.txt"
printf '%s\n' "$revision" > "$app/source-commit.txt"
node -e '
  const fs = require("node:fs");
  const [app, source, fixture] = process.argv.slice(1);
  const archives = fs.readFileSync(`${app}/package-sha256.txt`, "utf8").trim().split("\n");
  const appSource = fs.readFileSync(fixture, "utf8");
  const marker = '\''/* stage identity */ { source: "", archives: [] }'\'';
  if (!appSource.includes(marker)) throw new Error("Missing fixture identity marker");
  fs.writeFileSync(`${app}/App.jsx`, appSource.replace(marker, JSON.stringify({ source, archives })));
' "$app" "$revision" "$fixture/../../native-conformance/number-field-device-fixture.jsx"
