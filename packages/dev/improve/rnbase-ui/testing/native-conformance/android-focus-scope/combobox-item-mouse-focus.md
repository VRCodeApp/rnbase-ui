# Combobox option mouse focus on mounted Android

The pinned test at line 251 is “prevents default on mousedown so pointer selection does not steal input focus.” It renders a default-open Combobox with options `one` and `two`, dispatches a bubbling, cancelable DOM `mousedown` with button zero on `two`, and expects `mouseDown.defaultPrevented` to be true. The assertion does not read focus, release the mouse, or select an item. The native mapping is a dedicated partial and the assertion remains intact in Base UI. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/item/ComboboxItem.test.tsx#L251-L278)

The packed public Combobox and a stock React Native TextInput share a mounted API 35 Activity. The window receives primary mouse input at measured centers. The runner verifies each target with React Native hit testing, forwards emitted events into RN 0.88.1 JavaScript Fabric, and applies the resulting commands to the stock Android hosts. It records focus from the Window, global focus changes, editor text, and the accessibility node's selected flag.

| Action                                          | Window and public component observations                                                                                                                                                                                                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Press and release the Combobox editor           | The editor gains input focus. The list is open and the input is empty.                                                                                                                                                                                                                          |
| Press `two` and hold across two frame exchanges | The option receives a stock primary `topPointerDown`. Its press is still held, the editor keeps focus with zero focus transitions, and no option is selected or activated.                                                                                                                      |
| Cancel the held press                           | The same contact produces stock pointer and touch cancellation. The editor keeps focus, the popup stays open, and selection and activation remain empty.                                                                                                                                        |
| Press `two` again and release                   | Focus stays on the editor through both phases. The release emits one option click and selects `two` once. The popup closes and the stock editor displays `two`. The public `preventUnmountOnClose` detail makes the selected option available for the final Android node and Fabric assertions. |
| Press and release the stock TextInput           | The editor still owns focus at down. The release transfers focus to the ordinary TextInput and emits the editor's blur and the control's focus.                                                                                                                                                 |

The two option down events reach the public pointer handler with `isDefaultPrevented() === false`. The stock payload contains a `mouse` pointer, button, buttons, numeric pointer ID and lower-case timestamp. The Window exchange supplies no DOM cancellation fields. RN's View manager can mark an accessibility-enabled row focusable while the Fabric `focusable` prop is false. In this touch-mode mouse sequence the row never takes input focus. The literal DOM `MouseEvent.defaultPrevented` check, installed Fabric input transport, and iOS remain outside the mounted result. [Fabric fixture](../combobox-item-mouse-focus.native.test.tsx) · [Window fixture](src/test/java/com/rnbaseui/keyboard/ComboboxItemMouseFocusTest.java) · [Receipts](combobox-item-mouse-focus-observations.json)

## Repacked controls

Each control changes one site in the compiled native `combobox/item/ComboboxItem.native.js`, packs a new React archive, and extracts that archive into a new app directory before resolution. The Utils archive is identical across all three runs.

| Control                                                                                                                                                                                              | Mounted result                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change the option default from `focusable: false` to `focusable: true`.                                                                                                                              | The measured sequence still passes. The stock option reports `isFocusable() === true` and `isFocusableInTouchMode() === false` on both packages. The packed renderer can distinguish the changed Fabric prop.                                                                                                       |
| After assigning `pressedPointer.current = event.nativeEvent.pointerType;` in the primary down handler, add `if (event.nativeEvent.pointerType === "mouse") store.context.inputRef.current?.blur();`. | The original stock down is delivered with the editor focused. On the first frame exchange while the row is still held, Android emits `topBlur`, `topEndEditing`, and then `topFocus` on the editor. The check fails at that held checkpoint before a cancel or release. The final focus tag still names the editor. |

## Reproduce

Use `vp install` and `vp run build:rn` at the audited source. The capture used React 19.3.1, RN 0.88.1, Jest 29.7.0, Robolectric 4.14.1, Gradle 9.4.1 and JDK 17. Set the SDK and dependency paths as in the [Android fixture setup](README.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
harness="$fixture/android-focus-scope"
audit="$(mktemp -d)"
mkdir "$audit/baseline"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$audit/baseline"
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$audit/baseline"
python3 "$harness/popup-list-mouse-leave-evidence.py" stage "$audit/baseline" "$audit/baseline/app"

packed_app="$audit/baseline/app" react_tarball="$audit/baseline/rnbase-ui-react-0.1.0.tgz" \
  exchange="$audit/baseline-final" android_jar="$android_jar" dependency_jars="$dependency_jars" \
  instrumented_sdk_dir="$instrumented_sdk_dir" sh "$harness/combobox-item-mouse-focus.sh"
```

For each control, create `$audit/focusable-option` or `$audit/blur-on-down`. Stage the baseline archives into a temporary app, apply the single edit above, and run `pnpm -C "$temporary_app/node_modules/@rnbase-ui/react" pack --ignore-scripts --pack-destination "$control_dir"`. Copy the Utils archive to each control directory, then stage its two archives again into `$control_dir/app`. Repeat the command with that app and React archive and the exchange directory named after the control with a `-final` suffix. The receipt builder reads the three exchanges and emits the packet replay used by the ordinary Jest lane.

```sh
python3 "$harness/combobox-item-mouse-focus-evidence.py" "$audit"
```

The fresh packed Jest run matched line 251 once and passed the four neighboring checks for touch focus retention, keyboard selection, selection when reopening, and hover highlight.
