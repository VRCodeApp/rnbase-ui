# Combobox and Autocomplete rows on installed Android

On an API 36 emulator, a React Native 0.88.1 Fabric app received hardware keys from `adb shell input keyboard` and primary mouse presses from the shared mouse injector. Every scene passed. [Package hashes, served module hashes, steps, callbacks and controls](observations.json)

| Upstream line        | Scene        | Result                                                                                                                                    |
| -------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| AutocompleteRoot 626 | `inline-626` | A ref-focused read-only editor highlights `alpha` after two Down presses and stays empty. `inline-626-editable` completes `alpha`.        |
| ComboboxInput 505    | `caret-505`  | After typing `banana`, Home moves the selection to 0–0.                                                                                   |
| ComboboxInput 524    | `caret-524`  | After typing `apple`, End keeps the caret at 5 and returns it there from 3.                                                               |
| ComboboxRoot 1284    | `tab-1284`   | In a modal popup, Tab moves from the editor to the extra control and then back to the editor.                                             |
| ComboboxRoot 10209   | `chip-10209` | Pressing the remove button of the highlighted item's chip clears the highlight, reports no highlighted value and removes only that value. |

## Pointer rows

These scenes run with `ReactFeatureFlags.dispatchPointerEvents` set to true in the app. Stock React Native leaves it false and delivers no idle mouse move, so the hover rows hold in this host only. Mouse input comes from `MouseGesture`, and two fingers from the `two` command of the number replay's `Input`.

| Upstream line       | Scene          | Result                                                                                                                                                                 |
| ------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ComboboxRoot 2190   | `hover-2190`   | The mouse rests on apple. When banana arrives, apple stays highlighted and active, and the list does not scroll.                                                       |
| ComboboxRoot 2233   | `hover-2233`   | The mouse enters apple and leaves. When banana arrives, nothing is highlighted or active, and the list does not scroll.                                                |
| ComboboxRoot 11819  | `dialog-11819` | A trigger press opens the dialog named "Fruit chooser". Typing `ap` and pressing Apple closes it and updates the trigger text. Android exposes no dialog role.         |
| Combobox store 246  | `store-246`    | The private store anchors to the input host on mount, after a trigger press and after Escape, loses it on `clearPositioning()` and restores it on reopening.           |
| ComboboxTrigger 623 | `touch-623`    | A second finger on Beta while the first is on Alpha commits Alpha once.                                                                                                |
| ComboboxTrigger 673 | `escape-673`   | Escape closes the popup under a held finger. Lifting commits nothing, and a later mouse drag from the trigger commits Alpha once. `-retained` keeps the popup mounted. |

ComboboxRoot 1876 and 1925: `blur-1876` and `blur-1925` click a control that takes input focus (a `TextInput` with no keyboard), because an Android `Pressable` does not take focus when clicked and upstream's point is that focus has left the editor. After the click the changed or resolved value gets no active descendant, highlight or scroll. `restore-selected` fails both.

## Screen reader rows

TalkBack 16.0.0 was driven by its explore, swipe and double-tap gestures on the emulator touchscreen. VoiceOver was not run. For `reader-89` the speech engine is disabled for the length of the case, so TalkBack logs each utterance, and re-enabled afterwards.

| Upstream line       | Scene        | Result                                                                                                                       |
| ------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| ComboboxLabel 89    | `reader-89`  | On the trigger TalkBack queues "collapsed. Fruit. Combo Box for Fruit". `no-label-relation` queues no name and fails.        |
| ComboboxTrigger 515 | `reader-515` | A TalkBack double tap on the trigger opens the list with `trigger-press` and the input takes focus. `no-reader-focus` fails. |

ComboboxRoot 1406 and 1453 are complete on TalkBack with accessibility traversal hints (`View.setAccessibilityTraversalBefore`/`After`). On `reader-1406`, TalkBack skips `Outside` behind the modal popup, swiping backward from `input` reaches the start `Dismiss` button, and swiping forward traverses `Apple -> Banana -> Dismiss` (end). On `reader-1453` (editor outside popup), swiping backward from `input` passes over the preceding `Spacer` to reach the start `Dismiss` button, and swiping forward traverses `Demo -> Apple -> Banana -> Dismiss` (end). Double-tapping either `Dismiss` button closes with `close-press`, and `no-dismiss-traversal` fails both scenes at the first swipe. `combobox-dismiss-traversal-android.native.test.tsx` and `ComboboxTabTest.setsAndClearsAccessibilityTraversalOnInternalDismissTargets` cover the JS and Java halves.

