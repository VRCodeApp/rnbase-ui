# Android Slider pen cancellation

With React Native 0.88.1 on a mounted Android API 35 JVM window, a stylus tip with no hardware button pressed produces `button: -1` and `buttons: 0` throughout the pointer stream. The control receives a touch event before each corresponding pointer event. The cancellation has zero pointer coordinates. The last accepted move supplies the committed value. With Android pointer dispatch at its default setting, the same stylus produces only touch events. [Android test](src/test/java/SliderPenTransportTest.java) · [Captured events](slider-pen-events.json)

The Fabric renderer replays the Android events in their recorded order and translates the target tag to the mounted public Slider.Control. An ordinary run uses the checked-in recording. With pointer dispatch enabled, the previous package committed on touch cancellation. With the repair, the Slider waits for pointer cancellation and commits 70 once. The default route still commits once on touch cancellation. The two upstream SliderControl tests also run with just the mouse or pen pointer events. OS hit testing, platform capture retargeting and delivery on an installed app remain open. [Packed Slider tests](../slider-mouse-capture.native.test.tsx)

To regenerate the recording, run the following in this directory using the same Android SDK and dependency jars as the Drawer JVM replay. Each run uses its own output path. The recording can be supplied to the normal Slider test through `RNBASE_SLIDER_PEN_EVENTS`. [JVM dependencies](README.md)

```sh
work=$(mktemp -d)
gradle --offline test --project-cache-dir "$work/cache" \
  -PbuildDirectory="$work/build" -PandroidJar="$ANDROID_JAR" \
  -PdependencyJars="$DEPENDENCY_JARS" -ProbolectricSdk="$ROBOLECTRIC_SDK" \
  -PsliderPenEvents="$work/pen.json"
RNBASE_SLIDER_PEN_EVENTS="$work/pen.json" node ../__run.cjs --testPathPattern=slider-mouse-capture
```
