# Number Field quick contact and mouse drag on Android

The pinned Gecko test at line 26 renders a Number Field at `0`, dispatches pointer-down at the scrub area's center, and sends one move with `movementX: 10`. It checks `10` in the input, sends pointer-up to the window, and checks zero commits with scrubbing still active. After advancing the browser clock by 20 ms, it checks one commit of `10` and cleared scrubbing. The earlier public census proposes a separate quick-contact control. The pinned declaration itself sends one gesture, and the upstream release handler calls `onValueCommitted` even when the value is unchanged. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/scrub-area/NumberFieldScrubArea.gecko.test.tsx#L26) · [Release handler](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/scrub-area/NumberFieldScrubArea.tsx#L159-L205) · [Public census at a94b161a](https://github.com/VRCodeApp/rnbase-ui/blob/a94b161a7df02d1b62e502fae80bf3065c2309d9/packages/dev/improve/rnbase-ui/testing/native-conformance/browser-only-public-audit.md)

The packed public Android replay uses a stock React Native 0.88.1 root mounted in an API 35 Robolectric Activity. Primary mouse `MotionEvent`s run through the stock touch and pointer dispatchers. The exchange passes the native targets and payloads to the packed Fabric renderer, which reports the committed input text, scrubbing style, owning cursor, capture state, and public callbacks. Layout and the Fabric command and event boundary come from the fixture. The catalog retains the Gecko assertion as browser-only. Installed Android input and pointer-capture routing, iOS input, and Gecko's Pointer Lock release and browser click synthesis remain outside the Android replay. [Replay](../number-field-scrub-window.native.test.tsx) · [Android transport](src/test/java/ReactTouchStreamTest.java)

| Android gesture                                 | While held                                                                                                                                                                                                    | At release                                                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Motionless contact, 17 ms                       | First scrub area owns the pointer. Value stays `0` and the commit count stays at zero.                                                                                                                        | One click and one `scrub` commit of `0`. No value change. The cursor and capture clear.                                   |
| Separate 10-point drag after that contact       | First area owns the pointer again. One `scrub` change to `10`, with only the quick contact's commit so far.                                                                                                   | One new `scrub` commit of `10` and no new click. The cursor and capture clear.                                            |
| Ordinary 10-point drag                          | One `scrub` change to `10`, with zero commits.                                                                                                                                                                | One `scrub` commit of `10` and no click.                                                                                  |
| Cancel, late up, then drag from the second area | Cancel clears ownership and leaves the accepted value `10` in the input. The late up still produces stock pointer-up and click events on the original area and leaves public click and commit counts at zero. | The second area takes ownership, changes the value to `20`, and commits `20` once with reason `scrub` on its own release. |

All three Android cases passed at `d8594fda`. The negative control suppressed only the changed-scrub commit in a copy of the packed JS module. It kept the click and unchanged commit from the quick contact, the change to `10`, and ownership cleanup on the drag's release. The missing commit of `10` failed the replay. [Recorded observations](number-field-scrub-window-observations.json)

## Reproduce

Build and stage the React and Utils packages using the [packed staging example](../composite-form-space.md#reproduce-with-isolated-package-archives). Use a fresh `exchange` directory and the [Android test environment](../android-focus-scope/README.md) for the Android dependency paths. Run the two commands in separate terminals.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_NUMBER_FIELD_SCRUB_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='number-field-scrub-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-drawer-text-selection" test \
  -PbuildDirectory="$exchange/build" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PreactTouchExchange="$exchange"
```

To repeat the negative control, copy the extracted stage and replace `commitNativeNumberFieldStep(root, REASONS.scrub, event.nativeEvent);` with `void event;` in `dist/native/number-field/scrub-area/NumberFieldScrubArea.native.js`. Run the same exchange with Jest's `--testNamePattern='quick mouse contact'`.
