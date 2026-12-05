# Tabs and ToggleGroup hardware focus on Android

The [Tabs.Root arrow replay](tabs-roving.md) extends this exchange to the three arrow layouts, roving Tab entry and exit, modifiers, controlled selection, and nested or popup-hosted tabs.

The mounted API 35 JVM replay and packed RNBase UI Fabric renderer exercise 14 originals from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The pinned blobs are `62d243eef7aafe9bc2b96371ef45cabfcbae1c65` for Tabs.List, `991f80daee5590c0de4f09adf5ca926ce7fd410d` for Tabs.Root, and `54c6a7d796e6c10c3a392bbde7530c3f590ec921` for ToggleGroup. [Packed Fabric fixture](../composite-focus-window.native.test.tsx) · [Mounted JVM fixture](src/test/java/com/rnbaseui/keyboard/CompositeFocusTest.java) · [Android receipt](composite-focus-observations.json)

## Stock RN 0.88.1 baseline

The API 35 Activity receives Android `KEYCODE_MOVE_HOME` (122) and `KEYCODE_MOVE_END` (123). `ReactRootView.dispatchKeyEvent` runs the generic JS capture before dispatching to children. `JSKeyDispatcher` passes the original Android event to `KeyDownEvent` or `KeyUpEvent`. The shared `com.facebook.react.uimanager.events.KeyEvent` omits both codes from `KEY_NAME_MAP` and `CODE_MAP`. Both strings become `Unidentified` and the payload has no numeric key code. The replay at `69c6efa4` observed both phases at the original target and no focus request. Home left Three focused and End left One focused.

The packed candidate registers the committed tab and toggle hosts on their existing composite root View. The Android scope emits one ordinary RN key event per accepted phase while it still has the raw Android key code. It consumes the accepted event during Android pre-IME dispatch, before RN's generic capture can emit an additional event. Focus movement stays in the existing JavaScript composite navigation code. The `compositeEndpointTags` manager prop gates the registration. The fixture also simulates the older native manager and exercises named events on the stock View path.

## Mounted results

