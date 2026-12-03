# Mounted Android Drawer text selection

This opt-in replay covers Android counterparts to pinned `DrawerViewport.test.tsx` lines 204 and 2150. It mounts the public Drawer from local React and Utils archives in React Native 0.88.1's JavaScript Fabric renderer. The Java fixture mounts those committed host tags and their ancestry using Android's `ReactRootView`, `ReactViewManager`, and `ReactTextViewManager`. The fixtures exchange layouts and the touch payloads generated in the current run by `JSTouchDispatcher` and `TouchesHelper`.

- **204**. An Android long press selects `bravo` at offsets 6–11 on stock selectable `ReactTextView`. A second contact on the adjacent Drawer surface leaves those exact offsets intact at down, while held, and at up. The corresponding events reach the mounted packed Drawer, which leaves the contact unprevented, requests no JS responder or native command, and stays open and stationary.
- **2150**. Robolectric's window hit test delivers down to Android's attached selection end handle. The fixture verifies that the real handle is dragging, then delivers the remaining screen-coordinate samples to the window that acquired down because Robolectric re-hit-tests each injected sample. Android extends the selected text onto the second line, and the handle window receives the complete stream while `ReactRootView` emits no touches. The packed Drawer receives that empty stream and stays stationary. The app-surface control uses the same downward displacement, crosses Drawer slop, claims the responder, translates the popup, and advances backdrop progress. Finishing the stock selection action mode clears the range and detaches the handle window.

The replay crosses the test boundary at the Fabric commit and native event transport. It uses manual Android layout. Fabric C++ mounting, Android magnifier composition and continued InputDispatcher window targeting, and the browser's DOM Selection and touch dispatch return remain outside this replay. The two rows stay outside the renderer pass count. [Android device captures](../../device/drawer-android-selection/README.md) · [iOS comparison](../../device/drawer-ios-text-selection/report.md)

Run from the repository root after `vp run pack:rn`. Use JDK 17, Gradle 9.4.1, Robolectric 4.14.1's instrumented API 35 jar, and the same Android SDK and RN 0.88.1 Debug AAR classes and dependencies as the [Android wheel JVM fixture](../android-number-field-wheel/README.md). Set `GRADLE` if the executable is outside `PATH`.

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run-drawer-selection.cjs \
  npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz \
  npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz \
  "$ANDROID_HOME/platforms/android-35/android.jar" "$dependency_jars" "$instrumented_sdk_dir"
```
