# Combobox chip focus in an Android window

Base UI is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The replay builds the public React and Utils packages and mounts their committed Fabric View and TextInput tags in a Robolectric API 35 Activity with React Native 0.88.1. The Activity performs stock Android hit testing, dispatches keyboard and mouse events through `ViewRootImpl`, applies public focus commands, and returns native focus and keyboard events to Fabric. The default chip uses a stock `ReactViewGroup` with its ordinary non-focusable configuration before its public ref receives `.focus()`. [Mounted replay](../combobox-chip-focus-window.native.test.tsx) · [Android fixture](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

| Pinned declaration                                                                                                                                                                                                               | Mounted assertion                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [215](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chip/ComboboxChip.test.tsx#L215) `does not dismiss the popup when clicking a chip (outsidePress is blocked)`      | Primary mouse down and up hit Apple. The editor keeps its native focus and the list stays visible without a close callback.                                                                                                                                                                                                                  |
| [243](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chip/ComboboxChip.test.tsx#L243) `closes the popup when a chip receives focus`                                    | In a default-open multiple Combobox, the editor receives native focus after a click. The public Apple ref moves focus to its stock View. The list disappears and one `focus-out` callback receives the same native event as the chip's `onFocus`. The chip's initial focusability is restored when focus moves to the next ordinary control. |
| [276](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chip/ComboboxChip.test.tsx#L276) `should handle keyboard navigation when enabled`                                 | Right moves Apple to Banana, then Cherry, then the editor. Left from Apple returns to the editor.                                                                                                                                                                                                                                            |
| [318](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chip/ComboboxChip.test.tsx#L318) `returns focus to the input for activation, vertical navigation, and text entry` | Enter, Space, ArrowDown, ArrowUp, and `a` each return Android focus to the editor. Both vertical arrows open the list once with `list-navigation` from the actual chip tag. Escape closes between arrow trials.                                                                                                                              |
| [450](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chip/ComboboxChip.test.tsx#L450) `focuses the next chip after removing a chip rendered from the value`            | Android Forward Delete targets Banana, removes it with a `none` value callback, and moves focus to the same committed Cherry tag.                                                                                                                                                                                                            |

The veto cancels the single `focus-out` close and leaves Apple focused and the list visible. A separate fixture with an empty editor inside Chips uses a stock ArrowLeft at caret zero to focus Banana and closes with the same reason. The ordinary Tab control visits the existing Chips container and the outside control without visiting an individual chip.

At published base `de4615c41b9eba684374c7a1abc0bb0549f6d43a`, Android received the public Apple focus request at the stock View tag and left focus on the editor and the popup open. A direct Apple mouse press caused an `outside-press` close. After enabling the stock focus transfer and marking chip pointer events as internal, the window reproduced a second set of issues. The stock editor key event carried ArrowLeft in `nativeEvent.key`. Android performed directional focus search from the chip before React could return focus to the editor, and React Native identified Forward Delete as `Unidentified`.

The built-in chip's linked Android registration enables its stock View for imperative focus and restores its original focusability on blur or detachment. The same registration dispatches the chip's bound arrows and deletion keys from the focused host before Android's directional search. The editor normalizes the native key for its existing chip-navigation decision. The existing `onFocus` handler proposes the `focus-out` close, and the outside-press path treats the chip's pointer event as internal. A TextInput-rendered chip uses its own native focus command and closes in both the baseline and the repaired pack. [Chip patch](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/combobox/chip/ComboboxChip.tsx/+.ts) · [Editor patch](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/combobox/input/ComboboxInput.tsx/+.ts)

## Controls and evidence

All nine mounted cases pass with generic React Native key delivery enabled. Eight pass with the scoped key route and generic delivery disabled. The latter run covers both vertical arrows for line 318. Enter, Space, printable input on a chip, and the editor-to-chip ArrowLeft control were exercised with generic delivery enabled.

The exact published archives fail lines 215 and 243 in the current fixture. The custom chip and ordinary Tab controls pass. For the single-module negative, remove only the `store.setOpen(false, … REASONS.focusOut …)` call in the packed `dist/native/combobox/chip/ComboboxChip.native.js`. Its default chip, editor ArrowLeft, and custom TextInput still acquire native focus, but the popup stays open. The veto fixture receives no close proposal. The mouse, sibling, return-to-editor, Delete and Tab controls still pass.

| React archive          | SHA-256                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| Published `de4615c4`   | `08694224f9e8d0bc9aa8086317d19d16fa3e0957eac56357cfa147d5607307eb` |
| Repaired               | `6602357eb284609661b2c83cc7547d06dde5a7a6148e0e28064536ad22f7cc62` |
| Close callback removed | `a45cf429170b3373944800cd88bed9d1773ee4123e64f7da93608dee896db7d2` |

Every run uses Utils archive `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The resolver logs, per-action window events and focus receipts are under `~/Library/Caches/rnbase-ui/combobox-chip-focus-de4615c4`.

The mounted replay checks Android window focus and the visible list host. Line 243 queries the browser's `listbox` role, and the neighboring `toHaveFocus` assertions use DOM `activeElement`. Installed React Native event delivery, physical peripherals, iOS stock View focus, and browser-specific focus or accessibility-tree semantics remain open. The conditional-editor and RTL declarations have separate mappings.

## Reproduce

Use matching React and Utils archives with the [packed resolver](../README.md#native-useclick-phases) and the [Android dependency paths](README.md). Start Jest and Gradle with the same fresh exchange directory. The Android compile consumes the React archive used by Jest.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_COMBOBOX_CHIP_FOCUS_EXCHANGE="$exchange"
export RNBASE_COMBOBOX_CHIP_FOCUS_GENERIC_KEYS="${generic_keys:-true}"
if [ "$RNBASE_COMBOBOX_CHIP_FOCUS_GENERIC_KEYS" = false ]; then
  export RNBASE_COMBOBOX_CHIP_FOCUS_FILTER='^(243|cancel|custom|215|276|318|450|tab)$'
fi
(
  cd "$fixture"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath combobox-chip-focus-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange" \
  -PtextPopupFieldGenericKeys="$RNBASE_COMBOBOX_CHIP_FOCUS_GENERIC_KEYS"
wait "$renderer"
```

For the old bridge capability control, set `RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_BRIDGE=1` for Jest and use a fresh exchange. The fixture exposes the same native manager without `focusNonTabStop`. It checks that the default chip stays nonfocusable and leaves the editor and popup in place, while a custom TextInput chip still focuses and closes the popup. Mouse press and ordinary Tab also stay available as controls. Run this capability check with generic keys both enabled and disabled. It uses the matched archive's native code in the JVM fixture.
