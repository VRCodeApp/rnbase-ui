# Typeahead modifier state and focus in an Android window

The public React and Utils archives were built at `e3c974dc8a41aeb0889c708cd9ba3107db270efe` from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The window exchange uses the packed private `useTypeahead` hook and a mounted list with real registered Android host tags. Jest renders ReactFabric. Robolectric API 35 mounts the matching stock React Native 0.88.1 Views and editor, dispatches `SOURCE_KEYBOARD` events through `ViewRootImpl`, and returns their native events and focus to Fabric. The original editor cases use the shipped read-only editor registration. [Mounted Jest exchange](../private-typeahead-window.native.test.tsx) · [Android window](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

| Pinned declaration                                                                                                                                                                                   | Mounted assertion                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [235](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useTypeahead.test.tsx#L235) `capslock characters continue to match`  | `KEYCODE_CAPS_LOCK` goes down and up with the lock bit set and no Shift bit. The next `KEYCODE_T` delivers `T` to the focused reference and matches index 1 (`two`). The lock toggles off after the 750 ms timeout. The next `KEYCODE_T` delivers `t` and matches index 2 (`three`). Toggling the modifier by itself leaves highlight and callbacks alone. Native focus stays on the same reference host throughout. |
| [297](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useTypeahead.test.tsx#L297) `matches when focus is within reference` | A stock child of the reference owns focus during down and up. Its targeted `t` bubbles to the reference, highlights `two`, and calls `onMatch(1, event)` once with the same event. The read-only editor remains empty.                                                                                                                                                                                               |
| [307](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useTypeahead.test.tsx#L307) `matches when focus is within floating`  | The reference's `t` highlights `two`. The stock `two` row then takes native focus. With a full animation frame after the editor blur, `h` targets `two` and the retained `th` prefix highlights `three`. `onMatch` receives indices 1 and 2 in order. The actual focused View stays on `two` while the highlight moves.                                                                                              |

The exchange also tests [160](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useTypeahead.test.tsx#L160), where three `t` presses cycle indices 1, 2 and 1, [245](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useTypeahead.test.tsx#L245), where `i` finds `Istanbul` under a Turkish-locale spy, and [323](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useTypeahead.test.tsx#L323), where typing changes from `true` to `false` after 750 ms. The match checks also verify the event contract from [138](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useTypeahead.test.tsx#L138). Shift, Control and held Control+T leave focus, highlight, and match calls alone. Moving to the outside control ends the prefix, outside `t` does not match, and returning to the floating row then pressing `h` alone does not match.

## Key profiles and boundaries

Eight cases pass with generic RN key delivery on. Nine pass with it off, including the separate read-only editor boundary. The generic-on profile measures reference input and floating row delivery. The generic-off profile uses an actual registered stock View inside the reference and registered rows in the floating surface. Its older `menuBindings` route emits the stock event from the focused View. With a focused read-only editor and generic delivery off, Android receives `KEYCODE_T` and the editor remains focused and empty. The non-editor fallback does not forward a key or call the hook from that editor. The measurement covers the fallback configuration in the pinned runtime.

The fixture supplies the lock bit that Android's input reader normally supplies before window dispatch. Robolectric's virtual key map handles Shift and omits CapsLock for Latin letters. A fixture-only shadow adds that mapping while keeping Shift and CapsLock separate. The stock RN key down after the CapsLock toggle has key `Unidentified` in the generic profile. The registered fallback leaves the modifier-only key to Android. Neither original requires a JS CapsLock name or DOM `getModifierState('CapsLock')`.

The read-only editor, registered rows, and mounted highlight state exercise the portable behavior of the pinned tests. The original uses a DOM read-only input, DOM focus queries, and selected role lookup. Installed RN transport, a physical keyboard's lock operation, and browser accessibility-tree behavior remain outside this exchange.

## Controls and archives

The unchanged baseline passes both profiles after the fixture records the lock bit and marks the visible popup store as mounted. The initial incomplete fixture produced a lowercase character with the lock bit set and cleared its prefix on blur because the store had no mounted positioner. Both were fixture conditions.

Two isolated React archives alter only `dist/native/utils/popups/interactions/useTypeahead.native.js`. Replacing `string.toLowerCase()` with `string` leaves `T` delivered to the correct host and fails only the uppercase match. Five other cases pass. Removing the floating positioner containment clause resets the prefix when `two` takes focus. The `h` still targets `two`, and the highlight stays on that row. Only the floating case fails, and six other cases pass. The five packed neighboring suites pass 115 tests.

| React archive                     | SHA-256                                                            |
| --------------------------------- | ------------------------------------------------------------------ |
| Pinned base `e3c974dc`            | `8bb3b51c3fb25cec46df7728f3feb664d36d097da1e783f27d30c001da34dbd7` |
| Typed prefix case folding removed | `0d78ab3e5007d59669e077d2c046d82e1dfc5e614e21a9a206d10b56fc329049` |
| Floating containment removed      | `56aad7197df64f238d7a3c2e19496e2150e13e0c8c49b1fd820854abb8e60198` |

Every replay uses Utils archive `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The resolver log, per-action packets and native focus identities are under `~/Library/Caches/rnbase-ui/typeahead-caps-lock-e3c974dc`.

## Reproduce

Use matching packed React and Utils under the [packed resolver](../README.md#native-useclick-phases) and the [Android dependency paths](README.md). Both sides use one fresh exchange folder. Repeat with `generic_keys=false` for the registered fallback.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_TYPEAHEAD_EXCHANGE="$exchange"
export RNBASE_TYPEAHEAD_GENERIC_KEYS="${generic_keys:-true}"
(
  cd "$fixture"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath private-typeahead-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys="$RNBASE_TYPEAHEAD_GENERIC_KEYS"
wait "$renderer"
```
