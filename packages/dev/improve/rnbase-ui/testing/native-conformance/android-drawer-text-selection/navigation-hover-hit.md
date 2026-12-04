# NavigationMenu hover on Android

The public packed menu keeps the active panel open while the mouse travels toward it, even when Android targets a sibling trigger or a separate view between the trigger and panel. The unrelated view receives its own pointer enter. A direct move to a sibling outside the corridor switches panels, and a stationary pointer in the corridor lets the ordinary close timeout expire.

Android emits the leave for the old trigger with `clientX=135` and `offsetX=7` from the newly hit sibling. Starting the hover corridor at that sample and treating its offset as trigger-local used to protect even a direct move outside the corridor. The native root now compares surface-relative input with the trigger and panel geometry, starting the corridor at the trigger edge. The menu also observes the enclosing PortalHost's pointer moves during the corridor crossing. That keeps the close timeout from expiring when a move targets a view outside the menu's own subtree. The host's hit-testing props and the unrelated view's handlers are preserved.

| Pinned upstream row                      | Android assertion                                                                                                                                                                          | Browser assertions                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `NavigationMenuRoot.webkit.test.tsx:104` | Hover opens the top-level popup. The active panel survives crossing a sibling trigger and a neighboring view. The pointer reaches the active panel's link.                                 | WebKit gives the top-level list `pointer-events: none` and leaves the document body style empty. |
| `NavigationMenuRoot.webkit.test.tsx:120` | The default-open inline submenu survives the same crossing inside the parent popup. An adjacent view in the parent panel receives pointer enter, and the pointer reaches the submenu link. | WebKit gives the inline list `pointer-events: none` and leaves the document body style empty.    |

The two declarations are `dedicated-partial` in the native inventory. The existing non-WebKit renderer mappings continue to cover four traversal directions, trigger switches, pointer-down reset, custom list props and trigger removal. [Native tests](../navigation-menu-hover-requests.native.test.tsx)

## Reproduce the packed comparison

Use Gradle 9.4.1, the Android JVM dependencies, and React and utils tarballs from `vp run pack:rn`. The runner writes the archive hashes and results for the two exact upstream rows. Pass the parent archives to reproduce the two early dismissals and two suppressed off-path switches. Both stationary controls pass against the parent. [Android JVM dependencies](README.md)

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run-navigation-hover-hit.cjs \
  "$react_tarball" "$utils_tarball" \
  "$ANDROID_HOME/platforms/android-35/android.jar" "$dependency_jars" "$instrumented_sdk_dir"
```

The JVM test projects the current stock ReactFabric view tree into an Android API 35 Activity with a nonzero surface origin. It enables React Native 0.88.1's pointer events, applies the committed view props and explicit fixture bounds, and sends mouse hover moves through stock `ReactRootView`, `JSPointerDispatcher` and `TouchTargetHelper`. Jest dispatches the emitted payloads to the matching committed Fabric hosts and reads their resulting public state. The JVM fixture provides Robolectric's missing mouse cursor coordinates and replaces JNI event-map allocation and transport. The layout fixture supplies the same bounds to both halves. Installed Fabric mounting and input delivery, iOS, and WebKit remain outside the JVM replay. [JVM test](src/test/java/NavigationMenuHoverTest.java)

The ordinary native suite replays the checked-in Android recording. Set `RNBASE_NAVIGATION_HOVER_RECORDING` to capture a fresh successful exchange for that fixture, then run `vp fmt` on the recording. [Android recording](navigation-hover-hit-events.json)
