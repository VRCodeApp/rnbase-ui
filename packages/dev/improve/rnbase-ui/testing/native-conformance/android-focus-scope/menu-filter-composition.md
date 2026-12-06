# Menu.Filter composition in the stock Android editor

The pinned declaration is `MenuFilterRoot.test.tsx:4912`, “filters on the committed text, not the composition in progress,” at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Its open Menu starts with `日本語` and `Rename`. The first marked draft `にほ` must be visible in the editor while `Rename` stays visible, Empty stays hidden, and the query callback stays silent. Composition ends with `日本`, one callback for that value, and only `日本語` visible. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L4912)

The mounted API 35 Activity focuses the stock React Native 0.88.1 ReactEditText and keeps its InputConnection through the replay. ReactFabric projects the public Menu's host commits into Android and receives the emitted events. The window checks editor text, focus, composing offsets, and mounted item visibility, while the renderer checks displayed text and public callbacks. The original runs with generic key events disabled and enabled. [Public packed replay](../menu-filter-composition-window.native.test.tsx) · [Android fixture](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

| Stock editor action           | Native transport                                                                                                   | Repaired public Menu                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `setComposingText("にほ", 1)` | The registered scope emits start before the editor's ordinary change. The span covers offsets 0–2.                 | The editor displays `にほ`. Both items remain visible, Empty stays hidden, and the callback stays silent. |
| `setComposingText("日本", 1)` | One ordinary change replaces the draft. The same offsets remain marked.                                            | The editor displays `日本` with both items still visible and zero callbacks.                              |
| `finishComposingText()`       | The mark clears with unchanged text. The scope emits one finish, and stock TextInput emits no further text change. | One `onValueChange("日本", …)` with reason `input-change`. The next mounted commit shows only `日本語`.   |
| Repeat finish                 | No further phase or text change.                                                                                   | Query, results, and callback count stay stable.                                                           |

The ordinary edit payload carries text, selection, target and event count. The exchange adds Fabric's timestamp. The existing linked Android editor observer reads composing spans and supplies a separate event with the phase, editor tag and final text. The repair opts editable, open Menu filter editors into that capability. It keeps accepted draft text in the filter editor and routes the finished value through the existing query commit. Select and other registered editors keep their existing registration choices. [Native Menu registration](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/menu/input/MenuInput.tsx/+.ts) · [Native filter editor](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/filter-dropdown/input/FilterDropdownInput.tsx/+.ts)

## Choosing IME candidates in an open Menu

The two pinned keyboard cases start with a focused filter editor. ArrowDown highlights Rename in line 2791 and Move to folder in line 2826. While the editor's input connection holds a marked `r`, Enter keeps Rename highlighted without activating it. ArrowRight keeps the submenu closed. The caller receives one composing keydown from the same editor. After canceling the draft and clearing the composing span, Enter activates Rename once and ArrowRight opens the folder submenu. Both generic-key profiles also preserve a marked space delivered by the input connection and a separate hardware Space press. [Pinned keyboard cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L2791-L2867)

On the previous packages (`703e1f9a`), Enter activated Rename in both profiles. ArrowRight opened the submenu with generic keys enabled. A space reported by the input connection activated Rename before a hardware key was pressed in both profiles. The repaired React archive had SHA-256 `17a7de3f480c74d3f61ac28afdfec9f7ecd8acb504e61c1fee697cacb504513a` and Utils had `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Removing the editor's candidate-key registration lost the marked hardware event in all six keyboard scenes. Reverting only the draft check in the Menu key handler restored both premature space activations. The original draft, cancellation and ordinary typing cases passed both controls. Installed keyboard candidate UI and dispatch remain outside the Android Window replay.

## Comparisons and cancellation

The pristine `d06e239c` pack publishes `にほ` immediately in both key modes and replaces the results with Empty. Its controlled TextInput sends a temporary write of the prior query before restoring the new one. In the exchange that write clears the mark, and the next stock composing edit appends `日本` to `にほ`. Both effects also occur when the repaired pack is run with a manager configuration that omits the composition capability. This preserves the immediate-edit fallback on older linked managers. An ordinary unmarked `commitText("Ren", 1)` still filters to Rename with one callback.

Moving focus to the outside TextInput during a mark produces a cancel event and restores the committed field without a public query update. A caller veto of the final marked edit also prevents commitment, even when Android restores the preceding accepted draft before emitting finish. Canceling the final public query callback produces that callback once and restores the editor value and both results.

The separate fault archive changes only the finish guard in `dist/native/filter-dropdown/input/FilterDropdownInput.native.js`. Both marked drafts and the native finish still arrive. The two original profiles fail because the callback never fires, and the ordinary edit and canceled draft controls continue to pass.

| Archive                               | SHA-256                                                            |
| ------------------------------------- | ------------------------------------------------------------------ |
| Pristine React                        | `1adaedcce1e74a6b8142f8c9a04d4128d85798797787eaf763db3125d85731c4` |
| Repaired React                        | `ac84c40c960bf0610e0f90f6f3057c4de5e8fc40c1341135879067e0f05e60b0` |
| React with finish commitment disabled | `cfb40154bf9297cd772b1d6fd4bf75c800ef88ec3f1ed1509f2d7ed2efef66bb` |
| Utils for all runs                    | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The repaired pack passes six mounted cases and three legacy-capability cases. Seven neighboring packed Menu, Select, OTP and Combobox suites pass 62 tests. The Android sources in the pristine and repaired archives are byte-identical. Resolver logs and per-phase event and visibility receipts are under `~/Library/Caches/rnbase-ui/menu-filter-composition-d06e239c`.

Installed Fabric scheduling, installed keyboard behavior including OEM keyboards that keep prediction marked, iOS, and browser composition event delivery remain unverified. The exact replay separates IME operations into distinct Android transactions.

## Reproduce

Use the [Android dependency paths](README.md) and [packed resolver](../README.md#native-useclick-phases). Give Jest and Gradle the same fresh exchange directory and matching React archive. Set `RNBASE_MENU_FILTER_LEGACY_BRIDGE=1` for the legacy capability exchange.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export RNBASE_MENU_FILTER_COMPOSITION_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
(
  cd "$fixture"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$PWD/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath menu-filter-composition-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange"
wait "$renderer"
```
