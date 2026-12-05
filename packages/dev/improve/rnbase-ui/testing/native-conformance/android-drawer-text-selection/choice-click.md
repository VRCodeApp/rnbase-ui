# Android choice click propagation

Checkbox, Switch, and Radio expose a single activation to the caller. The upstream tests dispatch a click to the child and assert both the ancestor's callback count and the child's checked state. Each case runs with the default root and a supplied button. The native replay uses a stock View ancestor with capture and bubble listeners. [Fabric replay](../choice-click-fabric.native.test.tsx)

| Input delivered to Fabric                                                | Child activation | Ancestor click with ordinary child | Ancestor click when child stops propagation |
| ------------------------------------------------------------------------ | ---------------: | ---------------------------------: | ------------------------------------------: |
| Discrete click on the control                                            |                1 |                                  1 |                                           0 |
| Primary mouse click with Android pointer events enabled                  |                1 |                                  1 |                                           0 |
| Primary mouse click with Android pointer events at their default setting |                1 |                                  0 |                                           0 |

The mounted Android API 35 JVM test sends a mouse down and up through React Native 0.88.1's touch and pointer dispatchers. With pointer events enabled, Android sends the touch release before a pointer up and compatibility click. The release and click carry the same target tag, contact ID and timestamp. Pressability activates the control on the release and skips a second activation for the pointer-backed click. Previously, stopping propagation in the child's callback still let that later click reach the ancestor. The native button now carries the stopped state to that one matching event. The ordinary discrete click still bubbles as the same Fabric event through capture and bubble. [Android transport test](src/test/java/ChoiceClickTransportTest.java) · [Recorded payloads](choice-click-events.json)

The positive upstream declarations remain partial because the default Android mouse transport sends no click to a plain View ancestor. The three stopped-propagation declarations now check all original assertions in both render variants. On the iPhone simulator, all twelve finger taps activated the child once and the plain ancestor received only the touch sequence. A bare Pressable gave the same result. Installed Android mouse delivery remains open. [iPhone tap replay](../../device/choice-click-ios/README.md)

To regenerate the mouse recording, run the following from this directory using the dependencies listed in the Android fixture guide. The Java test checks the phase order and release identity. The Fabric test accepts the fresh file through `RNBASE_CHOICE_CLICK_EVENTS`. [JVM setup](README.md)

```sh
work=$(mktemp -d)
gradle --offline test --project-cache-dir "$work/cache" \
  -PbuildDirectory="$work/build" -PandroidJar="$ANDROID_JAR" \
  -PdependencyJars="$DEPENDENCY_JARS" -ProbolectricSdk="$ROBOLECTRIC_SDK" \
  -PchoiceClickEvents="$work/events.json"
RNBASE_CHOICE_CLICK_EVENTS="$work/events.json" node ../__run.cjs --testPathPattern=choice-click-fabric
```

The NumberField replay uses the same Android mouse dispatcher. Add `-PstepperPointerEvents="$work/modifiers.json"` to the Gradle invocation to capture plain, Shift and Alt mouse presses and stock keyboard events from focused Android views. Set `RNBASE_CHOICE_CLICK_EVENTS="$work/events.json"` and `RNBASE_STEPPER_POINTER_EVENTS="$work/modifiers.json"` when running `number-field-pointer-hold.native.test.tsx`. The JavaScript Fabric renderer retargets each payload to its mounted stock host. It checks the value at pointer-down, three successive hold ticks, release after a veto, and the single change produced by a complete Android mouse click. [NumberField replay](../number-field-pointer-hold.native.test.tsx)

## Mouse release modifiers

The Android API 35 exchange covers the pinned `CheckboxRoot.test.tsx:293`, `SwitchRoot.test.tsx:248`, and `RadioGroup.test.tsx:54` Shift+click declarations. React Native's touch payload omits the modifier bits. The packaged Java module reads them from the originating mouse release and the packed controls include them in the change callback. Holding Shift or pressing it between down and up reports `shiftKey: true`. Releasing Shift before up or clicking without a modifier reports `false`. The tests also check Control, Alt and Meta, a finger tap, Space, vetoed changes, and ancestor click propagation. [Fabric assertions](../choice-modifier-fabric.native.test.tsx) · [Android assertions](src/choiceModifiers/java/ChoiceModifierTest.java)

For each of the three originals the Activity receives left Shift down, a coordinate mouse press and release, then left Shift up. The fixture supplies the Activity's observed modifier state on both mouse events because injected Android events carry their own meta state. With default dispatch and with pointer events enabled, the public change handler returns the event details once and its returned event still reports Shift. Forcing the packed release event's Shift bit off fails exactly the three original tests in a nine-test comparison. Forcing it on fails the six plain-click and released-Shift controls.

The Java fixture uses the RN 0.88.1 legacy package delegate and checks the blocking synchronous method descriptor. It mounts the surface and host tags supplied by ReactFabric in an Android Activity, uses the real Fabric, touch and pointer dispatchers, and returns the resulting payloads and synchronous lookup results to the same packed controls. The JVM substitutes for JNI map allocation and frame scheduling, and records delivery at the event emitter. Live Hermes/JNI, native Fabric mounting, installed Android input, iOS mouse input and browser delivery remain outside this test.

Build and pack with `vp run pack:rn`, then run from the repository root with the dependencies in the [JVM setup](README.md). The runner writes a JSON receipt with the two archive hashes. Set `RNBASE_CHOICE_MODIFIER_RECORDING` to regenerate the checked-in, normalized fixture used by the ordinary native suite. [Offline event fixture](choice-modifier-events.json)

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run-choice-modifiers.cjs \
  npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz \
  npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz \
  "$ANDROID_HOME/platforms/android-35/android.jar" "$dependency_jars" "$instrumented_sdk_dir"
```
