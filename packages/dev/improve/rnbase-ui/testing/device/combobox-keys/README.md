# Combobox and Autocomplete keys on installed Android and iPhone

React Native 0.88.1 Fabric apps replay thirteen upstream cases on an API 36 emulator and an iPhone 17e simulator running iOS 27.2. Text, Enter, Tab, Escape, Down and Delete arrive as device key events: `adb input keyboard` on Android and HID keyboard usages on the iPhone. Taps are injected mouse presses on Android and XCTest taps on the iPhone. The driver reads the editor, mounted options and empty message from the accessibility tree, and reads popup phases, highlights, focus and callbacks from records the app posts. [Steps, callbacks, package hashes and controls](observations.json)

The 963, 8065 and 9608 scenes hold the closing phase with a 60 second React Native `Animated` exit and the public `preventUnmountOnClose` detail. Upstream uses a CSS animation. A finished or interrupted callback shows how each exit ended.

| Upstream line        | Scene               | Android                                                                     | iPhone                                                                  |
| -------------------- | ------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| AutocompleteRoot 348 | tab-after-enter     | Enter commits `alpha`, and Tab closes the reopened list.                    | Enter commits `alpha`. Tab closes the list and the editor leaves focus. |
| AutocompleteRoot 441 | popup-enter         | Enter commits, focus returns to the trigger, and reopening keeps `alpha`.   | The same values after a tap on the popup editor.                        |
| AutocompleteRoot 488 | popup-escape        | Escape keeps `al`, focuses the trigger, and reopening lists two options.    | The same values after a tap on the popup editor.                        |
| ComboboxRoot 823     | select-restore      | Down and Enter select Banana, focus the trigger, and reopening is blank.    | The same selection and reset. The editor leaves focus.                  |
| ComboboxRoot 963     | reopen-during-close | Reopening stops the exit, with index 1 and Banana as the active descendant. | Passed.                                                                 |
| ComboboxRoot 8065    | filtered-exit       | `zz` and the empty message stay painted until the exit finishes.            | Passed.                                                                 |
| ComboboxRoot 9608    | async-interrupted   | The late `32` option is never highlighted, before or after reopening.       | Passed.                                                                 |
| ComboboxRoot 5547    | read-only-browse    | Two Down presses move through the read-only list.                           | The read-only editor never takes focus.                                 |
| ComboboxRoot 5692    | read-only-browse    | The highlight reports the `keyboard` reason.                                | Not reached.                                                            |
| ComboboxRoot 5725    | read-only-enter     | Enter leaves the editor empty and requests no value.                        | Not reached.                                                            |
| ComboboxRoot 870     | escape-query        | Escape keeps Apple, focuses the trigger, and reopening is blank.            | The same values. The editor leaves focus.                               |
| ChipRemove 181       | remove-focus        | A tap on remove focuses the editor.                                         | Passed.                                                                 |
| ChipRemove 202       | remove-open         | A tap on remove keeps the list open and the editor focused.                 | Passed.                                                                 |

Upstream closes 9608 with a controlled prop update. A native popup can only be held open for its exit through an event's `preventUnmountOnClose`, so the scene closes with Escape and supplies the late options in the same update as `open: false`.

## iPhone limits

- A hardware Tab inserts `\t` into an iOS text field, as the `stock-tab` scene shows in a plain `TextInput`. While a list is open, the editor key binding takes Tab and Shift+Tab. Caller key handlers run first. The editor then leaves focus and its popup closes with `focus-out`, whether the editor is outside or inside the popup. Focus does not move to another control, because a View has no keyboard focus on the iPhone.
- A touch opening leaves the popup editor unfocused, as upstream does for touch. The driver taps the editor before typing.
- A View has no keyboard focus on the iPhone. The driver can only see the editor blur or leave the tree, not the trigger take focus.
- A `TextInput` with `editable={false}` disables its `UITextField`, which then cannot become first responder, so hardware keys never reach a read-only Combobox. Lines 5547, 5692 and 5725 need a focusable read-only text field, which React Native does not provide. None was built.

