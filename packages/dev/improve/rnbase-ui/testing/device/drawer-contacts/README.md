# Drawer contacts on installed Fabric apps

Replays pinned Base UI Drawer declarations (`ecd391a1`) as touch, mouse and stylus contacts on React Native 0.88.1 Fabric, with the packed `@rnbase-ui/react` and `@rnbase-ui/utils` archives installed. [contacts.json](contacts.json) holds the package and served module hashes, host hashes, requested and delivered contacts, callbacks, visible text, final state and the negative controls.

## Results

26 cases pass on an Android API 36 emulator (Pixel 6 profile). Nine of them also pass on an iPhone 17e simulator with iOS 27.2. The inventory counts 21 declarations as complete from this receipt: `DrawerSwipeArea.test.tsx` lines 946, 1010, 1466, 1515 and 1608, and `DrawerViewport.test.tsx` lines 458, 689, 1056, 1154, 1216, 3231, 3292, 3660, 3731, 3822, 4073, 4162, 4264, 4351, 4485 and 4556. Lines 1760 (a CSS variable assertion) and 1377 (a `defaultPrevented` assertion) stay partial. Their `page-scroll` and `content-stylus` records show the observable native behavior only.

Two defects found here are fixed in the tested package:

- Fabric flattened the viewport's `style.pointerEvents: undefined` over its `box-none` prop, so a touch outside the popup never reached the backdrop.
- Android delivers responder touch start before the pointer down event. A mouse or stylus drag on `Drawer.Content` therefore swiped the drawer.

## Opening threshold

[size-threshold.json](size-threshold.json) replays every case again on the package from `5722e3a4`: 27 on Android and 10 on iOS. It is the record for `DrawerSwipeArea.test.tsx` lines 946, 1010, 1336, 1466, 1515 and 1608. Before that commit a vertical opening drag mounted no popup, so an unretained 200-point drawer opened on a slow 70-point swipe. The parent archive still does on both platforms, and the record keeps that as the control for line 1336.

The port now mounts the popup invisibly under the drag, requires half its height, and otherwise accepts upstream's release speed of 0.1 points per millisecond. A vertical popup does not follow the finger before release, as upstream's does. Line 946 uses upstream's popup sized by its content.

## Swipe ignore markers

[swipe-ignore.json](swipe-ignore.json) replays every case on the package that reads markers from plain Views, and records the five marker cases on its parent. It is the record for `DrawerViewport.test.tsx` line 745 (`ignore-bare`, `ignore-layout-only`). On the parent, a bare, layout-only, drawer-axis or nested marker did not stop a 40-point swipe on either platform. The cross-axis case swipes on both packages.

The `ignore-drawer-axis`, `ignore-cross-axis` and `ignore-nested` records show the behavior behind lines 841, 939 and 982. Those declarations also assert a `defaultPrevented` result, so they stay partial.

## Popup focus and keys

[popup-focus.json](popup-focus.json) replays `DrawerPopup.test.tsx` lines 97, 124 and 145 on Android, on an app with `enableKeyEvents` and `dispatchPointerEvents` on. Lines 97 and 124 are counted as complete.

A nonmodal popup with the default `initialFocus` now asks `RnbaseHardwareKeyScope` to focus it although its View stays out of Tab traversal. Before that, a mouse press left focus on the trigger and an accessibility activation moved it nowhere. The record keeps that run as `beforeFix`.

- Line 97's `.click()` has no pointer. The nearest installed routes are a mouse press and an accessibility activation, and both focus the popup and leave its editor unfocused. An archive without the option fails both.
- Line 124's mouse press leaves focus on the trigger. An archive that ignores `initialFocus={false}` focuses the popup and fails.
- `focus-popover` and `focus-menu` open a Popover and a Menu by mouse. Neither sends the new option, and both end with the same focus owner before and after.
- Line 145 stays partial. With an inline portal ArrowDown stays inside the popup and `a` reaches the View around the root. Under a `PortalHost` that View is no native ancestor of the popup, so neither key reaches it, while upstream bubbles `a` out of `Drawer.Portal`.

