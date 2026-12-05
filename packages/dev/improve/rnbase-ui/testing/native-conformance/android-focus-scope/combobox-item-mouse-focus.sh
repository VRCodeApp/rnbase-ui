#!/bin/sh
set -eu
: "${packed_app:?}" "${react_tarball:?}" "${android_jar:?}" "${dependency_jars:?}" "${instrumented_sdk_dir:?}" "${exchange:?}"
fixture="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
root="$(git -C "$fixture" rev-parse --show-toplevel)"
mkdir "$exchange"
exchange="$(CDPATH= cd -- "$exchange" && pwd)"
export SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$root/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl" RNBASE_COMBOBOX_ITEM_MOUSE_FOCUS_EXCHANGE="$exchange"
node "$fixture/__run.cjs" --testPathPattern='combobox-item-mouse-focus\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile="$exchange/jest.json" \
  >"$exchange/fabric.log" 2>&1 &
js=$!
trap 'kill "$js" 2>/dev/null || true' EXIT
jvm=0
"${GRADLE:-gradle}" --offline --daemon --max-workers=2 -p "$fixture/android-focus-scope" test \
  --tests '*ComboboxItemMouseFocusTest' "-PrnbaseTarball=$react_tarball" "-PandroidJar=$android_jar" \
  "-PdependencyJars=$dependency_jars" "-ProbolectricSdk=$instrumented_sdk_dir" \
  "-PcomboboxItemMouseFocusExchange=$exchange" >"$exchange/android.log" 2>&1 || jvm=$?
if [ "$jvm" -ne 0 ]; then
  kill "$js" 2>/dev/null || true
fi
js_status=0
wait "$js" || js_status=$?
cat "$exchange/android.log" "$exchange/fabric.log"
test "$jvm" -eq 0 && test "$js_status" -eq 0
