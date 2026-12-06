# Keyboard input during a retained filter popup exit on Android

Menu and Select each register the shared filter helper at Base UI revision `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Line 364 tries ArrowDown, ArrowUp, Enter and End after Escape. Line 385 types `m` with an empty query and with `al`. The fixture uses the three original text children, Alpha, Beta and Gamma. It retains the public popup with `preventUnmountOnClose()` and releases it at the end of a ten-second linear opacity animation driven by React Native. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/filterablePopupConformanceTests.tsx#L349-L411) · [Fixture](App.jsx.template)

A hardware Tab reached the stock trigger whenever it lacked focus. ArrowDown opened the popup once with reason `list-navigation` and highlighted Alpha. Escape requested one close with reason `escape-key`. The Android Activity still reported the same focused `ReactEditText` by Java identity and Fabric tag. During the exit, a native layout event confirmed the width set by the popup's public `ending` state. The width of the trigger and height of each item exposed their public open and highlighted states to the Android accessibility snapshot.

All twelve inputs preserved the editor, its value, the visible options and the highlight present at close. They produced zero native text changes, filter changes, activations or additional open requests. The empty query showed all three options and `al` showed Alpha. For each family the empty-query typing case also waited for the animation to finish, reopened the popup and typed `b`. A different editor took focus, emitted the native edit and the `input-change` callback, and displayed Beta alone. [Recorded results and package identities](observations.json)

Passing `false` for the `heldEditor` argument in the native read-only registration in the packed `MenuInput.native.js` made both Menu typing cases fail. The editor reported a native change to `m` or `alm` before React restored the controlled value. The Select prefilled control still passed. The matched and modified runs used the same emulator host, Utils archive and fixture. The separate API 35 Window replay checks the native accessibility state description and splits the key phases. The installed run measures Android emulator keyboard dispatch. Browser DOM attributes, CSS animation timing, physical keyboards, IME composition, and iOS delivery have separate coverage requirements. [JVM comparison](../../native-conformance/android-focus-scope/retained-filter-editor-keys.md)

## Reproduce

Use a staging app with the matched public React and Utils tarballs, a recorded Metro resolver, and the Android deep-link scheme `rnbasee2e`. The existing Menu navigation emulator host supplies this configuration. Copy the fixture to the staged app as `App.jsx`, start Metro with Stim, and open the installed debug app with agent-device using the assigned Metro host and port. The driver sends Android key events to that emulator and reads its accessibility tree with agent-device. [Emulator host](../upstream-e2e/menu-router-android.md)

```sh
python3 replay-android.py --app "$staged_app" --metro "$metro_json" \
  --evidence "$new_output_directory" --serial "$emulator_serial" \
  --session "$device_session" --bundle-id "$app_id"
```

The output includes the public focus tag, native View identity, layouts, visible options and callbacks for each case. The driver checks Metro's source map against the staged fixture and the archive members used by both input components.
