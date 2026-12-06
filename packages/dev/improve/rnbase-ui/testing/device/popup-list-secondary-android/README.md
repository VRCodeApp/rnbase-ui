# Secondary clicks on popup lists

A secondary mouse click on a closed Menu, Select or Combobox leaves it closed. Once the list is open, a secondary click on Item 2 keeps it open and delivers zero activation and value-change callbacks. Android timestamps recorded before each primary click show that the preceding secondary gesture produced no open or item callback. The same coordinates accept a primary click. The three upstream declarations are ComboboxRoot line 275, MenuRoot line 427 and SelectRoot line 464, all registered from line 401 of `popupListConformanceTests.tsx`. The renderer also checks the trigger's expanded accessibility state. [Installed observations](observations.json) · [Shared renderer tests](../../native-conformance/shared-list.native.test.tsx)

The API 36 emulator ran React Native 0.88.1 with Fabric. Android injected a mouse down and up at the visible center of the trigger or row. With React Native pointer dispatch enabled, the app recorded button 2 and then button 0 at each target. With stock pointer dispatch disabled, the same four gestures reached the Android window through the responder path. Menu and Select opened once with `trigger-press`, and Combobox opened once with `input-press`. All three closed once with `item-press` after the final primary click. Select and Combobox each committed Item 2 once. Android may show its own Autofill menu on a secondary editor click. The driver dismisses that menu separately before checking Combobox. [Fixture](App.jsx.template) · [Android input driver](SecondaryClickTest.java)

On the parent revision, a secondary click opened each of the three components. Restoring just the parent's button handler reproduced that opening for Menu and Select and made a secondary item click close Combobox. Restoring just the parent's editor handler made a secondary editor press open Combobox while Menu and Select still passed. The repaired button handler filters the responder release. ContextMenu retains the independent pointer-up path used to select a row after a drag.

## Replaying on an emulator

Stage the two public tarballs in a React Native 0.88.1 debug host linked to the package's Android module. Use the fixture as the app entry and start Metro with Stim. With the app installed on the reserved API 36 emulator, run the driver once for each host configuration. Supply `--pointer-events` for a host built with `ReactFeatureFlags.dispatchPointerEvents` enabled. The driver uses the Android SDK, JDK 17, agent-device, and a new evidence directory for each run. It records the bounds and the application's callback sequence independently. [Replay driver](replay.py)

```sh
python3 replay.py --serial "$SERIAL" --metro-port "$PORT" --app "$APP_ID" --evidence stock
python3 replay.py --serial "$SERIAL" --metro-port "$PORT" --app "$APP_ID" --pointer-events --evidence pointer
```
