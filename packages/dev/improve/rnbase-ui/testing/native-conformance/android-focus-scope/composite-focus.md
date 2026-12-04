# Tabs and ToggleGroup keyboard focus on mounted Android

The replay uses the public React Native exports from RNBase UI `d3451100` and six originals from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The pinned test blobs are `62d243eef7aafe9bc2b96371ef45cabfcbae1c65` for Tabs.List and `54c6a7d796e6c10c3a392bbde7530c3f590ec921` for ToggleGroup. The generated behavior cases retain their exact pinned titles. The eight additional cases in the packed Fabric fixture include two controls. [Packed Fabric fixture](../composite-focus-window.native.test.tsx) · [Mounted test](src/test/java/com/rnbaseui/keyboard/CompositeFocusTest.java) · [Android event receipt](composite-focus-observations.json)

| Original                                                                                                                                                                                                               | Mounted result                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Tabs.List line 62, does not wrap focus past the first tab when `loopFocus` is false](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L62) | Explicit focus reaches the first tab. Left down and up leave it there with no focus command or focus event.                                                                                                                                 |
| [Tabs.List line 85, does not wrap focus past the last tab when `loopFocus` is false](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L85)  | Explicit focus reaches the last tab. Right down and up leave it there with no focus command or focus event.                                                                                                                                 |
| [Tabs.List line 110, moves focus to a tab disabled with the `disabled` prop](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L110)         | Right dispatches the packed `focusTarget` command on the shipped disabled-focus registration. The second tab emits a genuine RN focus event and keeps focus through release.                                                                |
| [Tabs.List line 132, skips a natively disabled tab in a single keypress](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/list/TabsList.test.tsx#L132)             | Right reaches the third tab and Left returns to the first. Both events skip the disabled middle render host. The custom native button uses `useRender` with `defaultTagName: "button"`. The intrinsic HTML button remains browser coverage. |
| [ToggleGroup line 472, Home key moves focus to the first item](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toggle-group/ToggleGroup.test.tsx#L472)                 | Tab enters on One, then Right twice reaches Three. RN 0.88.1 emits `Unidentified` for `KEYCODE_MOVE_HOME` on both phases. Three keeps focus. The renderer-only continuation delivers `Home` and verifies the subsequent focus requests.     |
| [ToggleGroup line 501, End key moves focus to the last item](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toggle-group/ToggleGroup.test.tsx#L501)                   | Tab enters on One. RN 0.88.1 emits `Unidentified` for `KEYCODE_MOVE_END` on both phases. One keeps focus. The renderer-only continuation delivers `End` and verifies the subsequent focus requests.                                         |

With `loopFocus` enabled, Left wraps from first to last and Right wraps from last to first. Enabling the custom middle button makes Right reach it. Without the disabled-focus registration, the stock React View command leaves focus on the original tab without emitting a focus event. Before each command, Android's focus is still on the source after processing the key down. The native column uses the component's unstyled vertical layout, so horizontal Android focus search cannot supply the requested move.

The JVM mounts the projected hosts in an API 35 Activity, enables RN's generic key and imperative focus flags, and dispatches both key phases through the Android window. The capture boundary passes the Android focused View's tag to RN's `JSKeyDispatcher`. The fixture applies the captured commands with the stock view manager and, for the disabled tab, the manager extracted from the React archive. It records the resulting `findFocus()` and native `topFocus` and `topBlur` events. The Fabric replay feeds those events back through the shipped public components and checks the same commands and focus callbacks.

Installed Android Fabric transport, including mount batching for the disabled-focus manager, remains open. The retained `stim-app` was absent from the running devices and SDK AVD inventory. ToggleGroup's HTML `tabindex="0"` and Android Home and End translation remain open. The generated cases check the JavaScript roving highlight and both endpoint requests.

## Repeat the exchange

Stage the two packed archives in `app/node_modules/@rnbase-ui`, as in the packed `useClick` replay. Set `fixture` to the native-conformance directory, `app` to the staged consumer and `exchange` to a writable scratch directory. Run the renderer command once with `RNBASE_COMPOSITE_FOCUS_PHASE=capture` and once with `RNBASE_COMPOSITE_FOCUS_PHASE=verify`. Run Gradle between those invocations using the Android focus scope command with `--tests '*CompositeFocusTest' -PcompositeFocusExchange="$exchange"`. [Staging example](../README.md#native-useclick-phases) · [Gradle command](README.md)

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
| React          | `c480ff4b0dc538d844bf6914b15c53d55725af0f6f47efc1ebc3b93308daee00` |
| Utils          | `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` |