## Choice control rows

Checkbox, Switch, Radio and group rows run in the same app on the Android emulator. Names, checked state and label relations are read from the app's accessibility nodes with [`NodeState`](../navigation-menu-rows-android/NodeState.java), and keys, with their modifiers, are injected by [`KeyInjector`](KeyInjector.java). Spoken output and the iPhone were not run. The native counterpart of an HTML label is a `Field.Label`, with one `Field.Item` per choice where a group shares a `Field.Root`. [Package hashes, served module hashes, steps and controls](choice-observations.json)

| Upstream lines                           | Scene                   | Result                                                                                                           | Failing control                                          |
| ---------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| CheckboxGroup 959                        | `choice-label-959`      | All, Fuji and Gala each point `labeledBy` at their own label.                                                    | `no-choice-label`                                        |
| CheckboxRoot 1845                        | `choice-name-blank`     | Three blank explicit names leave the associated label's name.                                                    | `keep-blank-aria-label`                                  |
| CheckboxRoot 1799, Switch 187, Radio 146 | `choice-name-prop`      | An explicit name wins over a different associated label, with no label relation.                                 | `label-over-aria`                                        |
| CheckboxRoot 1822, Switch 210, Radio 161 | `choice-name-render`    | The same for a name on the render element.                                                                       | `label-over-aria`                                        |
| CheckboxRoot 1890                        | `choice-name-attribute` | The name follows `aria-label` being added, cleared and removed.                                                  | `label-over-aria`                                        |
| CheckboxRoot 1909                        | `choice-name-label`     | The name follows the label mounting and unmounting, and is empty with neither.                                   | `label-over-aria`, `stale-android-label`                 |
| CheckboxRoot 895                         | `choice-895`            | Tab focuses the Pressable checkbox, Enter submits once through the Submit button and nothing checks.             | `no-enter-submit`                                        |
| CheckboxRoot 1010                        | `choice-1010`           | Enter submits the external form once through its button.                                                         | `no-enter-submit`                                        |
| CheckboxRoot 1936, SwitchRoot 1343       | `choice-1936`, `-1343`  | The supplied Pressable is the choice node. Enter, Space and a press change it as upstream does.                  | `dead-choice-activation`                                 |
| RadioGroup 819 (stays partial)           | `choice-radio-819-*`    | Modifier arrows and a disabled sibling leave focus alone. Only the disabled-sibling scene has a failing control. | `navigate-disabled`                                      |
| RadioGroup 233                           | `choice-radio-233`      | A disabled group is skipped by Tab and Shift+Tab, and a tap selects nothing.                                     | `disabled-group-tabbable`                                |
| RadioGroup 255                           | `choice-radio-255`      | A disabled radio with `tabIndex` 0 is the Tab stop. Space and Enter select nothing, and Shift+Tab returns to it. | `ignore-disabled-tabindex`                               |
| RadioRoot 277                            | `choice-radio-277`      | A disabled checked radio is the Tab stop and its enabled sibling is not. Space and Enter keep the selection.     | `skip-disabled-checked-stop`                             |
| RadioGroup 1307                          | `choice-radio-1307`     | A focused radio that is disabled and enabled again takes the Field focused state back with no new focus event.   | `no-reenable-field-focus`                                |
| RadioGroup 1548                          | `choice-radio-1548`     | The group and the radio expose the Field.Description text as their tooltip, update it and clear it.              | `no-group-description-hint`, `no-radio-description-hint` |
| RadioGroup 866                           | `choice-radio-866`      | Arrows wrap and Tab returns to the remembered radio, left to right and right to left.                            | `no-radio-arrows`                                        |
| RadioGroup 941                           | `choice-radio-941`      | Shift with the arrows still moves.                                                                               | `no-radio-arrows`                                        |
| RadioGroup 973 and 1061                  | `choice-radio-973-1061` | The checked radio is the first Tab stop, and is again after the focused radio is removed.                        | `ignore-checked-stop`, `removal-ignores-checked`         |

