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
