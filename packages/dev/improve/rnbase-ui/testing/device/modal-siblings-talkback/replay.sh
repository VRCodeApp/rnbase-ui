#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: replay.sh RUN_DIRECTORY EMULATOR_SERIAL" >&2
  exit 2
fi

fixture="$(cd "$(dirname "$0")" && pwd)"
bash "$fixture/capture.sh" "$1" "$2" replay-start
while read -r step action x y end_x end_y; do
  points=("$x" "$y")
  if [[ "$action" == swipe ]]; then
    points+=("$end_x" "$end_y")
  fi
  bash "$fixture/capture.sh" "$1" "$2" "$step" "$action" "${points[@]}"
done <"$fixture/replay.tsv"
