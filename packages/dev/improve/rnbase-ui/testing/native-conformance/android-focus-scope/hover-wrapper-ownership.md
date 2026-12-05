# Tooltip hover ownership across a wrapper

The pinned Base UI declaration at line 179 starts open with two registered triggers. It puts a `data-trigger-disabled` marker on the trigger inside the wrapper, supplies a synthetic bubbling mouse move, and expects one open-change callback with the tooltip still present. That literal delegated fallback stays browser-only in the catalog. The Android evidence covers the public Tooltip's ownership and callback behavior under stock pointer entry and departure. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useHoverTriggerInteraction.test.tsx#L179-L241) · [Catalog](../selection-private-pointer.cjs) · [Archive hashes and traces](hover-wrapper-ownership-observations.json)

The packed Tooltip fixture places the first trigger outside the second trigger's wrapper. An API 35 Activity receives real mouse-source `ACTION_HOVER_MOVE` through its ViewRoot. RN 0.88.1 performs hit testing and produces the raw pointer events. The fixture delivers those payloads at the matching tags in the separate ReactFabric process, which runs the public Tooltip and advances its JavaScript timers. Callback details identify the trigger through its host ref. The public trigger style identifies the current owner and the popup tag detects a remount.

At the disabled trigger's coordinates Android hits the wrapper, just as it does over the empty wrapper gap. The real departure from the first trigger starts its 120 ms close delay. At 119 ms it still owns the same popup, with only the initial open callback. The last millisecond produces exactly one hover close for the first trigger and unmounts the popup. The reverse traversal starts on the disabled coordinates and dwells there for 150 ms with zero callbacks before entering the first trigger. Leaving a trigger before its 100 ms opening delay and crossing onto the disabled coordinates stays closed. Motion to a nested descendant actually hits the descendant and sends no leave to its parent trigger. An ordinary outside leave supplies the same close timing and owner.

Enabling the sibling at the same coordinates changes the stock hit to the sibling. Waiting there switches ownership after its opening delay with one additional hover-open callback, reusing the popup. A longer sibling delay preserves the same popup and old owner even after the previous close deadline. Returning directly to the current owner after that deadline preserves the open popup. Leaving the eligible sibling before its own delay used to cancel the current owner's close permanently. The repair resumes the original close at its deadline or on the next timer turn if the deadline already elapsed. A caller veto at the sibling's deadline also resumes the pending close for the original owner.

All 11 mounted scenarios passed on the repaired archive. The baseline at `d8594fda` passed eight and stranded the original owner in the early departure, late departure and veto scenarios. The control changes one line in the repaired archive's compiled hook to restore eager close cancellation. It reproduced those three failures while the disabled and enabled transfers still passed. The archives share the same Utils package. The repair changes the native hover hook's source and compiled runtime members. The packed neighboring replay passed 107 tests across 12 suites, including the private hover utility, Tooltip timing, nested popup hover, PreviewCard hover intent, and Popover cross-family hover.

The mounted exchange uses stock React View managers, supplied layout frames and the RN W3C pointer dispatch switch. The generic key, imperative event and imperative focus flags retain their defaults. The test substitutes the JNI event transport and uses deterministic JavaScript time. Installed Android transport, a physical mouse, iOS and browser DOM propagation remain outside this replay.

## Run the mounted exchange

Stage the matching React and Utils archives and start Gradle and Jest with the same fresh exchange directory. [Packed resolver](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*HoverWrapperOwnershipTest' -PhoverWrapperOwnershipExchange="$exchange" \
  -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_HOVER_WRAPPER_OWNERSHIP_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='hover-wrapper-ownership[.]native[.]test'
```
