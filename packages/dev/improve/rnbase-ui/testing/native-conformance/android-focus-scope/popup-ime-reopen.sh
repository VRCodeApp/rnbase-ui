#!/bin/sh
set -eu
: "${packed_app:?}" "${react_tarball:?}" "${android_jar:?}" "${dependency_jars:?}" "${instrumented_sdk_dir:?}" "${exchange:?}"
fixture="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
root="$(git -C "$fixture" rev-parse --show-toplevel)"
mkdir "$exchange"
exchange="$(CDPATH= cd -- "$exchange" && pwd)"
export SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$root/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl"
generic_keys=false
if [ "${1:-}" = --shared ]; then
  test_file='shared-popup-ime-window\.native\.test\.tsx$'
  generic_keys="${RNBASE_SHARED_POPUP_IME_GENERIC_KEYS:-false}"
  export RNBASE_SHARED_POPUP_IME_EXCHANGE="$exchange"
else
  test_file='popup-ime-reopen-window\.native\.test\.tsx$'
  export RNBASE_POPUP_IME_REOPEN_EXCHANGE="$exchange"
fi
node "$fixture/__run.cjs" --testPathPattern="$test_file" \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile="$exchange/jest.json" \
  >"$exchange/fabric.log" 2>&1 &
js=$!
trap 'kill "$js" 2>/dev/null || true' EXIT
jvm=0
"${GRADLE:-gradle}" --offline --daemon --max-workers=2 -p "$fixture/android-focus-scope" test \
  --tests '*PopupImeReopenWindowTest' "-PrnbaseTarball=$react_tarball" "-PandroidJar=$android_jar" \
  "-PdependencyJars=$dependency_jars" "-ProbolectricSdk=$instrumented_sdk_dir" \
  "-PpopupImeReopenExchange=$exchange" "-PpopupImeReopenGenericKeys=$generic_keys" >"$exchange/android.log" 2>&1 || jvm=$?
if [ "$jvm" -ne 0 ]; then kill "$js" 2>/dev/null || true; fi
js_status=0
wait "$js" || js_status=$?
cat "$exchange/android.log" "$exchange/fabric.log"
test "$jvm" -eq 0 && test "$js_status" -eq 0