## Nested swipe threshold

[nested-swipe.json](nested-swipe.json) completes `DrawerViewport.test.tsx` line 1446 on both platforms. A finger on the child drawer's button moves 5 and then 20 points down on Android. The parent popup is unmarked until after the first move and marked while the contact is still down, and neither viewport is ever marked as holding a nested dialog. iOS delivers one 20-point pan. An archive whose pan never claims the responder leaves the parent unmarked on both.

## Keyboard provider focus

[keyboard-focus.json](keyboard-focus.json) completes `DrawerVirtualKeyboardProvider.test.tsx` lines 2988 and 3984 on Android.

- Line 2988 moves focus between two fields with no input method enabled. The second field takes focus once and never blurs. An archive that blurs and refocuses a field fails.
- Line 3984 drags from the field inside the drawer to one outside it. Neither takes focus. An archive that focuses whatever a contact starts on fails.
- Line 3932 stays partial. A tap where a closed, retained drawer's field sits leaves it unfocused, but disabling both of the port's hit testing guards still does, so the record does not discriminate.

Line 1023 also asserts the browser's keyboard inset CSS variable, and the other declarations in that file each assert a DOM scroll call, CSS value, event cancellation or visual viewport state that their catalog entry names.

## Limits

- The Android host sets `ReactFeatureFlags.dispatchPointerEvents` to true. Stock React Native leaves it false and delivers no pointer type, so there `Drawer.Content` cannot tell a mouse or stylus from a finger (lines 1010 and 1216 were not observed in that configuration).
- Mouse and stylus contacts are injected through `InputManager`, not produced by hardware. iOS cases use finger contacts only.
- Android resamples injected movement. The diagonal flick paths repeat the last position once before release, and the delivered release can still sit a few points past the requested one.
- A swipe ignore marker on a `View` inside the popup is read from the host's committed Fabric props, walking from the touch target to the viewport. A `View` that Fabric flattens away is still found, because the marker prop keeps its host.

## Controls

Metro restarted with `--reset-cache` after each archive swap, so no run could execute a cached transform of the previous archive.

| Control         | Broken member                  | Cases that fail                                                       |
| --------------- | ------------------------------ | --------------------------------------------------------------------- |
| parent          | archive built from `e8b7c5f1`  | outside dismissal after swipe-open, stylus and mouse drags on Content |
| never-claim     | `useNativeDrawerPan.native.js` | swipe opening, swiping state and snap requests                        |
| claim-all       | `useNativeDrawerPan.native.js` | `in-place-release`, `mixed-axis`                                      |
| capture-start   | `useNativeDrawerPan.native.js` | `tap-content`                                                         |
| no-height-guard | `DrawerViewport.native.js`     | `zero-height`                                                         |

`portaled-combobox` (line 1056) passes under every control that ran it, including the parent archive. Its popup renders outside the drawer's native view tree, so none of these breakages reaches the contact. Its record is a positive observation only.

## Reproduce

1. Render `App.jsx.template` as the app entry of a React Native 0.88.1 Fabric host and install the packed archives. Android reads the scene from `rnlane://scene/<name>`, iOS from the `-scene` launch argument. The app ids and Metro port 8191 are constants in `run.py`.
2. `ANDROID_HOME=... injector/build.sh OUT` compiles the Android contact injector.
3. `python3 run.py android android.json --serial SERIAL --injector OUT/contact.jar`. For iOS, stream the app's log to a file, open the app once with `agent-device open ... --session rn-sonnet-drawer`, then run `python3 run.py ios ios.json --udid UDID --ios-log FILE`.
4. `python3 verify.py android.json ios.json` checks each record against its declaration.
5. `python3 modules.py APP android` compares every served `@rnbase-ui` module with its archive member.
6. `python3 control.py NAME source.tgz output.tgz` builds a control archive. `receipt.py` assembles `contacts.json`.
