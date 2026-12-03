# Android ScrollArea scrollbar wheel replay

The retained React Native 0.88.1 Fabric app on `stim-app` (API 36) loaded the public native ScrollArea and DirectionProvider exports from local archives. `UIManager.hasViewManagerConfig("RnbaseScrollAreaWheel")` returned `false`. Its stock Android behavior supplies the baseline for how a real mouse-source event reaches the viewport and the ancestor. The retained NumberField replay used the same input command and likewise observed stock ancestor scrolling when its optional bridge was unavailable. [NumberField transport evidence](../number-field/README.md)

| Event over the measured track                                 | Retained APK result in logical points                        |
| ------------------------------------------------------------- | ------------------------------------------------------------ |
| Vertical `VSCROLL,-1` from 400                                | Viewport moved to 464                                        |
| Vertical `VSCROLL,-1` from 800                                | Viewport stayed at 800 and the ancestor moved from 0 to 64   |
| RTL horizontal `HSCROLL,1` from physical 800                  | Viewport stayed at the RTL start                             |
| RTL horizontal `HSCROLL,-1` from physical 800                 | Viewport moved left to physical 736                          |
| `VSCROLL,-1` over the horizontal track with both axes enabled | The vertical viewport behind the track moved from 400 to 464 |
| Single-contact upward pan inside that viewport                | The vertical viewport moved from 464 to 512.38               |

The last wheel case distinguishes stock fallback from the optional bridge. The mounted JVM replay routes that tick to the ancestor and keeps the vertical viewport behind the horizontal track at 400. Match the signs of Android's default scrolling when synthesizing the pinned 50-point displacements. Horizontal Android wheel values increase physical X, and vertical Android wheel values decrease physical Y. RTL uses physical X in `[0, 800]`, with X=800 at the logical start.

## Replay the retained app

Stage the candidate with the [NumberField archive staging script](../number-field/stage.sh) and replace staged `App.jsx` with [App.jsx.template](App.jsx.template). The replacement uses the same Metro resolver and React Native entry. Start the staged app's Metro with `stim start --json` and open `com.helloworld` through agent-device using the assigned emulator serial, `--metro-host 10.0.2.2`, the reported Metro port and `--no-test-ime`. Read `Wheel track` bounds from the current snapshot before each injection. The fixture logs `transport`, `viewport`, and `ancestor` records.

```sh
adb -s "$serial" shell input mouse scroll "$x" "$y" --axis VSCROLL,-1
adb -s "$serial" shell input mouse scroll "$x" "$y" --axis HSCROLL,-1
```

Select **vertical**, **rtl** or **both**, then use the corresponding **Set** button to establish the offset. The ancestor can move the track onscreen, so recalculate its bounds when repeating the command. Use agent-device `gesture pan` inside the viewport for the touch control. Capture the installed APK digest, development server preference, keyboard and reverse mappings before opening the app and compare them after restoring the settings. The staged native JavaScript used for the two-axis check matches the JVM archive. The installed APK digest matched throughout. [Measured offsets and digests](retained.json)

The emulator verifies generic mouse delivery and stock fallback. The [mounted JVM and packed-renderer replay](../../native-conformance/android-number-field-wheel/README.md#scrollarea-scrollbar-wheel) covers the new manager at every pinned position, both axes, modifiers and scrolling state. The retained app has no installed transport for the new direct event.
