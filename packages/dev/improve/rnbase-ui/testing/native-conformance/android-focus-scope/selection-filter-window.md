# Select filter semantics and Combobox editor keys on Android

The packed public components run against React Native 0.88.1. An API 35 mounted Robolectric Activity sends stock mouse events, both hardware key phases and editor InputConnection transactions. It applies the packed public host commands, records Window and decor focus, measures trigger bounds for pointer decisions, and reads AccessibilityNodeInfo from the stock View, ScrollView, and TextInput managers. The harness supplies layout and substitutes for Fabric JNI. It supplies the English React Native Combo Box role string because the isolated Java classpath omits the Android resource bundle. [Mounted fixture](../selection-filter-window.native.test.tsx)

## Filter dialog and nested Select

- SelectFilterRoot line 158 checks a combobox trigger, dialog, searchbox, listbox, and four named options. The Android trigger is a labelled combobox View with expanded state. The mounted popup has the dialog role tag, the editable searchbox is a ReactEditText named Filter countries, and the option scroller exposes the Android list class and Country label. The four options retain their names and native IDs. The Android modal excludes the trigger underlay while the editor receives stock input focus. React Native's ScrollView delegate does not resolve the label relation for the dialog. The repair forwards the automatically associated Select.Label as Android accessibilityLabel. Explicit ARIA and native labels keep their names. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/filter-root/SelectFilterRoot.test.tsx#L158)
- SelectFilterRoot line 252 opens a plain nested Select inside a Filter Select. On the pristine archive, the first actual focus transfer from the filter editor to the child portal produces a focus-out close on the outer Select. The repair recognizes focused hosts owned by registered descendant overlays. The outer popup stays open while the active nested modal isolates its accessibility subtree. Pressing Name commits only the nested value, then a stock TextInput edit of zz removes France and leaves the nested selection independent. The held-open nonmodal inline control keeps Name visible while the outer editor filters France and verifies its separate commit. Moving native focus to an unrelated outside host still closes the parent. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/filter-root/SelectFilterRoot.test.tsx#L252)

The host trace keeps the resolved Android roles, names, focus and modal exclusion separate from literal HTML button and textarea tags, listbox, aria-haspopup, aria-controls, aria-activedescendant and tabindex. React Native can keep option views focusable for accessibility while the filter editor owns keyboard focus. The mounted test inspects the declared option focusability and actual arrow focus without inferring the browser Tab attribute from a native View flag.

## Multiline editor

ComboboxTrigger line 471 renders a trigger beside a bare textarea with no list in that fixture. The stock native counterpart activates the trigger and sends actual ArrowDown and ArrowUp without mounting a list. The discriminating variant uses a public Combobox.Input rendered as a stock multiline TextInput and includes a real popup. On the pristine archive the generic Android event carries ArrowDown in nativeEvent.key. The guard reads only event.key, so the list opens from the editor. Reading the native key before the existing multiline guard preserves both arrow events for the editable host. The caret observations match a separate bare editor with the same three lines in the harness. A single-line Combobox.Input and an actual button trigger still open the list with ArrowDown. This comparison verifies the stock event path and observed selection endpoints without using simulator geometry to infer physical caret travel. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/trigger/ComboboxTrigger.test.tsx#L471)

The adjacent button control at ComboboxTrigger line 435 focuses the button before each arrow, opens the popup, and delivers Escape from the focused editor between openings. The linked-key profile on the earlier archive moves focus into the editor without opening. Registering the closed button for the native vertical keys when it has an external Combobox.Input gives both profiles the same open and focus behavior. [Pinned button control](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/trigger/ComboboxTrigger.test.tsx#L435)

## Replay

Use matched archives and the [API 35 setup](README.md). Run the fixture from the repository root with its packed resolver and a fresh exchange. Android uses the same React archive as Jest. Repeat with `-PtextPopupFieldGenericKeys=false` for the scoped key configuration. Both profiles enable React Native imperative focus and events.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
export RNBASE_SELECTION_FILTER_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"

node "$fixture/__run.cjs" --testPathPattern='selection-filter-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PtextPopupFieldExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
```

The receipt does not measure accessibility-service speech, installed Fabric scheduling, physical input, or iOS.
