# Mounted Android Drawer text selection

This opt-in replay covers Android counterparts to pinned `DrawerViewport.test.tsx` lines 204 and 2150. It mounts the public Drawer from local React and Utils archives in React Native 0.88.1's JavaScript Fabric renderer. The Java fixture mounts those committed host tags and their ancestry using Android's `ReactRootView`, `ReactViewManager`, and `ReactTextViewManager`. The fixtures exchange layouts and the touch payloads generated in the current run by `JSTouchDispatcher` and `TouchesHelper`.

- **204**. An Android long press selects `bravo` at offsets 6–11 on stock selectable `ReactTextView`. A second contact on the adjacent Drawer surface leaves those exact offsets intact at down, while held, and at up. The corresponding events reach the mounted packed Drawer, which leaves the contact unprevented, requests no JS responder or native command, and stays open and stationary.
- **2150**. Robolectric's window hit test delivers down to Android's attached selection end handle. The fixture verifies that the real handle is dragging, then delivers the remaining screen-coordinate samples to the window that acquired down because Robolectric re-hit-tests each injected sample. Android extends the selected text onto the second line, and the handle window receives the complete stream while `ReactRootView` emits no touches. The packed Drawer receives that empty stream and stays stationary. The app-surface control uses the same downward displacement, crosses Drawer slop, claims the responder, translates the popup, and advances backdrop progress. Finishing the stock selection action mode clears the range and detaches the handle window.

The replay crosses the test boundary at the Fabric commit and native event transport. It uses manual Android layout. Fabric C++ mounting, Android magnifier composition and continued InputDispatcher window targeting, and the browser's DOM Selection and touch dispatch return remain outside this replay. The two rows stay outside the renderer pass count. [Android device captures](../../device/drawer-android-selection/README.md) · [iOS comparison](../../device/drawer-ios-text-selection/report.md)

## Primary mouse selection

Pinned lines 101 and 154 exercise mouse down on Popup with a document Range inside or outside it. The Android replay first selects `bravo` (offsets 6–11) on each stock `ReactTextView` with a primary mouse drag on the Text itself. A separate primary mouse drag starts on an exposed part of the committed Popup host and travels 40 px. Android keeps focus and the same selected offsets and text on either owner at down, both moves, up and after settling. A matching drag on a plain outside View retains the range and stays outside the Drawer handlers. A direct mouse click on either selected Text collapses its range.

Android delivers the default mouse contact through `JSTouchDispatcher` as start, two moves and end. Those payloads carry no pointer type. The opt-in `JSPointerDispatcher` adds mouse PointerEvents with the primary button transition and a click at release. The public packed Viewport receives the compatibility stream in both modes and the PointerEvents when enabled. It claims the drag on movement, translates the Popup and settles it open on release. The two browser DOM assertions retain their browser-only status. The JVM replay supplies Robolectric's missing mouse cursor coordinates from the same single pointer and replays native event payloads into the committed JS tree. The Android and JavaScript halves exchange host tags and events. Live Fabric command application and physical mouse delivery remain outside the replay.

Run from the repository root after `vp run pack:rn`. Use JDK 17, Gradle 9.4.1, Robolectric 4.14.1's instrumented API 35 jar, and the same Android SDK and RN 0.88.1 Debug AAR classes and dependencies as the [Android wheel JVM fixture](../android-number-field-wheel/README.md). Set `GRADLE` if the executable is outside `PATH`.

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run-drawer-selection.cjs \
  npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz \
  npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz \
  "$ANDROID_HOME/platforms/android-35/android.jar" "$dependency_jars" "$instrumented_sdk_dir"
```
