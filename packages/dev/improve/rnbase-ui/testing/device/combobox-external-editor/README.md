# External-editor Combobox on iOS

## Published de4615c4 audit

The pinned declaration is `<Combobox.Root /> › hides the trigger when popup is open with input outside the popup`. It mounts the ordinary Outside button, the external Combobox input, the trigger and a portaled Apple/Banana list. The default root has no explicit `modal`, `open`, or `openOnInputClick` override. Tapping the input opens the list, and the original asks whether the outside button and trigger have an HTML inert ancestor. [Pinned line 1343](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L1343)

The retained iPhone 17e runs iOS 27.2 (24B8117), RN 0.88.1 Fabric, React 19.3.1 and Hermes. The existing fixture renders the public Combobox input as a stock React Native TextInput. The UIKit observer records first responder, scene focus, native view address and tag, window bounds, accessibility hiding and hit ownership. Agent-device supplies coordinate touches and raw AX snapshots. Simulator HID sends the filter letters and Escape. [Installed replay](capture-uikit.py) · [Passive UIKit probe](probe.m)

The comparison archive removes only the native trigger's conditional `aria-hidden` assignment. The published package and this control run the same fixture and installed binary. The pinned renderer passes on the published package and fails its `isHiddenFromAccessibility` assertion on the control. [Control generator](make-visibility-control.py) · [Runtime receipts](uikit-observations.json)

### Installed measurements

| Published checkpoint         | UIKit first responder        | AX exposure                            | UIKit hit ownership                                                                                                                                |
| ---------------------------- | ---------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initially closed             | None                         | Input, Trigger, Outside                | The trigger center and right edge both hit the trigger. The input and Outside each own their centers.                                              |
| Opened by touching the input | The mounted `RCTUITextField` | Input, Outside, list, Apple and Banana | Both options own their centers. When the popup mounts, the trigger center hits an unlabeled view. The uncovered right edge still hits the trigger. |
| Filtered with HID `a`, `p`   | Same editor, showing `ap`    | Input, Outside, list and Apple         | Apple owns the list center. Banana has no mounted view. The trigger's right edge and Outside still hit their original hosts.                       |
| Closed by selecting Apple    | Same editor, showing `Apple` | Input, Trigger, Outside                | The list and options leave the window. Both sampled trigger points hit the restored trigger.                                                       |

The published trigger's UIKit address `0x1063dad80`, Fabric tag 14 and bounds `(24,188,342,17)` remained stable through all eleven checkpoints. Its UIKit accessibility ancestry flag was set in every open sample and cleared at each close. The actual TextInput view at `0x1061cc500` owned first responder at all ten checkpoints after the first touch. Sending simulator Escape left `ap`, the list and first responder in place. The fixture observed no delivered editor key callback on this route.

During a fresh opening, an actual touch at the AX-hidden trigger's uncovered right edge `(339,196)` reached its leaf tag 12 and closed the list with `trigger-press`. A second touch on the restored trigger at `(195,196)` reopened it. Outside received both of its independent taps and closed the list with `outside-press`. Tapping Apple produced one selection and one `item-press` close. The control kept these hit and callback results and exposed the trigger in all six open accessibility snapshots. Accessibility exposure, physical hit testing and HTML inertness each have a separate result here.

| Packed archive             | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| Published React            | `08694224f9e8d0bc9aa8086317d19d16fa3e0957eac56357cfa147d5607307eb` |
| React with exposed trigger | `977ab18b952265b7095f8f52d5c5483865f23a222ee04f5b3e0eb0b959c5f87c` |
| Utils in both lanes        | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

### Reproduce the UIKit audit

Use the existing development app and the exclusively assigned retained simulator in Shutdown. Put the published archives in `$run/baseline/archives` and the published source revision in `$run/source-revision.txt`. Derive the control archive, then stage the same fixture for each lane. The probe loads into the development app only for that launch.

```sh
git rev-parse de4615c4 > "$run/source-revision.txt"
python3 "$fixture/make-visibility-control.py" "$run/baseline/archives" "$run/exposed-trigger/archives"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.1 \
  -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -fobjc-arc -dynamiclib \
  -framework UIKit -framework Foundation -framework CoreGraphics "$fixture/probe.m" -o "$lane/probe.dylib"
codesign -s - "$lane/probe.dylib"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --json > "$lane/metro.json")
python3 "$fixture/capture-uikit.py" "$lane" --udid "$udid"
SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$lane/jest-resolutions.jsonl" \
  node "$suite/__run.cjs" --testPathPattern combobox-external-editor-a11y \
    --resolver "$suite/select-aligned-packed-resolver.cjs" --json --outputFile "$lane/jest.json"
python3 "$fixture/verify-uikit.py" "$run" > "$run/uikit-observations.json"
```

Both maps verified 202 native React modules and 39 native utils modules. Raw AX snapshots, touch receipts, Stim traces and archives are in `~/Library/Caches/rnbase-ui/combobox-external-editor-de4615c4`. The retained app and all eight saved system preference domains matched their intake hashes. Both owned Metro runs stopped and the allocated iPhone returned to Shutdown. The installed claims cover the stock Fabric touch route and simulator HID. HTML `inert`, VoiceOver navigation and a physical keyboard are outside the measured scope.

## Earlier replay

This is the native replay of `src/combobox/root/ComboboxRoot.test.tsx:1343`. It keeps the Outside control, stock external TextInput, trigger, and Apple and Banana list in their original order.

The iPhone 17e running iOS 27.2 and React Native 0.88.1 Fabric loaded the public packages built from `6531b6c1af9d99e4c988a1987770cc55021a7d41`. The React tarball SHA-256 was `4d7d6bfa50d62217452ab582f1c90600f11859dadc2aa4a2e209e5fb5fcfc0dc`.

Before open, the trigger and Outside were accessible. Tapping the editor made native tag 8 first responder and opened a list containing Apple and Banana. The iOS accessibility tree omitted the trigger and retained the focused editor, both options, and Outside. Typing `Ap` left Apple available. Selecting Apple closed the list, restored the trigger, and left the same editor focused with `Apple` displayed. On a second opening, tapping Outside invoked its own handler and dismissed the list with `outside-press`.

The standalone native fixture replaces the `App.jsx` entry of the retained app. Install the packed public packages in its app directory and substitute the commit and React archive hash for `__RNBASE_SOURCE_FINGERPRINT__`. Record the same fingerprint in `source.txt` beside the app directory.

```sh
(cd "$RUN/app" && stim start --wait 45 --json > "$RUN/metro.json")
python3 -B packages/dev/improve/rnbase-ui/testing/device/combobox-external-editor/replay.py "$RUN" \
  --udid "$DEVICE_ID" --app-id "$APP_ID"
(cd "$RUN/app" && stim logs --errors)
(cd "$RUN/app" && stim stop)
```

The replay restores the prior simulator boot state and retained app preferences. The verified focus events, accessibility snapshots, Metro resolution and cleanup receipts are in `/tmp/rnbase-combobox-external-ios.IVn7T0`. The original includes browser inertness for an unrelated outside control. On this native surface that control remains accessible and actionable while the external editor is reachable.