## Product fixes

The iPhone runs found three faults, fixed in the commit before this receipt. The `ios-parent` control is the unfixed package.

- With ordinary autolinking, the popup editor key module never received the surface presenter, so Escape and arrow keys did nothing.
- A Combobox editor inside its popup had no arrow key binding.
- A binding requested in the same commit that mounted the editor was dropped.

## Tab out of a popup editor

A browser moves from a popup's editor to the control after the trigger and closes the popup.

| Scene              | Android                                                                       | iPhone                                        |
| ------------------ | ----------------------------------------------------------------------------- | --------------------------------------------- |
| popup-tab          | The popup closes with `focus-out` and the control after the trigger focuses.  | The popup closes and the editor leaves focus. |
| popup-shift-tab    | The popup closes with `focus-out` and the control before the trigger focuses. | The popup closes and the editor leaves focus. |
| external-shift-tab | The list closes and the control before the editor focuses.                    | The list closes and the editor leaves focus.  |

Android used to keep the editor focused and the popup open on Tab. The popup now registers its trigger as its Tab anchor, as an external editor does. The package without that registration fails popup-tab.

Android Shift+Tab from a popup editor also stopped at the trigger with the popup open. The keyboard scope now passes the trigger, as the browser's focus guard does, and keeps the trigger only when nothing precedes it. The parent Java fails popup-shift-tab and passes popup-tab and external-shift-tab. `ComboboxTabTest` covers both cases on the JVM. See `popupShiftTab` in `observations.json`. The iPhone was not rerun for this change.

On an iPhone host with `enableImperativeFocus` (`../view-keys-ios/FocusFlags.mm`), `RCTViewComponentView` returns `YES` from `canBecomeFirstResponder` and emits `onFocus` in `becomeFirstResponder`. `RCTTextInputComponentView` inherits that without overriding `canBecomeFirstResponder`, so blurring the backed `UITextField` on Tab promoted `RCTTextInputComponentView` itself to first responder and immediately emitted `onFocus`, failing `tab-after-enter` and `external-shift-tab` (and causing a focus flicker in `popup-tab`). `RnbasePopupEditorEscape.mm` now overrides `canBecomeFirstResponder` to `NO` on `RCTTextInputComponentView` on iOS (`!TARGET_OS_TV`). All 14 applicable scenes pass on the `enableImperativeFocus` host and the Tab scenes pass on the stock host. See `iosImperativeFocusTab` in `observations.json`.

## Android popup editor focus

Android runs view commands before pending mount items, so a focus command can reach a popup that is still hidden. An earlier fix waited three frames. The popup editor now takes focus through the keyboard scope's `focusPopupView` command, which waits until the target is shown. The frame wait is gone.

With six busy loops on the 4 core emulator, eight runs of each popup scene compare this with a control that sends the stock command after one frame.

| Package | popup-enter             | popup-escape                   |
| ------- | ----------------------- | ------------------------------ |
| Control | 1 of 8 stopped at focus | 1 of 8 stopped at focus        |
| Fixed   | 8 of 8 passed           | 7 of 8 passed, 8 reached focus |

The one fixed failure came after focus. Injected `al` arrived as `aall`. See the next section.

The earlier table of three-frame results is kept in `observations.json` under `keptPopupFocus`. Those runs used the Java described below.

## Doubled letters under load

Android gives a hardware key to the keyboard app first. When the keyboard does not answer within 2500 ms, Android delivers the key down to the app as well, and the keyboard still commits it later.

Freezing the keyboard process while `al` was injected reproduced a doubled `a` in a plain `TextInput`, uncontrolled and controlled, including an app with no `PortalHost`. Each time the system logged `Timeout waiting for IME to handle input event`, and the Activity saw one key down for the doubled letter. The library does not deliver the key twice. Without a stall, 80 loaded rounds in a popup editor and 40 in a plain field typed `al` exactly.

