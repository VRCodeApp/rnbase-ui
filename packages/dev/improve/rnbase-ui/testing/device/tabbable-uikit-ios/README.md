# Tabbable candidates on iPhone Fabric

| Original declaration                                                 | Original assertion                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `excludes descendants of display: none ancestors from the tab order` | The button remains in the DOM. Both `isTabbable` and the query against `document.body` exclude it. [Line 224](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/tabbable.test.ts#L224)                 |
| `keeps zero-size elements in the tab order`                          | A DOM div with `tabIndex=0`, zero width and height, and no padding or border stays eligible. The test skips jsdom. [Line 293](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/tabbable.test.ts#L293) |
| `keeps visuallyHidden elements in the tab order`                     | A DOM button with the browser `visuallyHidden` style stays eligible. [Line 307](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/tabbable.test.ts#L307)                                               |

The fixture mounts stock public `Button` components under public `PortalHost`. It changes `display` on both a public `host("div")` ancestor and a stock React Native `View` ancestor, then shows both again in place. A permanent `display: none` Button and an ordinary visible sibling serve as controls. Later phases give the original adapter child zero dimensions and apply the public native `visuallyHidden` style. The replay uses the native Button as the counterpart for line 293's focusable div. The adjacent `visuallyHiddenInput` declaration uses a checkbox and has separate renderer coverage. [Mounted fixture](App.jsx.template) · [Checkbox at line 317](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/tabbable.test.ts#L317)

The packed registry query reads the actual installed focus scope. Fabric ref continuity, view tags, ancestry and bounding rectangles are logged independently. Agent-device captures interactive accessibility snapshots for each state and raw snapshots for the zero-size and one-point controls. LLDB samples `UIFocusSystem.focusedItem`, UIKit first responder, the mounted UIView address, window bounds and `canBecomeFocused`. A requested focus update is sampled separately from the ensuing keypress. A view's accessibility and focusable flags can differ from its eligibility or current focus. [Replay](capture.py) · [UIKit probe](probe.lldb.template)

## Measured ancestor change

UIKit accepted the first focus request on the adapted Button and still identified it as focused just before the ancestor changed. After hiding, UIKit reported the visible sibling as focused without a keyboard input between those two samples. Its native bounds moved from `(40,304,180,48)` to `(40,176,180,48)` in points. Both hidden children retained their connected Fabric refs and tags (adapted Button 10, stock-wrapper Button 18), and both reported `(0,0,0,0)`. Both left the UIKit window hierarchy and the interactive accessibility snapshot. The packed registry removed the adapted candidate and retained the candidate beneath the stock View. The permanently hidden control kept a connected Fabric ref and was absent from the popup registry, UIKit window and interactive accessibility snapshots.

Showing the ancestors restored the original geometry and registry order on the same connected Fabric refs. The Buttons remounted in the UIKit window with exchanged UIView addresses. The adapted Button went from `0x102be3480` to `0x102be3800` and the stock-wrapper Button went the other way. Both wrappers exchanged their UIView addresses as well. The sibling kept its original view address and remained UIKit's focused item when the other Buttons returned.

## Zero-size and visually hidden candidates

The zero-size Button remained mounted at `(40,176,0,0)` in both Yoga and UIKit. The popup registry continued to include it, and the UIView still reported `canBecomeFocused = true` and `isAccessibilityElement = true`. Both the interactive and raw accessibility snapshots omitted it.

With the packed `visuallyHidden` style, the same Button stayed registered and measured `(40,175,1,1)`. Its UIKit focus and accessibility flags stayed true and the Button was absent from both accessibility snapshots. The ordinary sibling measured `(40,176,180,48)` and remained in both snapshots in each geometry control.

## UIKit keyboard traversal

| State                   | Focus after the candidate request | After Tab      | Focus after the sibling request | After Shift+Tab |
| ----------------------- | --------------------------------- | -------------- | ------------------------------- | --------------- |
| Visible                 | Adapted Button                    | Adapted Button | Adapted Button                  | Adapted Button  |
| Hidden                  | Sibling                           | Sibling        | Sibling                         | Sibling         |
| Shown                   | Sibling                           | Sibling        | Sibling                         | Sibling         |
| Zero-size               | Sibling                           | Sibling        | Sibling                         | Sibling         |
| Native `visuallyHidden` | Sibling                           | Sibling        | Sibling                         | Sibling         |

Full Keyboard Access used the default Tab and Shift+Tab bindings. With 140 ms simulator HID presses, UIKit retained its focused item after all ten key inputs. The ordinary visible Buttons also failed to exchange focus. UIKit found no first responder in the Button phases, and their public focus and blur callbacks recorded zero events. A separate keyboard press wrote `A` in the TextInput. UIKit reported its `RCTUITextField` as focused and its `UIFieldEditor` as first responder, confirming printable HID delivery. OS Tab eligibility for the zero-size and one-point Buttons remains unresolved on this route.

## Reproduce

The retained iPhone 17e simulator runs iOS 27.2 (24B8117) and React Native 0.88.1 Fabric with React 19.3.1 and Hermes. The JS packages are the df5566ac archives. They were also produced independently in the Dialog scroll-trap and Radio tab-residual runs. The React archive SHA-256 is `f77a301fee8d2ba4086baf175de777c831fbea713beeaef549d0b46d83d03c14` and the utils archive SHA-256 is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Metro's source map matched 34 native React modules and 14 native utils modules to those archives. All three exact renderer cases passed using the same pair. [Archive and checkpoint receipt](observations.json)

Raw traces, AX snapshots, UIKit output and archives are in `~/Library/Caches/rnbase-ui/tabbable-uikit-df5566ac`. Stage the fixture with a retained RN 0.88.1 consumer's dependencies. Use a dedicated Stim workspace and agent-device session for Settings. Save the simulator preferences in Shutdown. In Settings → Accessibility → Keyboards & Typing → Full Keyboard Access, save the interactive JSON snapshot as `settings-fka-before.json`, enable the switch at its control, and save `settings-fka-after.json` including the default forward and backward commands. Shut down the Settings session before opening the retained app. The replay drives the phases with agent-device and sends Tab and Shift+Tab with the installed simulator HID companion. The editor control checks keyboard delivery independently. [Stager](../select-ios-page-scroll/stage.py) · [Settings restoration](settings-preferences.py)

```sh
git rev-parse df5566ac > "$run/source-revision.txt"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$run/archives" "$run/app" "$fixture/App.jsx.template"
python3 "$fixture/settings-preferences.py" save "$run" "$udid"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json > "$run/metro.json")
SELECT_PACKAGE_STAGE="$run/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$run/jest-resolutions.jsonl" \
  node "$suite/__run.cjs" --testPathPattern tabbable-registry \
    --testNamePattern 'excludes descendants of display: none ancestors|keeps zero-size elements|keeps visuallyHidden elements' \
    --resolver "$suite/select-aligned-packed-resolver.cjs" --json --outputFile "$run/jest.json"
python3 "$fixture/capture.py" "$run" --udid "$udid"
python3 "$fixture/settings-preferences.py" restore "$run" "$udid"
python3 "$fixture/summarize.py" "$run" > "$run/observations.json"
```

The replay finished with zero Stim runtime errors. Both agent-device sessions closed, the simulator returned to Shutdown, and Stim released port 8082. The retained app files and eight saved settings domains matched their intake hashes.

The native replay covers the installed Fabric and simulator Full Keyboard Access configuration. The pinned DOM tab query, CSS hiding and clipping rules, VoiceOver cursor and real hardware keyboard remain outside these measurements.
