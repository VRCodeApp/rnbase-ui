# Android same-frame popup focus

This JVM replay covers the Android trap variant of the pinned FloatingFocusManager declaration at line 982. The renderer test in the parent directory checks that opening the public Dialog mounts the three controls under the armed trap and closing it disarms the scope.

Gradle extracts the shipped `RnbaseHardwareKeyScope` and `RnbaseDialogKeyboard` from a packed React tarball. Robolectric mounts three stock React Android View hosts and the scope in an API 35 Activity. Key dispatch consumes Tab from Three to One and Shift+Tab from One to Three with the main looper paused. The sequence then visits Two and Three. Each key down immediately changes the focused View, and each key up preserves it. The clock stays fixed while the test checks the Choreographer animation queue after every action. Android can still schedule drawing for a focus change.

The controls check the ordinary modal mode with an outside focus destination and an actual missing-target focus retry. The retry adds an animation callback, and changing mode removes it. This confirms that the queue assertion can detect a pending focus frame.

Run the standalone Java test using Gradle 9.4.1 and JDK 17. Provide the API 35 SDK jar and the Robolectric 4.14.1 instrumented API 35 jar directory. The dependency directory contains the React Android 0.88.1 Debug AAR's classes jar, an existing `R.jar` with the React resource classes, Kotlin stdlib 2.2.21, Guava 33.4.8-jre, and the classes jars from AndroidX Core 1.17.0, AppCompat 1.7.1, Test Monitor 1.7.2, and Espresso Idling Resource 3.6.1. Robolectric and JUnit use the local Gradle cache.

```sh
gradle --offline --no-daemon -p packages/dev/improve/rnbase-ui/testing/native-conformance/android-focus-scope test \
  -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

The JVM replay establishes dispatched focus in the mounted Android model. Physical key delivery through a Fabric Activity, native drawing and screen readers, default modal window traversal, and the browser's DOM focus guards remain separate assertions.