The frozen keyboard left the popup editor with `a` alone: the later commits never reached it. A bisect showed the same result in a stock `TextInput` in the same position: a plain `useLayoutEffect`-bridged portal with no `@rnbase-ui/react` code (`plain-portal`), a controlled `TextInput` whose `value` updates in `useLayoutEffect` (`plain-delayed`), and a plain `TextInput` lifted into `Autocomplete.Portal` (`lifted-portal`) all end with `a` and log `RemoteInputConnectionImpl: Session id mismatch header.sessionId: 0 currentSessionId: 1`. Because React Native has no native portal primitive, a controlled editor whose value lives outside the portal receives its updated `value` prop on the portal host's second commit; The IME session ID advances at that point, likely from a `restartInput()` during Fabric's value sync (the call itself was not traced), and Android rejects the frozen keyboard's queued `sessionId: 0` commits when it unfreezes. The port's `Portal` is such a bridge, so a controlled popup editor is exposed to this where an editor outside a portal is not; a hand-written portal behaves the same. It was not fixed. External `Autocomplete.Input` and same-commit controlled editors keep `sessionId: 0` and end with `aal`. See `doubledLetters.stalledKeyboardSamePosition` in `observations.json`.

## Native code correction

Until 2026-12-08 the Android app here compiled the library's Java from a different scratch app, because a copied autolinking cache named it. The JavaScript was the recorded package, and the iPhone builds were not affected. All Android scenes passed again on a correctly linked app. See `relinkedNative` in `observations.json`.

## Controls

Each broken package failed the same checks.

| Control                  | Change                                         | Failed scenes                                                                                    |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `no-enter`               | Enter selects nothing                          | tab-after-enter, popup-enter, select-restore                                                     |
| `no-read-only-keys`      | The read-only editor requests no keys          | read-only-browse, read-only-enter                                                                |
| `no-release`             | An interrupted reopen is ignored               | reopen-during-close                                                                              |
| `unfiltered-exit`        | The closing list drops its query               | filtered-exit                                                                                    |
| `keep-highlight-request` | A controlled close keeps the pending highlight | async-interrupted                                                                                |
| `ios-parent`             | The package without the iPhone fixes           | popup-enter, popup-escape, select-restore, reopen-during-close, filtered-exit, async-interrupted |

`no-return` stops a closing popup from returning focus. `no-return-or-remove-focus` fails escape-query and remove-focus. `remove-closes-popup` fails remove-open. The iPhone parent of the Tab change leaves the list open in tab-after-enter.

Android hands focus to the first focusable View when a focused editor leaves the window. The trigger was that View, so `no-return` passed popup-enter and select-restore. The popup scenes now render a control ahead of the trigger, and `no-return` fails popup-enter, popup-escape, select-restore and escape-query.

The Android controls in the table were rebuilt from the `61918f92` packages on the correctly linked app, and each failed on a behavior check. `no-return` against the new fixture is in `returnFocusFixture`, and the others in `rebuiltControls`.

## Replay

Stage the Android app as for the [autofill replay](../combobox-autofill-android/README.md). Copy `App.jsx.template` to `App.jsx` and `metro.config.cjs.template` to `metro.config.cjs`, which records served modules per platform.

```sh
(cd "$APP" && stim start --json > "$RUN/metro.json")
python3 "$FIXTURE/run.py" --platform android --serial "$SERIAL" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/android"
```

For the iPhone, build a React Native 0.88.1 community template app with the packed packages installed, run `pod install`, and build with `RCT_METRO_PORT` set to the Metro port. Start `idb_companion` for the simulator as described for the [dialog Tab replay](../dialog-ios-trap-tab/README.md).

```sh
python3 "$FIXTURE/run.py" --platform ios --udid "$UDID" --hid-socket "$SOCKET" --idb-python "$IDB_PYTHON" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/ios"
```

For a control, pack it, stage it, restart Metro and run its scenes.

```sh
python3 "$FIXTURE/make-control.py" no-release "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/no-release.tgz"
sh "$FIXTURE/../combobox-autofill-android/stage-control.sh" "$APP" "$RUN/no-release.tgz"
```
