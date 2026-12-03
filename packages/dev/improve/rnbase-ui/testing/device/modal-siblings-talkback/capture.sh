#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 3 ]]; then
  echo "Usage: capture.sh RUN_DIRECTORY EMULATOR_SERIAL STEP [ACTION [COORDINATES...]]" >&2
  exit 2
fi

out="$(cd "$1" && pwd)"
serial="$2"
step="$3"
shift 3
fixture="$(cd "$(dirname "$0")" && pwd)"
export AGENT_DEVICE_STATE_DIR="$(jq -er '.agentDevice.stateDir' "$out/metro.json")"
mkdir -p "$out/steps"
prefix="$out/steps/$step"
if [[ $# -ne 0 ]]; then
  if [[ "$1" == direct ]]; then
    agent-device press "$2" "$3" --session modal-siblings --json >"$prefix-direct.json"
    jq -n --arg x "$2" --arg y "$3" \
      '{input: "agent-device app touch", action: "direct", arguments: [$x, $y]}' \
      >"$prefix-input.json"
  else
    python3 "$fixture/../screen-reader/hardware.py" "$serial" "$@" >"$prefix-input.json"
  fi
  sleep 0.65
fi
agent-device screenshot "$prefix.png" --session modal-siblings --json >"$prefix-capture.json"
cp "$(jq -er '.logsDir' "$out/metro.json")/client.ndjson" "$prefix-client.ndjson"