| Original                                                                                                                                                                                                      | Mounted Android and packed Fabric result                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [Tabs.List line 62, Left at the first tab with looping disabled](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L62)             | First stays focused through both phases.                                                                                |
| [Tabs.List line 85, Right at the last tab with looping disabled](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L85)             | Last stays focused through both phases.                                                                                 |
| [Tabs.List line 110, Right to an accessibility-disabled tab](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L110)                | Right focuses the second tab through the packed disabled-focus registration.                                            |
| [Tabs.List line 132, skip the natively disabled tab](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L132)                        | Right reaches the third tab and Left returns to the first. The middle render host uses a native button via `useRender`. |
| [ToggleGroup line 472, Home](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toggle-group/ToggleGroup.test.tsx#L472)                                          | Tab enters on One. Right twice reaches Three. Home moves Three → One, then Right reaches Two and Home moves Two → One.  |
| [ToggleGroup line 501, End](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toggle-group/ToggleGroup.test.tsx#L501)                                           | Tab enters on One. End moves One → Three, then Left reaches Two and End moves Two → Three.                              |
| [Tabs.Root line 1798, Home with manual activation](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1798)                         | Last → first, zero value changes.                                                                                       |
| [Tabs.Root line 1826, Home with automatic activation](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1826)                      | Last → first, one value change to 0.                                                                                    |
| [Tabs.Root lines 1855–1856, Home to a disabled tab, both activation modes](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1855) | Last → disabled first via `focusTarget`, zero value changes in each row.                                                |
| [Tabs.Root line 1888, End with manual activation](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1888)                          | First → last, zero value changes.                                                                                       |
| [Tabs.Root line 1916, End with automatic activation](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1916)                       | First → last, one value change to 2.                                                                                    |
| [Tabs.Root lines 1945–1946, End to a disabled tab, both activation modes](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1945)  | First → disabled last via `focusTarget`, zero value changes in each row.                                                |

Each repaired press emits exactly one `topKeyDown` on the original target with matching `key` and `code`. The captured Fabric command produces one native blur and one native focus. Release emits one `topKeyUp` on the new focus. Each Tabs.Root endpoint row receives one `Tabs.List.onKeyDown` event that is prevented after navigation. The two supplemental Tabs.List rows confirm normal wrapping and traversal to an enabled custom render host. A direct View render override tracks mounted tab tags and excludes unrelated descendants.

An unregistered button, a stock `ReactEditText` even with its tag explicitly listed, a modified key, a soft-keyboard event, Page Down, an unmatched release, and a removed registration retain the stock route. The editor moves its caret from index 2 to 0 and then to 5, with the same text. A repeated accepted down reports `repeat` and emits once per hardware phase. Arrow, Tab, Slider and filter-trigger routing have regression coverage.

The architecture uses a layout-compatible View root. App-defined roots that bypass RNBase UI's native View adapter keep stock delivery. This replay captures an API 35 Android window in the JVM and plays the records back into the packed Fabric renderer. Installed Android event transport and mount batching still need verification. Browser button identity and ToggleGroup's HTML `tabindex` are browser coverage.

## ToggleGroup directional focus

Line 413 runs public ToggleGroup and three Toggles in horizontal and vertical LTR and RTL layouts. Tab lands on One. Along the configured axis, the real focused Views follow One → Two → Three → One → Three → Two. Both cross-axis arrows leave Two focused. The window records focus before the press, after the press, after the registered React focus command, and after release. The cancellation control also exercises Tab exit, Shift+Tab reentry, Home and End. An outside arrow still moves focus between ordinary buttons. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toggle-group/ToggleGroup.test.tsx#L413)

At `3eed3e59`, horizontal RTL entered on Three. In the other three layouts Android moved focus on the first navigation arrow before Fabric could act. With the repair, all four layouts and both neighboring controls passed with React Native generic key delivery enabled and disabled. A repack that disables only the new capture prop breaks all four cases on their first cross-axis arrow and preserves the two controls and all 62 Tabs cases.

Use the [Tabs.Root exchange](tabs-roving.md#repeat-the-exchange) with both key modes for the combined replay. `RNBASE_TABS_ROVING_PHASE=pristine` captures the earlier package with its roving Tabs manager. `RNBASE_TABS_ROVING_PHASE=baseline` exercises the older endpoint-only manager in Fabric. The exact generated declaration remains partial for literal HTML `tabindex`. Installed Fabric transport, physical keyboard delivery and iOS traversal remain open. [Coverage mappings](../selection-collection-controls.cjs)

## ToggleGroup multiple transitions

The two registrations at line 311 use the same two public Toggles throughout, standalone and inside Toolbar.Group. Android Tab enters on One and Right reaches Two. Mouse activation produces the expected exclusive, multiple and exclusive selections on the original hosts. Both prop flips preserve native focus and each original ref. The last Left starts at Two and returns to One without changing selection. The replay records the stock accessibility checked state, pointer activation on release and the exact registered keyboard target. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toggle-group/ToggleGroup.test.tsx#L311)

The earlier package committed the correct selections but lost focus on mouse-down in both arrangements. The standalone group now reuses its registered composite command. Toolbar keeps its own registration and accepts the primary mouse focus request through its advertised command. A canceled value change still leaves the clicked host focused. A pointer-handler veto and touch leave that focus recovery unused. Earlier managers without the capabilities retain the stock mouse path. The inventory keeps the generated declaration partial for the literal HTML attributes and unverified installed transport, physical input and iOS traversal. [Exact mapping](../selection-collection-controls.cjs)

For the mounted exchange, use the [Toolbar command](toolbar-focus.md#repeat-the-exchange) with `RNBASE_TOOLBAR_FOCUS_FILTER='^toggle-311-'` in both Android key profiles. Set `RNBASE_TOGGLE_TRANSITIONS_MANAGER=legacy` to exercise the older managers. The version with the pointer focus call removed still commits selection but loses the mounted focus assertions.

## Repeat the exchange

Stage the two packed archives under `app/node_modules/@rnbase-ui`, as in the packed `useClick` replay. Set `fixture` to the native-conformance directory, `app` to the staged consumer and `exchange` to a writable scratch directory. Run with `RNBASE_COMPOSITE_FOCUS_PHASE=capture`, run Gradle with `--tests '*CompositeFocusTest' -PcompositeFocusExchange="$exchange"`, and run the renderer again with `RNBASE_COMPOSITE_FOCUS_PHASE=verify`. Use `RNBASE_COMPOSITE_FOCUS_PHASE=legacy` for the earlier-manager control. [Staging example](../README.md#native-useclick-phases) · [Gradle command](README.md)

```sh
export RNBASE_COMPOSITE_FOCUS_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$app"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl"
node "$fixture/__run.cjs" --testPathPattern='composite-focus-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

| Packed archive | SHA-256                                                            |
| -------------- | ------------------------------------------------------------------ |
| React          | `fbd429333660178b55b836845098cef2154fd6022c010dab06f29e969b7337e7` |
| Utils          | `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` |