`choice-radio-1548` reads the accessibility tooltip as the native counterpart of `aria-describedby`; the renderer test keeps the exact ID strings. Each description control removes one source and fails at its own node. The radio gets the hint from `RadioRoot` and from the Field validation props, so the radio control removes both. `navigate-disabled` fails `choice-radio-819-single`. `allow-ignored-radio-arrow` passes the Meta, Control and Alt scenes, because Android declares no native binding for those arrows, so RadioGroup 819 stays partial. `removal-ignores-checked` fails `choice-radio-973-1061` at the step after the removal. `choice-766` also passes and fails `no-enter-submit`, but CheckboxRoot 766 stays partial: it reads an HTML `FormData` that omits an unchecked checkbox.

## Touch scroll lock

`scroll-5195` and `scroll-5224` put an external editor and trigger on a `ScrollView` page. A finger tap opens the modal popup and a finger pans up from the editor. The earlier package scrolled the page under the full-width popup (111 dp). Now the page stays at 0 for two contacts, and pans again once Escape closes the popup. Under a 240 dp popup it still pans.

The hold is a new `RnbaseScrollHold` module that turns `scrollEnabled` off on the enclosing React Native scroll views for the length of the contact. Holding the JS responder, as the iOS path does, would not do: `ReactEditText` gives its parents their intercept permission back on its first move. The same portal hook also serves Select, Menu, Popover and Menubar (`scroll-select-*`, `scroll-menu-*`, `scroll-popover-*`, `scroll-menubar-*`), all of which hold at 0 under wide modal popups and pan under narrow ones and after Escape, failing `no-scroll-hold` and `lock-any-width` accordingly. Scroll views that are not React Native's `ReactScrollView` or `ReactHorizontalScrollView` are not held.

`combobox-touch-scroll-lock-android.native.test.tsx` and `ScrollHoldTest` cover the JavaScript and Java halves. All eleven scroll-lock rows rest on the measured page offset on Android and iPhone, not on document scroll-lock styles.

## Fixed

Pressing an item, closing the popup with Escape and then lifting the finger selected the item. `ComboboxItem` now ignores the release of a press that the popup closed under, unless the list is inline. The packed test "ignores the release of an item press that Escape closed under the finger" and the control `commit-after-close` fail without the change.

Before this change, Tab from the popup editor of a modal Combobox focused the hidden accessibility Dismiss button. The modal Tab loop in `RnbaseDialogKeyboard` now skips controls registered as excluded from keyboard traversal, as the other popup keyboard handlers already did. `TriggerFocusDialogTest.modalTabSkipsAControlExcludedFromKeyboardTraversal` fails without the change.

## Controls

| Control                | Change                                        | Failed scenes                                |
| ---------------------- | --------------------------------------------- | -------------------------------------------- |
| `readonly-fill`        | Inline completion ignores `readOnly`          | inline-626                                   |
| `claim-home-end`       | The key scope claims Home and End             | caret-505, caret-524                         |
| `keep-highlight`       | Removing the highlighted chip keeps it lit    | chip-10209                                   |
| `visit-excluded`       | The modal Tab loop visits excluded controls   | tab-1284                                     |
| `restore-selected`     | A resolved selection takes the highlight      | blur-1876, blur-1925, hover-2190, hover-2233 |
| `keep-dialog-open`     | A single selection leaves the popup open      | dialog-11819                                 |
| `no-anchor-restore`    | Reopening does not restore a cleared anchor   | store-246                                    |
| `release-commits`      | Every item release commits                    | touch-623                                    |
| `commit-after-close`   | A release after the popup closed commits      | escape-673, escape-673-retained              |
| `no-drag-commit`       | A drag released on an item never commits      | escape-673, escape-673-retained              |
| `stale-press`          | A close keeps the unreleased press            | escape-673-retained                          |
| `no-dismiss-traversal` | Internal dismiss buttons drop traversal hints | reader-1406, reader-1453                     |

`visit-excluded` and dismiss traversal hints change Java, so they need a rebuilt app.

## Replay

Stage matched tarballs in a React Native 0.88.1 Fabric app as in the [installed Android harness](../upstream-e2e/navigation-hover-android.md), with `App.jsx.template` as `App.jsx` and the collector port from [combobox-keys](../combobox-keys/run.py).

```sh
python3 run.py --app "$APP" --serial "$SERIAL" --metro "$RUN/metro.json" --evidence "$RUN/matched"
python3 make-control.py readonly-fill "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/readonly-fill.tgz"
```
