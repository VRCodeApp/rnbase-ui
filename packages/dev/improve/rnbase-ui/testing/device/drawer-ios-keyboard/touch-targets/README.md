# Drawer keyboard taps and lift targets on the retained iPhone

The public packed Drawer ran in the retained iPhone 17e simulator with iOS 27.2 and React Native 0.88.1 Fabric. Agent-device delivered coordinate taps and a short diagonal gesture. The passive UIKit observer recorded the original touch delivery view, a separate hit test at each contact point, UIKit first responder, keyboard layout, and the actual scroll view's content and offset. The probe never claims the gesture. [Pinned upstream tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx) · [Recorded observations](observations.json)

| Pinned original                                                                | Retained UIKit result                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1023, “activates an item on the first tap while the keyboard is open”          | One tap on the direct popup item at (108, 150) and one tap on the scrolled item at (268, 488) each activate once. Both hit the same item at down and lift with the 328-point software keyboard open at y=516. The stock editor remains first responder during activation. The consumer then blurs it and the keyboard hides.                                     |
| 1270, “preserves native taps that lift over a neighboring interactive element” | Down at (174, 300) hits the editor. Lift at (179, 305) hits the item, while UIKit still delivers the touch to the starting editor. The editor receives stock focus and opens the keyboard, and the item records zero activations. The identical plain control without Drawer does the same. A separate tap at (268, 300) activates the item in each arrangement. |
| 1389, “preserves native taps on disabled inputs”                               | A tap at (96, 300) over the disabled `RCTUITextField` reaches the enclosing surface. The field stays without first responder, keyboard or activation. The editable control at the same point receives first responder and shows the keyboard.                                                                                                                    |
| 1434, “preserves native taps on disabled textareas”                            | At the same coordinates the noneditable `RCTUITextView` takes native first responder without an RN focus callback, keyboard, activation or Drawer scroll request. Its editable counterpart reports focus and opens the keyboard.                                                                                                                                 |

The first item taps lasted about 67 ms. The activate callbacks came before the editor blur callbacks by 17–18 ms. In the scrolled case, the body stayed at offset 312 with content height 999 through lift and activation. After blur, UIKit clamped the offset to 20 as content height returned to 695. The 304 points of temporary slack matched the occupied part of the body. The direct popup uses its consumer's measured keyboard height to position the item, independently of ScrollView slack.

The single-member fault changes the default ScrollView keyboard tap policy from `handled` to `never`. The first touch still hits the same item at (268, 488), with the same keyboard frame, offset and slack. It blurs the editor and hides the keyboard without activating. An independent tap at the now-settled item position activates it. The corresponding packed renderer control fails only the original first-tap test among the four scoped rows.

These observations extend the four existing dedicated-partial rows. UIKit's first responder behavior in the cross-lift and noneditable multiline cases is visible in the receipt. The DOM's elementFromPoint lookup, touchend.defaultPrevented, focus-call and synthetic click assertions, browser mouse compatibility sequence, and literal CSS inset are outside the native replay. The measured native results required no product change. The matched package passed 151 focused renderer checks and strict native fixture types.

| Archive                | SHA-256                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| Matched React          | `0728420733998d63b9712bed3a25ddc0638118fc155c13f7457b5aa2ded90de2` |
| Tap-policy fault React | `a0feb11cbda361ebbe9a684d8d2d6d050c6007a8b26138de5a59a55e8c235c2a` |
| Both Utils             | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Both active Metro source maps match the staged fixture and archived native modules. Each capture verifies the retained binary, debug library, Info.plist and original app preferences. The capture restores the software-keyboard setting it changed, checks the pasteboard and eight preference domains, stops its Metro server and releases the iPhone in Shutdown.

## Replay

Use source `6c48eb5a208e923493516c5d6288f71cab43eec4`, the pinned Base UI revision and the allocated retained simulator. Follow the [staging workflow](../README.md#replay) with this directory's `App.jsx.template`. Give the two lanes separate Metro ports and use Python 3.12 or later for archive staging. Set `evidence` to this directory, `testing` to the testing root, `seed_modules` to the retained Expo-free React Native consumer's existing modules and `run` to an empty capture root.

```sh
mkdir -p "$run/archives" "$run/final"
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
ln -s "$run/archives" "$run/final/archives"
python3 "$evidence/fault.py" "$run/archives" "$run/fault/archives"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.0 \
  -isysroot "$sdk" -fobjc-arc -fblocks -dynamiclib -framework UIKit \
  -framework Foundation -framework CoreGraphics "$evidence/probe.m" -o "$run/final/drawer-touch-probe.dylib"
xcrun --sdk macosx clang -fobjc-arc -framework Foundation "$evidence/../simulator-keyboard.m" \
  -o "$run/final/simulator-keyboard"
cp "$run/final/drawer-touch-probe.dylib" "$run/final/simulator-keyboard" "$run/fault/"
for lane in "$run/final" "$run/fault"; do
  python3 "$testing/device/select-ios-page-scroll/stage.py" \
    "$seed_modules" "$lane/archives" "$lane/app" "$evidence/App.jsx.template"
done
(cd "$run/final/app" && STIM_METRO_PORT="$matched_port" STIM_METRO_CACHE="$run/final/metro-cache" \
  stim start --wait 40 --json) > "$run/final/metro.json"
python3 "$evidence/capture.py" "$run/final" --udid "$udid"
(cd "$run/fault/app" && STIM_METRO_PORT="$fault_port" STIM_METRO_CACHE="$run/fault/metro-cache" \
  stim start --wait 40 --json) > "$run/fault/metro.json"
RNBASE_DRAWER_TOUCH_FAULT=1 python3 "$evidence/capture.py" "$run/fault" --udid "$udid"

python3 "$evidence/verify.py" --record "$run"
python3 "$evidence/verify.py" --raw-run "$run"
```

The verifier also checks the committed receipt offline without arguments.
