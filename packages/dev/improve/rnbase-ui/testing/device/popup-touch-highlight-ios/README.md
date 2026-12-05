# Touch scrolling in popup lists on iPhone Fabric

The shared upstream test opens each popup by mouse, hovers Item 2, then delivers `pointerdown`, `pointercancel` and a touch `pointerleave` whose destination is the button outside the popup. It requires Item 2 to remain the only highlighted row. The device replay uses the original twelve 30-point rows and 100-point viewport, opens with a finger, and seeds the hover through the mounted item’s handler. All subsequent gestures reach the stock iOS ScrollView and Pressability through the simulator. [Upstream assertion](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L311-L330) · [Device fixture](App.jsx.template)

| Registered component | Pans on highlighted Item 2   | Fresh pans on Item 3          | Fresh tap after both pans                                        |
| -------------------- | ---------------------------- | ----------------------------- | ---------------------------------------------------------------- |
| Menu                 | 2 of 2 moved from 0 to 45 pt | 2 of 2 moved from 45 to 90 pt | Item 4 clicked once per trial and the popup closed               |
| Select               | 2 of 2 moved from 0 to 45 pt | 2 of 2 moved from 45 to 90 pt | Item 4 clicked and committed once per trial and the popup closed |
| Combobox             | 2 of 2 moved from 0 to 45 pt | 2 of 2 moved from 45 to 90 pt | Item 4 clicked and committed once per trial and the popup closed |

All twelve pans began with one contact and an item responder grant. The native list took over and terminated the item responder before raw `touchend`. Every pan kept Item 2 as the sole highlight and left the popup open with zero item clicks and value changes. After the first pan, Item 2 was still visible and its measured pixels were green. After the second pan, the highlighted row was above the viewport. Two fresh, unhighlighted tap controls per component each activated Item 2 once with a responder release. [Observations](observations.json) · [Menu after pan](0-after.png) · [Select after pan](2-after.png) · [Combobox after pan](4-after.png)

An extra trial repeated the second pan from the first pan’s exact screen coordinates. Menu and Select stayed at 45 pt, and Combobox reached 90 pt. The same occasional 45 pt result occurred in three of four trials using only stock React Native ScrollView and Pressable at the same coordinates. Those attempts ended with responder release and zero activations. Moving the second starting point 15 pt upward reached 90 pt in both stock control trials and in the six packed-popup trials above. [Repeat-gesture controls](controls.json)

The Select item original sends a browser `mouseup` after a touch enters an option and the opening delay expires. On iPhone, the finger drag moved the list, left selection empty and emitted zero commits. A fresh finger tap committed once. The Select root original injects a compatibility `mouseleave` after selecting an option with touch. In both iPhone tap controls, reopening Select highlighted its selected Item 2 with zero new commits. The Combobox trigger neighbors exercise concurrent primary and secondary contacts or a later mouse drag after Escape. Those sequences fall outside this single-contact scroll replay. [Select item assertion](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/item/SelectItem.test.tsx#L827-L865) · [Select root assertion](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L2163-L2199) · [Combobox trigger assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/trigger/ComboboxTrigger.test.tsx#L623-L726)

The copied React Native 0.88.1 Fabric shell ran on a disposable iPhone 17e simulator with iOS 27.2. The standalone Stim consumer loaded the menu, select, combobox and host exports from freshly packed archives at `e49c5ebb`. Its Metro source map matched 387 React and 42 utils native modules against the archives. The stock responder observer wraps Pressability’s existing signal handler and forwards the original event. The observed pans ended in raw `touchend`, with no raw `touchcancel` or W3C pointer events. The existing renderer tests cover the injected pointer sequence. Browser compatibility events, mouse delivery and installed Android touch delivery remain open. The replay held its own simulator and Metro session, which were removed and stopped after capture. [Package identity](identity.json)

## Reproduce

Verify the saved trace and screenshots with Python and Pillow.

```sh
python3 replay.py .
```

For live capture, pack both packages and pass those archives and `App.jsx.template` to the staging script for a standalone React Native 0.88.1 consumer. Run `stim start --json` from the staged app and save its output. Use a free iPhone simulator with the compiled Fabric shell `dev.improve.rnbase.fabric21dff9`. The driver opens the app through its own named agent-device session and uses the isolated Stim port. Close that session and stop Stim after capture. [Staging script](../select-ios-page-scroll/stage.py)

```sh
python3 replay.py "$output" --metro "$metro_json" --udid "$udid" \
  --session popup-touch-highlight --repetitions 2
```
