# Retained iPhone Drawer inline blur

Base UI's “clears keyboard state when a tapped input blurs itself” starts with a mocked 800-point window and 500-point VisualViewport. Its open nonmodal Drawer has a 420-point scroll area, a 900-point leading filler, a single tail input and 20 points of authored bottom padding. It resolves the touch target through a stub of `document.elementFromPoint`, blurs the input inside target `focusin` and advances three frames. The original checks lost focus, a CSS keyboard inset of zero, retained bottom padding of 20px and cleared CSS scroll padding. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx#L2599)

The retained React Native 0.88.1 Fabric app mounts the public Drawer and a stock ScrollView with matching scroll height, filler and authored padding. A separate TextInput opens the real keyboard. The outside seed gives the tail editor zero starting slack. The inside seed gives the same scroll body an existing spacer before the callback blurs the tail editor. Each mounting arrangement also has a target that leaves focus alone. The simulator fixture scrolls to expose a tappable strip of the input above the keyboard, since the original browser hit lookup is stubbed even when the input rectangle is obscured. [Fixture](App.jsx.template)

The adjacent line 2537 redirects focus to a separate browser button without a scroll body. Line 2700 focuses its tail input programmatically and then changes the destination bounds. Both corresponding renderer cases ran. Their exact behaviors are separate from this retained touch fixture. [Redirect original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx#L2537) · [Changing destination original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx#L2700)

## UIKit result

An agent-device coordinate tap at (186, 504) reached the same tail editor at both touch phases in every matched scene. The 328-point keyboard remained visible at y=516 through lift. The native observer recorded the real first responder as UIKit's `UIFieldEditor` belonging to the backing `RCTUITextField`, along with the field's editing notifications. In the two blur scenes the target began editing 9 and 14 ms after lift. The React focus callback and its blur request shared the same millisecond at 78 and 81 ms after lift. UIKit ended editing at 95 and 102 ms. The software keyboard had not finished hiding at either end-edit notification.

| Matched path              | Scroll offset | Content height | Measured spacer and focus                                                                                                          |
| ------------------------- | ------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Outside seed, inline blur | 540 → 540     | 960 → 960      | No spacer appeared. First responder cleared and the keyboard hid.                                                                  |
| Inside seed, inline blur  | 540 → 540     | 996 → 960      | The 36-point spacer was gone at the 104 ms layout sample, with the keyboard still present. UIKit reported keyboard hide at 494 ms. |
| Outside seed, keep focus  | 540 → 564     | 960 → 996      | The editor stayed focused with the keyboard open. Drawer added 36 points of slack and issued one scroll command.                   |
| Inside seed, keep focus   | 540 → 564     | 996 → 996      | The editor stayed focused with the keyboard open. Drawer kept 36 points of slack and issued one scroll command.                    |

All scenes preserve the measured 20-point caller padding and zero UIKit scroll inset. Neither blur route issues an alignment command. This evidence supports the existing dedicated-partial row. The literal DOM hit lookup, focusout-to-body event sequence, VisualViewport and CSS inset, scroll padding and overflow anchoring keep their browser scope. UIKit editing ends in response to a native blur command delivered from React Native's focus callback. The browser's synchronous focus and focusout stack is a different event sequence.

### Packed discriminator

The fault changes one compiled branch in `useNativeDrawerKeyboardScroll.native.js` so that measuring an absent editor leaves its existing spacer mounted. UIKit ends editing at 95 ms, but the 36-point spacer is visible in the 96 ms layout sample and remains at the 487 ms keyboard-hide notification. The independent keyboard-hide cleanup removes it by the 508 ms layout sample. The no-blur control still focuses and scrolls to 564. Both served Metro maps match their own Fabric/Hermes archives. The matched iPhone package passes this timing check with no production changes.

| Archive       | SHA-256                                                            |
| ------------- | ------------------------------------------------------------------ |
| Matched React | `3fbae51152ce86fd72922f7db85e4e6e72b431b0bdbebba2698eaf494e09245a` |
| Fault React   | `399a09ec32c736af734cba846d249d441c413b7cf9750fa7e6a3502b792b2962` |
| Both Utils    | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

## Replay

Use source `73edb22307f5d03412a0ec7ade04307218597497` and the pinned upstream above. Use the allocated retained iPhone 17e simulator in Shutdown, the installed Fabric app, and the established standalone React Native fixture's dependencies. Set `evidence` to this directory, `testing` to the RNBase UI testing root, `run` to a new capture directory, `seed_modules` to the standalone consumer's installed node_modules, and give the two Stim servers distinct free ports.

```sh
mkdir -p "$run/archives" "$run/matched" "$run/fault"
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
ln -s "$run/archives" "$run/matched/archives"
python3 "$evidence/fault.py" "$run/archives" "$run/fault/archives"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.0 \
  -isysroot "$sdk" -fobjc-arc -fblocks -dynamiclib -framework UIKit \
  -framework Foundation -framework CoreGraphics "$evidence/probe.m" -o "$run/matched/drawer-blur-probe.dylib"
xcrun --sdk macosx clang -fobjc-arc -framework Foundation "$evidence/../simulator-keyboard.m" \
  -o "$run/matched/simulator-keyboard"
cp "$run/matched/drawer-blur-probe.dylib" "$run/matched/simulator-keyboard" "$run/fault/"
for lane in "$run/matched" "$run/fault"; do
  python3 "$testing/device/select-ios-page-scroll/stage.py" \
    "$seed_modules" "$lane/archives" "$lane/app" "$evidence/App.jsx.template"
done
(cd "$run/matched/app" && STIM_METRO_PORT="$matched_port" STIM_METRO_CACHE="$run/matched/metro-cache" \
  stim start --wait 40 --json) > "$run/matched/metro.json"
python3 -B "$evidence/capture.py" "$run/matched" --udid "$udid"
(cd "$run/fault/app" && STIM_METRO_PORT="$fault_port" STIM_METRO_CACHE="$run/fault/metro-cache" \
  stim start --wait 40 --json) > "$run/fault/metro.json"
RNBASE_DRAWER_BLUR_FAULT=1 python3 -B "$evidence/capture.py" "$run/fault" --udid "$udid"
python3 -B "$evidence/verify.py" --raw-run "$run"
```

The verifier also checks the committed normalized receipt without simulator access or arguments. Use `--record` in place of `--raw-run` to write a new receipt.
