#!/usr/bin/env bash
set -euo pipefail

fixture=$(cd "$(dirname "$0")" && pwd)
app=${1:?Usage: stage.sh app seed archives commit [image-port] [layer-controls|android|transitions]}
port=${5:-18944}
layer_controls=disabled
presentation=frames
case ${6:-} in
  layer-controls) layer_controls=enabled ;;
  android) layer_controls=android ;;
  transitions) presentation=transitions ;;
esac
node -e 'const port = Number(process.argv[1]); if (!Number.isInteger(port) || port < 1024 || port > 65535) process.exit(1)' "$port"
bash "$fixture/../upstream-e2e/stage.sh" "$app" "${2:?Provide the retained App seed}" \
  "${3:?Provide both packed archives}" "${4:?Provide their source commit}"
sed -e "s/__AVATAR_PRESENTATION_MODE__/$presentation/g" \
    -e "s/__AVATAR_PRESENTATION_PORT__/$port/g" \
    -e "s/__AVATAR_LAYER_CONTROLS__/$layer_controls/g" \
    "$fixture/../../native-conformance/avatar-cache.fixture.jsx" > "$app/App.jsx"
printf '%s\n' "$port" > "$app/avatar-image-port.txt"
