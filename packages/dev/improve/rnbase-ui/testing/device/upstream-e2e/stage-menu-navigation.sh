#!/usr/bin/env bash
set -euo pipefail

fixture=$(cd "$(dirname "$0")" && pwd)
app=${1:?Usage: stage-menu-navigation.sh new-app retained-app-staging tarball-directory source-commit [http-port]}
port=${5:-18943}
node -e 'const port = Number(process.argv[1]); if (!Number.isInteger(port) || port < 1024 || port > 65535) process.exit(1)' "$port"
bash "$fixture/stage.sh" "$app" "${2:?Provide the retained app staging directory}" \
  "${3:?Provide both packed archives}" "${4:?Provide their source commit}"
cp "$fixture/MenuNavigation.jsx.template" "$app/App.jsx"
printf '"http://127.0.0.1:%s"\n' "$port" > "$app/menu-origin.json"
