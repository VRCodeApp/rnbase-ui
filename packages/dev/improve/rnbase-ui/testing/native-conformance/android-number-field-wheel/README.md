# Android NumberField wheel dispatch

The Android manager attaches a generic-motion listener to the existing stock `ReactEditText` when a mounted public NumberField opts in. The registration is an absolute, zero-size sibling. Android hit-testing and the editor's native focus determine ownership. Accepted mouse scroll events are consumed before parent scroll. The packed NumberField applies its existing step, modifier, bounds and veto rules and reports the `wheel` change and commit reasons. A canceled value or a boundary no-op emits no commit. The native scroll remains consumed, matching the order of the pinned browser listener.

Other controls retain their native behavior. An editor without focus, a locked or unregistered editor, a disconnected React instance, a plain horizontal gesture, and Ctrl wheel leave generic motion to Android. The capability check also preserves stock scrolling on older binaries. A Shift gesture can use a dominant horizontal axis. The bridge requires Android's mouse input source and a stock ReactEditText. Android provides one generic-motion listener slot, and a separate native integration occupying that slot is outside the supported host contract.

## JVM and packed replay

Robolectric API 35 mounts the packed view manager, two React Native 0.88.1 `ReactEditText` hosts and a stock Android `ScrollView`. It dispatches Android `MotionEvent` instances through the parent, checks the real focus, selection and scroll state, and captures the direct event. The fixture supplies mouse cursor coordinates to fill a gap in Robolectric's MotionEvent shadow and substitutes React's event transport and JNI map factory. The [recorded payloads](wheel-events.json) feed the public packed renderer tests for the original assertion at NumberFieldRoot line 307 and seven enabled wheel-scrubbing scenarios. The latter cover ordinary and modified notches, cross-axis noise, callback counts after blur, clamping and synchronization after a replacement text edit. The Android fixture verifies that each accepted vector leaves the scroll parent stationary. For each of the six excluded wheel scenarios the parent ScrollView recorded exactly one generic-motion callback per sample and the React dispatcher recorded zero. The public renderer also checks which input configurations register the wheel handler. Physical delivery, browser zoom and an end-to-end clipboard replacement followed by a wheel notch are still open. [Parent event captures](wheel-parent-events.json) A second renderer test mounts the component with the wheel manager absent.

Use Gradle 9.4.1, JDK 17, a compiled API 35 SDK jar, and the Robolectric 4.14.1 instrumented API 35 jar. The dependency directory contains the RN 0.88.1 Debug AAR's classes and the React and AndroidX `R` classes generated from the AAR symbol tables. Its other jars include Kotlin stdlib, Guava, AndroidX AppCompat and resources, Core, Annotation, Collection, CustomView, Autofill, Emoji2 and its views helper, Tracing, Test Monitor and Espresso Idling Resource, plus the RN Fresco fbcore, fbjni, infer-annotation and SoLoader dependencies.

```sh
gradle --offline --no-daemon -p packages/dev/improve/rnbase-ui/testing/native-conformance/android-number-field-wheel test \
  -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Compare `build/wheel-events.json` and `build/wheel-parent-events.json` against their checked-in payloads and run the `number-field-wheel` native conformance suites against the same React and utils archives. Event ticks are non-coalescing. The device evidence from the older retained APK is [preserved separately](../../device/number-field/transports-evidence.json). Physical delivery from a connected mouse through a rebuilt Fabric app and its JS event queue remains unverified.
