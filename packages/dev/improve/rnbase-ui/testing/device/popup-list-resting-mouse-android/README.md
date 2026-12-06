# Popup list navigation under a stationary mouse

This fixture opens a public Menu, Select or Combobox with a primary mouse click on Android. It replays the stationary mouse test at line 417 of the shared popup list suite. The three registrations are ComboboxRoot line 275, MenuRoot line 427 and SelectRoot line 464. [Upstream test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L417) · [Installed observations](observations.json)

With React Native pointer dispatch enabled, hovering Item 1 highlights it. Eight Android Down arrows advance to Item 9. The list scrolls 200 points, enough to put Item 8 under the original mouse coordinates. Sampling those coordinates again leaves Item 9 highlighted. Moving four screen pixels within Item 8 transfers the highlight to it. The driver reads the highlight on the mounted item, the offset from the public scroll callback and the row bounds from Android.

With stock pointer dispatch, Android delivers no idle move to the item handlers. The keyboard check starts with an empty highlight after the mouse opens the popup. The first Down arrow highlights Item 0. Nine more reach Item 9 at offset 200. On the parent revision, Menu highlighted Item 0 before any key and Select failed to highlight Item 0 after the first key. Both triggers now identify the primary mouse responder press by its native surface, target and pointer. A finger press retains its touch classification.

## Reproduce on an emulator

Use an API 36 emulator, React Native 0.88.1, the two packed libraries and their linked Android module. Use the scene as the app entry and serve it with Stim. Run the driver once with stock pointer dispatch and once with a debug host that enables `ReactFeatureFlags.dispatchPointerEvents`. Each invocation requires a fresh evidence directory. The driver uses JDK 17, Android SDK build tools 36.0.0 and agent-device. [Scene](App.jsx.template) · [Replay driver](replay.py)

```sh
python3 replay.py --stock --serial "$SERIAL" --app "$APP_ID" --metro-port "$PORT" --evidence stock
python3 replay.py --serial "$SERIAL" --app "$APP_ID" --metro-port "$PORT" --evidence pointer
```

The separate Android Window fixture records the native boundary events. The Chromium and WebKit event sequences remain open in the catalog. [Window replay](../../native-conformance/android-focus-scope/popup-list-scroll.md)
