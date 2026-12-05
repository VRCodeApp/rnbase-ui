# Combobox Chips primary mouse veto

Base UI is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The two originals start with a closed multiple Combobox, `apple` selected, and the editor unfocused. They veto the built-in focus and opening from the Chips area or its nested Chip. The earlier native renderer tests exercise the supported `onClick` veto on a translated press. The mounted replay exercises the public `onPointerDown` veto at the native contact phase. [Previous renderer tests](../combobox-pointer-boundaries.native.test.tsx) · [Mounted replay](../combobox-chips-mouse-window.native.test.tsx)

| Original                                                                                                                                                                 | Packed baseline at `df5566ac`                                                                                                                                                         | Repaired pack                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ComboboxChips.test.tsx:96](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chips/ComboboxChips.test.tsx#L96)   | Chips receives one down and vetoes. Focus stays outside while the button is held. The release responder requests one `input-press` opening, followed by an editor focus command.      | The same veto leaves the stock editor unfocused and the list closed through the release. The public release click still fires once.                                                           |
| [ComboboxChips.test.tsx:134](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/chips/ComboboxChips.test.tsx#L134) | Chip receives the down first. Chips receives the same event with the child's veto set. Holding leaves the editor unfocused. The release responder still opens and focuses the editor. | Child-to-parent bubbling retains the veto. Release leaves focus outside and the list closed. An independent Android pointer cancellation emits no click and also leaves the editor unfocused. |

The Robolectric API 35 Activity mounts stock React Native 0.88.1 Views and a ReactEditText using the committed tags from ReactFabric. It hit-tests the Chips padding, nested Chip, direct editor, and ChipRemove separately. It dispatches primary-button mouse down, a held move, release or cancellation through `ViewRootImpl`, and supplies actual stock View bounds to React Native's Pressability measurement. On down Android reports `topTouchStart` followed by `topPointerDown` with mouse, button 0, buttons 1 and a pointer ID. Release reports `topTouchEnd`, `topPointerUp`, and `topClick` in that order. React Native Pressability invokes the public press from the release responder, before the pointer up. Cancel reports `topTouchCancel` and `topPointerCancel`. [Android fixture](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

The native Chips handler records the primary mouse contact in capture, then lets public bubbling handlers veto activation. An allowed Chips or Chip press now opens once during down with the same native event and focuses the stock editor while the button is held. The handler suppresses the matching release responder's built-in action and preserves the release callback. Direct editor activation still opens from its own contact, with Android focusing the editor on release. The adjacent ChipRemove still removes the selected value on release, focuses the editor, and leaves the popup closed. [Chips native patch](../../../configs/patching/com/github/mui/base-ui/_lib/general/-general-combobox-input-container.ts)

## Controls and archives

The mounted candidate passes all seven cases. The packed baseline fails the two vetoed releases and the two allowed down-phase assertions. The separate cancellation, direct input and ChipRemove controls pass in each pack. The six neighboring packed Combobox suites pass all 50 tests.

Two separate archives alter only `dist/native/combobox/chips/ComboboxChips.native.js`. Disabling the release guard restores the late focus and opening after both vetoes. Activating the same action in capture opens before either veto and fails the canceled contact too. The unaffected cases identify which native phase caused each failure.

| React archive            | SHA-256                                                            |
| ------------------------ | ------------------------------------------------------------------ |
| Baseline `df5566ac`      | `07c8f4a36fb0033d7c9fb63416668554e8658278a8805270d85bf2d2660bad22` |
| Repaired                 | `4443eb64acce12551bf255d3e798bfbbe57b0685713691135f20f37caad2a643` |
| Release guard disabled   | `d3ec4ba7f6fa75830c59decc4cf81a9a0fb380e8a7ed5056eb9a9fb7b179a6f8` |
| Capture-phase activation | `7b8c8e49e8460ee22dda21bc49216e03106010499c42121187d1f7332bec4ebd` |

All runs use Utils archive `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Resolver logs, per-phase native events and focus receipts are under `~/Library/Caches/rnbase-ui/combobox-chips-mousedown-df5566ac`.

Installed Fabric transport, physical mouse delivery, iOS pointer delivery and the browser's `mousedown` event remain outside the mounted JVM and ReactFabric exchange.

## Reproduce

Use the [Android dependency paths](README.md) and [packed resolver](../README.md#native-useclick-phases). Give Jest and Gradle the same fresh exchange directory and matching React archive.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export RNBASE_COMBOBOX_CHIPS_MOUSE_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
(
  cd "$fixture"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$PWD/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath combobox-chips-mouse-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys=false
wait "$renderer"
```
