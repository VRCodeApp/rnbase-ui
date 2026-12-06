#!/bin/sh
set -eu
: "${packed_app:?}" "${react_tarball:?}" "${android_jar:?}" "${dependency_jars:?}" "${instrumented_sdk_dir:?}" "${exchange:?}"
fixture="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
root="$(git -C "$fixture" rev-parse --show-toplevel)"
mkdir "$exchange"
exchange="$(CDPATH= cd -- "$exchange" && pwd)"
rn_package="$(cd "$fixture" && node -p 'require.resolve("react-native/package.json")')"
yoga_root="$(dirname "$rn_package")/ReactCommon/yoga"
find "$yoga_root/yoga" -name '*.cpp' -print0 |
  xargs -0 "${CXX:-c++}" -std=c++20 -O2 -I "$yoga_root" \
    "$fixture/android-focus-scope/navigation-menu-yoga.cpp" -o "$exchange/yoga"
export SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$root/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_NAVIGATION_YOGA_BIN="$exchange/yoga"
case "${1:-navigation-menu}" in
  navigation-menu)
    export RNBASE_NAVIGATION_SIZING_EXCHANGE="$exchange"
    suite=navigation-menu-sizing-window ;;
  combobox-anchor)
    export RNBASE_COMBOBOX_ANCHOR_EXCHANGE="$exchange"
    suite=combobox-anchor-window ;;
  *) echo "Expected navigation-menu or combobox-anchor" >&2; exit 2 ;;
esac
node "$fixture/__run.cjs" --testPathPattern="$suite[.]native[.]test[.]tsx$" \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile="$exchange/jest.json" \
  >"$exchange/fabric.log" 2>&1 &
js=$!
trap 'kill "$js" 2>/dev/null || true' EXIT
jvm=0
"${GRADLE:-gradle}" --offline --daemon --max-workers=2 -p "$fixture/android-focus-scope" test \
  --tests '*NavigationMenuSizingWindowTest' "-PrnbaseTarball=$react_tarball" "-PandroidJar=$android_jar" \
  "-PdependencyJars=$dependency_jars" "-ProbolectricSdk=$instrumented_sdk_dir" \
  "-PnavigationSizingExchange=$exchange" >"$exchange/android.log" 2>&1 || jvm=$?
if [ "$jvm" -ne 0 ]; then
  kill "$js" 2>/dev/null || true
fi
js_status=0
wait "$js" || js_status=$?
cat "$exchange/android.log" "$exchange/fabric.log"
test "$jvm" -eq 0 && test "$js_status" -eq 0
