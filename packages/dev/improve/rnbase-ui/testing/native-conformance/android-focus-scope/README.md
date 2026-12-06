# Android popup keyboard focus

This JVM replay covers the Android trap variant of the pinned FloatingFocusManager declaration at line 982. The renderer test in the parent directory checks that opening the public Dialog mounts the three controls under the armed trap and closing it disarms the scope.

Gradle extracts the shipped `RnbaseHardwareKeyScope` and `RnbaseDialogKeyboard` from a packed React tarball. Robolectric mounts three stock React Android View hosts and the scope in an API 35 Activity. Key dispatch consumes Tab from Three to One and Shift+Tab from One to Three with the main looper paused. The sequence then visits Two and Three. Each key down immediately changes the focused View, and each key up preserves it. The clock stays fixed while the test checks the Choreographer animation queue after every action. Android can still schedule drawing for a focus change.

The controls check the ordinary modal mode with an outside focus destination and an actual missing-target focus retry. The retry adds an animation callback, and changing mode removes it. This confirms that the queue assertion can detect a pending focus frame.

Run the standalone Java test using Gradle 9.4.1 and JDK 17. Provide the API 35 SDK jar and the Robolectric 4.14.1 instrumented API 35 jar directory. The dependency directory contains the React Android 0.88.1 Debug AAR's classes jar, an existing `R.jar` with the React resource classes, Kotlin stdlib 2.2.21, Guava 33.4.8-jre, and the classes jars from AndroidX Core 1.17.0, AppCompat 1.7.1, Test Monitor 1.7.2, and Espresso Idling Resource 3.6.1. Robolectric and JUnit use the local Gradle cache.

```sh
gradle --offline --no-daemon -p packages/dev/improve/rnbase-ui/testing/native-conformance/android-focus-scope test \
  -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

The JVM replay establishes dispatched focus in the mounted Android model. Physical key delivery through a Fabric Activity, native drawing and screen readers, default modal window traversal, and the browser's DOM focus guards remain separate assertions.

## Initial Menu focus after a keyboard open

The public native Menu replay covers both trigger arrangements for all three declarations. The fixture preserves the pinned five rows, disabled third item, and nested submenu hierarchy. It adds a local `PortalHost` and uses the trigger's public ref to request the initial focus. [Pinned originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L1724) · [Fabric test](../menu-opening-focus-window.native.test.tsx)

| Original declaration                                        | Android window input in both variants                                                       | Highlight and native focus after release |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------- |
| focuses the first item after the menu is opened by keyboard | Enter down emits nothing. Enter up emits one stock click on Toggle.                         | Item 1                                   |
| focuses the first item when down arrow key opens the menu   | ArrowDown down emits one event through the registered trigger scope. Release emits nothing. | Item 1                                   |
| focuses the last item when up arrow key opens the menu      | ArrowUp down emits one event through the registered trigger scope. Release emits nothing.   | Item 5                                   |

For every row, a Robolectric Android 15 Activity uses the committed Fabric tags to mount stock React Native 0.88.1 Views and the shipped keyboard scope. The window initially focuses Toggle. With the popup mounted and before the component's focus commands run, Toggle still has focus in all six trials. The commands move input focus in the Activity and emit one blur on Toggle and one focus on the expected item. The arrow releases run after the focus transfer. The ReactFabric replay uses those events and verifies the original item's highlight remains the only one, with one opening callback. [Measured keys and focus](menu-opening-focus.json)

Android lists Items 1, 2, 4, and 5 as focusable in all six cases. The disabled third item is absent from that list. The original assertion that the active row has `tabIndex=0` and its siblings have `tabIndex=-1` remains open. The two runtime halves exchange events and commands at the Fabric boundary. Installed Android Fabric transport and iOS hardware delivery remain unmeasured. A control in the staged package replaces the initial-navigation `fromEnd` expression with `false`. It opens successfully but highlights Item 1 in both ArrowUp cases, failing those original assertions while the four other rows pass.

The captured package source was `fb1aa83c`. The React archive SHA-256 was `572835c8ba46f4021ae6d950c1a78c0bc4528d474765b1d594b5709d02663eac` and Utils was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

Two additional trials continue from the first focused item. For both contained and detached triggers, the Android window received Enter twice. The first release opened the Menu and its focus command moved focus to Item 1. The second Enter down left focus on Item 1, and release emitted one stock click there. The packed Menu called the item once, closed once with the reason `item-press`, and passed the same native event object to the item and the close callback. The Android click payload was empty before Fabric attached the target tag. The browser checks `MouseEvent.detail === 0`. Changing the native item’s default `closeOnClick` to false failed both activation trials and all six opening trials still passed. These two receipts use the React archive at `0b231796` with SHA-256 `a539f491efc0ecfa7f783e29b30cf76dda35b4f2cce7ebd1af8ba0e941adb6d9` and the same Utils archive. [Pinned activation test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L608)

Repeat with the packed archive resolver and a fresh `$exchange`. Use the Android dependency paths in the first section. Running Jest without exchange variables replays the checked-in Android samples.

```sh
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_MENU_OPENING_EXCHANGE="$exchange"
conformance=packages/dev/improve/rnbase-ui/testing/native-conformance
run_menu_opening() (
  cd "$conformance"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$PWD/select-aligned-packed-resolver.cjs" --runInBand \
    --testPathPattern='menu-opening-focus-window\.native\.test\.tsx$'
)
RNBASE_MENU_OPENING_CAPTURE=1 run_menu_opening
gradle --offline --no-daemon -p "$conformance/android-focus-scope" test \
  --tests '*MenuOpeningFocusTest' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PmenuOpeningExchange="$exchange"
run_menu_opening
```

## Private list arrow navigation and grid focus

The mounted replay covers 29 declarations and 32 expanded cases from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, test blob `50032c6b6f6a7b58f25dd5b9e528c01f367ee878`. The exact upstream titles stay associated with the original renderer tests. Each Android exchange case is registered by source line and, where applicable, RTL setting. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useListNavigation.test.tsx) · [Exact titles and mappings](../selection-private-list.cjs) · [Fabric exchange](../private-list-navigation-window.native.test.tsx)

| Lines                             | Cases | Focus assertions                                                                                                                                                                                                   |
| --------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 183, 194, 204, 214, 240           |     5 | Arrow opening selects and focuses the first or last native row. The menu adds no `aria-orientation` on line 183. Subsequent presses move focus and stop at the endpoints.                                          |
| 266, 291, 732                     |     3 | Opening skips an accessibility-disabled or hidden first row. An explicit disabled index stays skipped. An accessibility-disabled row receives focus on a later arrow when the supplied disabled indices are empty. |
| 444, 470, 498, 524, 552, 578, 686 |     7 | Both vertical wrap directions, horizontal LTR and RTL movement, and clearing selection when the open reference receives focus.                                                                                     |
| 898–1049                          |    10 | First enabled option after a click and ArrowDown or an Enter release, disabled-cell skips, same-column movement and wrapping, and row-local wrapping including the last row.                                       |
| 1197, 1210, 1250, 1296            |     7 | First enabled option, both horizontal directions through the wider grid, and wrapping on its last row in LTR and RTL.                                                                                              |

The packed private hook and the shipped `NativeHardwarePopup` project the committed Fabric tags and list registrations into a Robolectric API 35 Activity. The window dispatches arrows through `ViewRootImpl` while stock React Native 0.88.1 Views hold input focus. Each key reaches the registered source once and leaves the source focused until the command. The window applies the command with the shipped manager, asserts the destination after release, and returns its native key, blur and focus events for Fabric to verify. Native Enter emits one stock click on release. The single pointer opening starts with the original style of renderer click before the Android ArrowDown. The window applies `display: none` from the projected Fabric View to the Android host so the hidden item stays out of focus.

The line 183 control restores the generated list hook from base `169966cf` in the repaired pack. An imperative focus command from Fabric leaves Android focus on the reference when Android's stock View focus flag is disabled. The same command focuses the first row when the flag is enabled. Registered rows now use the existing scope focus command. The hook preserves the host-specific focus method used by `RnbaseDisabledFocusRegistration` for the accessibility-disabled row on line 266. The public Menu keeps its existing focus scheduler. The window uses the scoped key route with generic key events at their default disabled setting and enables React Native's imperative focus events to observe accepted focus transitions.

The exchange passed all 194 arrow presses and 16 Enter presses. The React archive SHA-256 for the restored hook control was `c5263ff6863fc5868a77af6c9c54aa162c77e08190fc68e74988d93447c6c5da`. The repaired React archive was `f389f2b49f9948eea17ba64120f79a042d35a0c6e44bf382f6de60b218a35eb6`. Both used Utils archive `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

Forcing LTR in the packed hook failed lines 552, 578, and the RTL variants of 1210 and 1250. The other 28 cases passed. The LTR control archive was `ad00cb6710683d4544b7aca4802d93bd5bd2b9d9cf50d515fc449817b523c771`. On line 214, removing the open list's arrow bindings let Android move to the next row before React issued its command. Repeat that control with only `214-tree.json` in a fresh exchange and `-PlistNavigationUnbound=true` on the Gradle command.

Installed Fabric transport, physical keyboard and pointer delivery, iOS focus and CSS `visibility: hidden` remain open. Virtualized grid declarations assert active index and already have separate renderer coverage. Nested lists, hover, text entry and click-only declarations keep their existing mappings.

Stage matching React and Utils archives with the [packed resolver](../README.md#native-useclick-phases) and use the Android dependency paths above. Use a fresh exchange folder for the projection and the resulting Android events.

```sh
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_LIST_WINDOW_EXCHANGE="$exchange"
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
run_list() {
  node "$fixture/__run.cjs" --testPathPattern='private-list-navigation(-window)?\.native\.test' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
}
RNBASE_LIST_WINDOW_PHASE=capture run_list
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*MenuOpeningFocusTest.privateListNavigation' -PlistNavigationExchange="$exchange" \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
RNBASE_LIST_WINDOW_PHASE=verify run_list
```

## Dialog with a display contents ancestor

`DialogContentsTabTest` exercises the sequence pinned in `DialogPopup.test.tsx` at line 193. The packed renderer observes the first editor focus request and the trap registration with a stock `View` styled `display: contents`. The JVM fixture mounts the flattened hierarchy with a stock `ReactEditText` and React View button. It applies the editor focus request, dispatches Tab, Tab and Shift+Tab, and checks that the sequence stays inside the popup. Its ordinary modal control confirms that Android's unbounded focus search can reach both outside buttons. Use `--tests '*DialogContentsTabTest'` with the Gradle command above and the editor dependencies below. Fabric flattening, hardware delivery and browser form layout still require their native or browser runtime.

## Empty Popover keyboard chain

The same command also runs the Menu boundary tests and the Popover empty-chain tests. It extracts the shared scope, manager, and each keyboard policy from the packed React tarball. The dependency jars used for the combined check include RN's resource classes, React Android, Kotlin stdlib, FBJNI, NativeLoader, SoLoader, Fresco's fbcore, infer annotation, Guava, and the AndroidX and test jars listed above.

The JVM mounts focusable RN hosts representing an already focused popup and trigger. It dispatches ordinary Tab and Shift+Tab through the real Android scope. A forward close runs the guarded native return command and focuses the trigger once. A backward close retains trigger focus without that command. A held key and the release after disarming the registration cannot dispatch a second close. Additional controls cover a populated chain with a raw EditText, explicit editor focus after a close request, wrong direction, and modified Tab. The combined Menu and Dialog suites check their existing boundary precedence.

The packed renderer covers the component half in both applicable trigger arrangements. It checks the native registration, the exact close event, the same popup during a held exit, one return from the popup, and zero requests from the focused trigger. Independent controls cover vetoes in both directions and a controlled close awaiting the new prop. The retained APK predates this capability. Physical delivery with the new bridge, automatic Android input focus at opening, same-tree hosts outside PortalHost, and the pinned browser focus guards remain separate.

## OTP composing text

The same Gradle command runs `OtpCompositionTest` from the packed Android source. Add `--tests com.rnbaseui.keyboard.OtpCompositionTest` to run only its six tests. The mounted React Native 0.88.1 `ReactEditText` creates its own Android InputConnection. The replay verifies the actual spans and text for `d`, `dd`, and `ddd`, a finish with no text change, a committed replacement, batched composing commands, immediate unmarked edits, and focus-loss cancellation and cleanup. The text log collapses duplicate AppCompat TextWatcher notifications for the same text. An independent run with the observer released checks the stock text changes and the absence of an unchanged finish notification.

For the editor tests, include the classes jars from AppCompat Resources 1.7.1, Emoji2 and Emoji2 Views Helper 1.3.0, CustomView 1.1.0, and Collection JVM 1.4.4 in `dependency_jars`. The mounted editor uses the existing Android resource class jar. The JVM fixture has no Fabric event transport. The [packed renderer replay](../ime-composition-coverage.md) observes the JavaScript behavior and accepts the fourth-slot focus command separately.

## Toast keyboard ownership

Run the command above with `--tests '*ToastShortcutTest'` and the combined Menu and Popover dependencies. The tests mount two active Toast viewports. A listener on the focused Android view records which key phases the shared scope delegates. Manual focus, a completed earlier F6 visit and an unavailable return target all leave ordinary F6 with that view. Removal, disabled state, hidden ancestry and blocked descendant focus each make the origin unavailable. If the origin becomes disabled between key down and release, the scope consumes its tracked release without emitting a stale restore command.

The positive controls enter the viewport with F6 and return to the exact origin with F6 or Shift+Tab. The [renderer cases](../toast-scoped-keyboard.native.test.tsx) check the PortalHost registration, expansion state and command sent for a delivered shortcut. Physical delivery on a Fabric build containing this routing change and the original browser default focus behavior remain open.

The [live Toast focus exchange](toast-focus-window.md) checks the pinned first-root and final-Action return paths, the complete reverse traversal, and Escape handoff in an index-keyed stack.

## Combobox with an external editor

Run with `--tests '*ComboboxTabTest'` to check the stock React Android editor and popup controls under a shared host. The renderer verifies that `initialFocus={true}` in the modal case requests One and places One and Two within the Android trap. The JVM dispatches Tab twice and observes Two and then One. A nonmodal Combobox with `initialFocus={false}` registers its exact editor and popup tags. In the JVM, Tab enters that popup at One and Shift+Tab returns to the editor. With no binding, Android's default focus search chooses the outside control instead. The enabled binding still permits forward exit after the last popup control.

The modal editor-owned cases exercise forward Tab twice across two openings. Ordinary Android FocusFinder selects the same outside control both times, and the packed renderer verifies one close with the accepted outside focus event per opening. DOM focus guards, physical Fabric key and focus delivery, and iOS traversal remain outside the replay. [Renderer cases](../floating-focus-combobox.native.test.tsx)

## Slider thumb hardware keys

Use `--tests '*SliderHardwareKeyTest'` with the command above and the editor dependencies. The test mounts stock React Native Views and a stock editor in an Activity. The zero-size sibling registers an exact adjustable host tag through the published manager. Android dispatch sends one `topKeyDown` and one matched `topKeyUp` to that host for the arrows, Page Up and Down, Home and End. Shift is preserved and held or duplicate downs emit once. Tab, unrelated hosts, and keys modified with Control, Alt or Meta can follow their ordinary routes. The stock adjustable delegate still exposes its range and dispatches increment and decrement to that thumb.

The `comparesTheSameStockThumbAndArrowWithTheInstalledManager` test also runs against the baseline archive from `d08a8612`. The old manager has no Slider registration prop and produces zero JavaScript key events from the mounted stock thumb. The public renderer checks the resulting host events, original native payload identity on commit, the usual change callback target, and one value change and commit per accepted change. `RNBASE_SLIDER_KEY_MANAGER=legacy` exercises a manager that provides other keyboard capabilities alongside the existing direct Slider key handler. [Renderer cases](../slider-hardware-key.native.test.tsx)

The adjustment cases use the pinned direction and orientation table and the public key callback cases. [SliderRoot line 2469](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L2469) · [SliderThumb line 135](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/thumb/SliderThumb.test.tsx#L135)

The browser `:focus-visible` assertions remain in their own coverage. Physical delivery with the candidate bridge on Fabric remains open. Builds that enable React Native's generic key delivery continue to use that route and its own key mapping. [SliderRoot line 2009](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L2009)

### Slider values after Android window dispatch

The original 125-case exchange used 124 upstream Slider rows and one disabled-sibling control. The test exports each mounted View tree, the Slider registrations for its exact native tags, and the original input sequence. Robolectric mounts stock React Native 0.88.1 Views and the Android scope from the same archive in an API 35 Activity. It sends forward and backward Tab and both adjustment key phases through the Activity's ViewRootImpl, and records the focused View and emitted events after each action. A second Fabric run checks the same tree and replays the captured events in order. The ordinary Jest invocation also checks the component when React Native supplies the key events directly.

The replay covers the pinned arrow, Shift, Home, End and Page key rows, including the two-thumb bounds, repeated limits, fractional steps, change reason and commit counts. It also verifies focus and blur identity, range validation when Tab leaves the Slider, and the measured Indicator styles. In the vertical RTL control, Tab skips a disabled first thumb. Left and Shift+Down change only the second thumb, from 50 to 51 to 41. PageUp after Tab leaves both values unchanged.

The Slider's linked Android registration preserves the fractional range on the stock adjustable node. The packed replay follows the original delegate's integer truncation and the repaired range in both keyboard modes. CSS custom properties, the inner HTML range-input attributes, installed Fabric transport and device-level layout remain open. [Mounted decimal ranges](slider-decimal-range.md) · [Mounted Enter deliveries](slider-enter.md) · [Mounted generic adjustment keys](slider-generic-keys.md)

### Sequential focus with an explicit negative tab index

The line 529 fixture starts with one adjustable thumb and no focused Android View. In the React archive from trunk `724837d7`, Fabric publishes the thumb as `RCTView` with `accessible: true` and `focusable: false`. Android's stock manager makes the accessible View focusable. The Activity starts in touch mode with empty input focus and dispatches hardware Tab through ViewRootImpl. The old bridge focuses the thumb. With the new default Slider.Control manager, input focus remains empty. Both runs start with the same thumb props. [Pinned SliderThumb test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/thumb/SliderThumb.test.tsx#L529)

| Mounted control                            | Trunk bridge at `724837d7`                                                                                     | Updated bridge                                                                                                                                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sole thumb, `tabIndex={-1}`, from no focus | Tab focuses the thumb                                                                                          | Tab leaves focus empty                                                                                                                                                                                                            |
| Sole ordinary thumb, from no focus         | Tab focuses the thumb                                                                                          | Tab focuses the thumb                                                                                                                                                                                                             |
| Range with the first thumb opted out       | Tab and Shift+Tab include the first thumb                                                                      | Both directions visit Before, the second thumb, Help and After in order                                                                                                                                                           |
| Explicit focus on the opted-out thumb      | The stock RN focus command reaches the thumb. The stock SeekBar sends increment and decrement on the same tag. | The same command and actions succeed. From that thumb, Tab reaches the second thumb and Shift+Tab reaches Before.                                                                                                                 |
| Live opt-out change and unmount            | Tab continues to reach the first thumb while mounted                                                           | Changing the index from -1 to 0 restores the stop on the same tag. Changing it back preserves current focus and skips the thumb on re-entry. Unmount removes its registration and leaves the second thumb and neighbors in order. |

Android's relative focus search uses the currently focused thumb as the origin when it was focused explicitly. When the window has no focused View, Android instead asks the hierarchy to restore default focus. The default Slider.Control handles that path for descendants with a current Slider opt-out registration. The original thumb ref, RN focus command, adjustable role, range and action dispatch stay on the same stock View. The Fabric replay receives the native increment and decrement and verifies the value moves from 40 to 41 to 40. The three new controls and the original case passed alongside the rest of the existing Slider exchange, for 128 mounted Android cases in total.

The native filter covers the default Android Slider.Control. A custom render host that replaces that View keeps its own traversal. Applications that explicitly wire native next-focus IDs still control those links. Android can also use the same default-focus restoration during automatic focus assignment. Installed Fabric key and focus transport, physical layout, screen-reader interaction, iOS traversal and the original HTML range input and document-body assertions remain outside this replay.

Repeat the exchange below with `RNBASE_SLIDER_KEY_MANAGER=stock` in both renderer passes and the `724837d7` archives to retain the original counterexample. The stock mode advertises the existing Slider key registration and shared tab exclusion property without the new control manager. The updated React package projects the same four Fabric cases with this older manager configuration. The earlier `legacy` setting still covers the seven direct-key renderer cases with a bridge that predates the Slider key registration.

To repeat the replay, stage the packed React and Utils archives under `$packed/node_modules/@rnbase-ui`, with the public `package.json` and `dist` inside each package directory. Use a new `$exchange` directory for each run. From the repository root, set the existing Gradle dependency paths described above and run:

```sh
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_SLIDER_KEY_EXCHANGE="$exchange"
conformance=packages/dev/improve/rnbase-ui/testing/native-conformance
run_slider_keys() (
  cd "$conformance"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$PWD/select-aligned-packed-resolver.cjs" --runInBand \
    --testPathPattern='slider-keyboard\.native\.test\.tsx$'
)
run_slider_keys
gradle --offline --no-daemon -p "$conformance/android-focus-scope" test \
  --tests '*SliderKeyReplayTest' --tests '*SliderHardwareKeyTest' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PsliderKeyExchange="$exchange"
RNBASE_SLIDER_KEY_PHASE=verify run_slider_keys
```

In the original 125-case exchange, an archive whose Slider event emitter overwrote `shiftKey` with `false` made the Fabric replay reject 33 cases and pass the other 92. [Packed Fabric tests](../slider-keyboard.native.test.tsx) · [Android replay](src/test/java/com/rnbaseui/keyboard/SliderKeyReplayTest.java) · [Original mappings and residuals](../slider-behavior-catalog.cjs)

Two additional archive controls disable one focus path at a time. Restoring stock default focus makes the sole opted-out thumb take focus again. Removing the relative filter makes Tab from Before visit the opted-out first thumb instead of the second thumb.

## Menu neighbors changed during close

The forward Menu cases at line 157 of `useTriggerFocusGuards.test.tsx` change the control after the trigger while accepting Tab. `AndroidMenuTabBridgeTest.forwardTabUsesTheOrderCommittedDuringControlledClose` checks the two native phases. Key down reports the original candidate and leaves focus on the item. Before the trigger registration receives the focus command, the fixture disables, removes focusability from, hides, removes, inserts or reorders a neighboring View. The command must focus the target in the updated order and leave it focused after the popup unmounts. The trigger uses stock ReactViewManager accessibility and focusability props for an accessible button with a negative tab index. The candidate's focusability change uses Android's View setter directly.

This mounted API 35 test exercises the shipped manager and Android FocusFinder. It supplies the committed hierarchy around the command. Backward traversal, Popover, DOM guards, and dispatch by an installed Fabric app remain separate checks.

For the forward Menu rows at line 239, the same Android test class mounts a trigger and just one portaled item. With no eligible outside control the key reports zero as its destination tag. On acceptance the trigger registration searches the committed hierarchy and focuses the trigger itself. The tests also insert the first neighbor or remove the last one before the command. Both trigger tab indices produce the expected Android input focus. The public Menu fixture checks that the received event closes once and keeps the trigger focused after unmount. [Renderer replay](../menu-tab-no-neighbor.native.test.tsx)

## Menu and Popover inside a modal Dialog

The pinned fixture places the `Inside dialog` button before the trigger for forward Tab and after it for Shift+Tab. The packed public renderer checks the default Dialog's React Native Modal, the child portal beside the Dialog's hardware scope inside that window, and the registrations for the child. It delivers focus events for the initial focus and pinned origins and checks one accepted `focus-out`, child unmount, the same parent popup and continued focus on `Inside dialog`. [Pinned fixture](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/useTriggerFocusGuards.test.tsx#L207-L237) · [Packed renderer](../trigger-focus-dialog.native.test.tsx)

The mounted JVM test uses an Android dialog window, stock RN Views and the packed manager. It dispatches both key phases through the window's ViewRootImpl and checks the actual focused View before and after child removal. The app Activity's outside control can take focus before the dialog opens and after it closes. It belongs to a different window during the sequence. The two controls with an unrelated trigger binding still allow Android to reach the child, so the fixture distinguishes the scoped wrap from ordinary backward traversal. [Mounted JVM test](src/test/java/com/rnbaseui/keyboard/TriggerFocusDialogTest.java)

| Route                                 | Android result and boundary of the evidence                                                                                                                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu forward from the item            | The native event identifies `Inside dialog` as the target. The renderer accepts the close and requests that target. The JVM applies the equivalent command and confirms the focused View through release and child removal. |
| Menu backward from the trigger        | The baseline jumps into the portaled item. The revised Dialog scope recognizes the matching Menu anchor and wraps to `Inside dialog` before the renderer sees the focus transition.                                         |
| Popover forward from its inner button | Ordinary Android traversal focuses `Inside dialog`. The renderer delivers that transition and verifies closure without a restoration to the trigger.                                                                        |
| Popover backward from the trigger     | The baseline jumps into the portaled button. The revised Dialog scope recognizes the matching Popover binding and wraps to `Inside dialog` before the renderer sees the focus transition.                                   |

Use the Gradle command above with `--tests '*TriggerFocusDialogTest'` and the full RN View dependencies. Run the packed renderer with `--testPathPattern='trigger-focus-dialog\.native\.test\.tsx$'`. Automatic opening focus, Fabric transport between the renderer and Android, app-hosted Dialogs without a separate native window, iOS focus order and the browser's DOM guards remain open. [RN View dependencies](../device/menu-tab/README.md) · [Archive resolver command](../README.md)

`PopupTriggerTabTest` uses stock React Android View hosts and the published manager for the other six rows at line 239. The baseline manager leaves all six key downs unconsumed. The descendant-aware binding delivers forward Tab from the final Popover child and Shift+Tab from the Popover or Menu trigger at both tab indices. Forward Popover sends the child tag to the existing guarded focus command. Shift+Tab keeps the already focused trigger in place. The tests cover a canceled key down, held repeats, release after disarming, the nested trigger's ownership, a second inside control, and delegation to Android when real outside candidates exist. The packed renderer checks the public close callback, vetoes, child ownership, and focus after unmount. The legacy Popover tests check both halves of the old protocol. The fixtures supply the focused origin and observe Android's ordinary focus search for delegated keys. Installed Fabric delivery, automatic Android focus on open, iOS hardware Tab and the DOM focus guards remain open.

## Controlled Menu and Popover trigger order

[ControlledTriggerOrderTest.java](src/test/java/com/rnbaseui/keyboard/ControlledTriggerOrderTest.java) exchanges real payloads with the [public renderer fixture](../controlled-trigger-order.native.test.tsx) for the 24 cases at line 157 and four additional cases in which the close callback disables the trigger. [Disabled-trigger results](disabled-tab-anchor.md)

The renderer opens each controlled popup and records the native host tags, registrations, order and props. The JVM dispatches Tab from the inside control or Shift+Tab from the trigger. A second renderer run delivers the resulting event, translates the Android tags to its corresponding hosts, accepts one `focus-out` close and captures the host commit at command emission. The JVM applies that commit to its stock React Android Views and invokes the emitted command with the recorded arguments. It checks focus at the command and after the renderer's unmount commit.

Each direction and family tests a disabled control, a negative `tabIndex`, `hidden`, removal, insertion and reordering. Disabled state goes through `ReactViewManager.setViewState`. The negative tabindex retains accessibility and uses the compiled exclusion registration because `setFocusable(false)` alone leaves an accessible Android View focusable. The hidden case projects the renderer's flattened `display: none` as `GONE`. Removal, insertion and reordering use the committed renderer membership and order. As a control, replaying the same command with the opening hierarchy reaches the old candidate. A separate command with an already-focused outside View leaves that View focused. The renderer also tests a canceled close for each route.

To repeat the exchange, create `open`, `key` and `close` directories under a fresh exchange path. Unpack independently built React and utils tarballs in `app/node_modules/@rnbase-ui/react` and `app/node_modules/@rnbase-ui/utils` under that path. Link their peer and runtime dependencies into `app/node_modules`. Run Jest through [the archive resolver](../controlled-order-resolver.cjs) with `RNBASE_TRIGGER_ORDER_EXCHANGE` set to the exchange path and `RNBASE_TRIGGER_ORDER_PHASE=open`. Use `--runInBand --testPathPattern controlled-trigger-order`. Run the Gradle command above with `-PtriggerOrderExchange` set to the same path and `--tests '*ControlledTriggerOrderTest.captureKeyDown'`. Repeat Jest with phase `close`, then Gradle with `--tests '*ControlledTriggerOrderTest.replayCommittedCommands'`.

Menu forward uses the existing portaled Menu command. Menu backward and Popover in both directions use a controlled popup registration on the shared host. The JVM exercises Android key handling and FocusFinder with React event dispatch and Fabric hierarchy publication represented by the exchange. The renderer captures public component behavior. An installed Fabric build with these bridge changes and the browser focus guards remain unverified.

The combined manager advertises the endpoint-only `popoverTabBindings`, descendant-aware `popupTabBindings`, and `controlledPopupTabBindings`. The renderer selects one boundary protocol from the advertised props and also publishes any eligible controlled registrations. The controlled protocol emits `popoverTabBinding` with a positive `menuTabTarget` and reuses the same native key latch as the boundary paths. With no outside destination the descendant-aware boundary supplies the original close and focus behavior. The mounted Dialog test recognizes the popup on the modal's backward wrap with either registration. The command preserves focus on an outside control already chosen by the app.

The independently packed `855e153c` baseline emitted the forward Menu command in all six cases, but the mounted focus had already fallen back to the trigger when the command ran. In both backward routes the ordinary Android search reached the opening candidate and the renderer closed without a command. The JVM's resulting focus reached the target for disabled, hidden, removed and reordered, and stayed on the candidate for `tabIndex` and inserted. In forward Popover the ordinary search reached the trigger in all six cases and the renderer stayed open.

| Independently packed React archive | SHA-256                                                            |
| ---------------------------------- | ------------------------------------------------------------------ |
| `855e153c`                         | `163806dfc0c5047b16ae2f2abd3e38f9da795ce496d4a8c554cc52f9ab1b9c18` |
| Standalone controlled-order repair | `dcad4da5c4c9243486e3591df776947770ae9eee359dc13e0e1537e8945e89f0` |

Both independently packed utils archives had SHA-256 `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07`. The resolver recorded the unpacked native exports for the renderer. Gradle extracted its Android sources from the corresponding React archive.

Each passing cell reached the target when the emitted command ran and kept focus through unmount. All 24 opening keys identified the old candidate. The same 24 commands reached the candidate with the original hierarchy. Omitting the captured tabindex exclusion in the four `tabIndex` cases also reached the candidate.

| Android route                      | Disabled | `tabIndex` | Hidden | Removed | Inserted | Reordered |
| ---------------------------------- | -------- | ---------- | ------ | ------- | -------- | --------- |
| Menu forward from item             | Pass     | Pass       | Pass   | Pass    | Pass     | Pass      |
| Menu backward from trigger         | Pass     | Pass       | Pass   | Pass    | Pass     | Pass      |
| Popover forward from inside button | Pass     | Pass       | Pass   | Pass    | Pass     | Pass      |
| Popover backward from trigger      | Pass     | Pass       | Pass   | Pass    | Pass     | Pass      |

## NavigationMenu with a bare popup

The pinned test focuses and clicks the trigger, then directly focuses the after-trigger DOM guard. Its handler finds no inner guard and focuses the trigger again. In the public native export, the bare popup and inline content contain plain text, and the trigger is the only focusable control. A mounted Android 15 window dispatches Tab and Shift+Tab through `ViewRootImpl`. Neither key changes input focus or emits a focus event. The packed Fabric renderer receives the original focus and click, confirms the popup is mounted and expanded, and observes no focus command. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/navigation-menu/root/NavigationMenuRoot.test.tsx#L2474)

The JVM test projects the packed renderer's committed host hierarchy and measured popup coordinates onto stock Android views. Gradle takes the keyboard scope from the same archive. The fixture requests focus only on the starting trigger. Android chooses each subsequent view. [Mounted JVM test](src/test/java/com/rnbaseui/keyboard/NavigationMenuTabTest.java)

| Open layout                                              | Tab from trigger | Shift+Tab from trigger | Subsequent Android traversal                                                                                                                                  |
| -------------------------------------------------------- | ---------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bare popup with plain text                               | Trigger          | Trigger                | With no other eligible view, no focus event is emitted.                                                                                                       |
| Bare popup and two outside buttons                       | After            | Before                 | Forward traversal wraps to Before and returns to the trigger.                                                                                                 |
| Inline links and two outside buttons, without a viewport | Link One         | Before                 | Forward traversal reaches Link Two then After. Backward traversal from After reaches both inline links and the trigger.                                       |
| Portaled viewport with two links and two outside buttons | After            | Before                 | Forward traversal from After reaches Link One then Link Two. Backward traversal wraps from Before to Link Two, then reaches Link One, After, and the trigger. |

Android can leave the trigger when an eligible view exists. The viewport row reflects this `PortalHost` layout, where the outside buttons are in the underlay and the viewport is in a separate surface. The captured stock Android `topBlur` and `topFocus` payloads contain the target tag. On the original packed runtime the popup stayed expanded after all six routes that moved outside, because its blur handler required a `relatedTarget`. The repaired public NavigationMenu consumes the next accepted focus from its PortalHost. Each outside route closes once with `focus-out`, internal moves keep the menu open, and the component issues no return-focus command. Cancellation keeps the menu open and requests dismissal once even if a custom blur supplies the destination. An ordinary click on the outside button closes the popup with `outside-press`. The literal DOM guard, installed Android Fabric transport and iOS traversal remain open.

To regenerate the captures, use the packed resolver described above with `RNBASE_TRIGGER_ORDER_ARCHIVES` pointing to the unpacked app. Create `open` and `key` directories under a separate exchange path. Run `navigation-menu-tab-boundary.native.test.tsx` with `RNBASE_NAVIGATION_TAB_EXCHANGE` set to that path and `RNBASE_NAVIGATION_TAB_PHASE=open`. Run the Gradle command above with `-PnavigationTabExchange` set to the same path and `--tests '*NavigationMenuTabTest'`. Run Jest again with the same exchange path and the phase unset to replay the captured events. Regular Jest runs use the checked-in Android captures. [Captured routes](../navigation-menu-tab-routes.json)

## NavigationMenu sizing

The packed API 35 replay derives popup and child rectangles from committed ReactFabric hosts with stock Yoga. It checks insertion, retained nested and top-level switches, hiding the active subtree, and surface resizing. Observer controls distinguish the intrinsic resize from the positioner's anchored placement. [Sizing report and replay](navigation-menu-sizing-window.md)

## Combobox Space

With an open popup and an empty editable input, Android routes a plain hardware Space to the Combobox. A highlighted option activates once. With no highlight, the input stays empty. A nonempty editor keeps the space for typing. The native scope rechecks the current editor and IME composing span before consuming the key.

Run the Gradle replay above with `--tests '*ComboboxSpaceTest'`. It dispatches key events to a focused stock ReactEditText, checks the event's target and value, and checks repeats and release after the registration changes. The packed renderer exercises selection and popup dismissal. Installed Android delivery and iOS hardware Space remain open.

### Typing on a filterable trigger

Menu and Select return focus to the filter when the open trigger receives an arrow or a printable character. The Android hardware scope registers the active trigger and sends an accepted character to the stock editor through its input connection. The editor replaces the current selection and applies its length limit. The registration ignores stale trigger tags and preserves an ongoing composition or focus that moved to a third control.

`FilterTriggerKeyTest` compares the change events from typing `b` directly in a mounted Android editor with those from typing it on the trigger. Both paths produce the single-character value `b`. Robolectric and the stock RN text watcher report that same value twice with successive event counts. The renderer replays both events on the registered editor and verifies that only Beta remains. It also verifies that ArrowDown highlights Alpha. The tests cover Android API 35 in the JVM and the packed renderer. Installed keyboard delivery and iOS text transfer remain open.

## Tab dismissal from a highlighted popup list

The shared Base UI declarations at lines 974 and 988 of `packages/react/test/popupListConformanceTests.tsx` open each list, move the highlight, and press Tab or Shift+Tab. The packed renderer runs the original close, focus and selection assertions for Menu, Select and Combobox. Its ordinary Jest run uses the six routes in `popup-list-tab-routes.json`.

For a live exchange, create an empty directory with `open`, `key`, `command` and `final` subdirectories. Set `RNBASE_LIST_TAB_EXCHANGE` to its absolute path for the renderer runs. Use the same packed archive for the renderer and the Gradle command above.

1. Run `popup-list-tab.native.test.tsx` with `RNBASE_LIST_TAB_PHASE=open` to write the mounted hosts, registrations and current focus.
2. Run the Gradle test with `-PlistTabExchange="$RNBASE_LIST_TAB_EXCHANGE" --tests '*PopupListTabTest' --rerun-tasks`. The API 35 Activity mounts the host hierarchy and dispatches both key phases through Android’s window input path.
3. Run the renderer with `RNBASE_LIST_TAB_PHASE=command`. It checks the emitted event and writes the four focus commands issued by Menu and Select. Combobox uses ordinary Android traversal.
4. Repeat the Gradle test to execute the commands on their registered trigger scopes. Run the renderer again with `RNBASE_LIST_TAB_PHASE` unset to verify every observed destination against the original assertion.

The Android fixture projects the app-hosted portal and places its controls in a column using the renderer's ordering and sizes. It assigns no next-focus IDs. Its commands run while the source row is mounted. Native commit ordering during removal, a separate modal window, iOS traversal and installed Fabric hardware input remain open.

The continuous Window replay covers the same six originals from keypress through close. It opens the packed list with ArrowDown, highlights the second item with a second ArrowDown, then dispatches both phases of Tab or Shift+Tab. Menu and Select report the focused item and intended destination on keydown. Forward Tab lands on the following control and Shift+Tab lands on the trigger. Combobox retains focus on its editor during highlighting, then moves to the following or preceding control on keydown. The committed option roles let Android distinguish virtual Combobox options from popup controls that take Tab. In every case the settled accessibility node matches the destination recorded before dismissal, the trigger reports collapsed, and neither item activation nor value change occurs. The Select popup may retain its host during exit. The pinned helper checks the trigger's expanded state for closure. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L974-L1004)

Run the packed list exchange with `RNBASE_POPUP_SCROLL_FILTER='-commit-(shift-tab|tab|escape)$'`. The stock Android API 35 keys and generic-key profiles use React `70d1c4f77f826cfa713cd44f63ecb18679a1961d46171bef9697169d4ce06b7f` and Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The three Escape cases check that focus returns to the trigger. Removing the native Tab destination in either Menu or Select fails both directions for that component. Canceling Combobox focus-out fails both Combobox cases, while giving its options a button role fails only forward Tab. All four single-member controls preserve the three Escape cases in both profiles. Installed keyboard delivery and UIKit traversal remain separate measurements. [Window fixture](../popup-list-scroll-window.native.test.tsx) · [Archive setup and commands](popup-list-scroll.md)

## Radio selection with arrow keys

The packed Fabric replay checks RadioRoot line 226 and the two direction variants of RadioGroup line 941 at Base UI revision `ecd391a1`. An Android mouse contact on the already selected radio reaches the plain View ancestor once. After the counters are cleared, ArrowDown focuses and selects the second radio with zero child or parent clicks. The LTR and RTL groups also accept Tab from the preceding View. With Shift held, the horizontal next arrow moves to the second radio and ArrowDown moves to the third. The Activity checks the actual focused View before and after each command and key release. [Radio renderer replay](../radio-hardware-arrows.native.test.tsx) · [Android Activity](src/test/java/com/rnbaseui/keyboard/RadioArrowKeyTest.java)

Previously the scope ignored both shifted horizontal keys. The Radio group's bindings now opt in to Shift for all four arrow keys. The JVM checks that Alt, Ctrl, Meta, and Ctrl+Shift produce no scoped key. With generic React Native key events enabled, the stock JSKeyDispatcher supplies the events on the focused host. The renderer issues one focus command for each accepted press in both modes.

The same exchange also covers the two pinned RadioGroup selection declarations at lines 166 and 788. Both original radio hosts retain their identity while focus moves. The canceled case stays unchecked and untouched, and the accepted case checks the destination and touches the Field. The read-only and disabled controls also exercise both arrows. [RadioGroup selection audit and archive identity](radio-arrow-selection.md)

To repeat the exchange, use the same extracted React and Utils packages for both renderer runs, with the React archive supplied to Gradle. Start in the native conformance directory. The first Jest run writes the mounted tags, focusability, key bindings and focus commands. Gradle returns the dispatched events and resulting focus. The verify run reads the Android results back.

```sh
export RNBASE_RADIO_ARROW_EXCHANGE="$(mktemp -d)"
node __run.cjs --testPathPattern=radio-hardware-arrows
gradle --offline -p android-focus-scope test --tests '*RadioArrowKeyTest' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PradioArrowExchange="$RNBASE_RADIO_ARROW_EXCHANGE"
RNBASE_RADIO_ARROW_PHASE=verify node __run.cjs --testPathPattern=radio-hardware-arrows
```

The exchange joins two mounted runtimes. The Android Activity receives the keyboard events and applies the renderer’s focus commands. For the click case the Activity first focuses the radio with requestFocusFromTouch. The renderer delivers the recorded mouse stream separately. Installed Android hardware delivery remains unverified. [Android mouse payloads](../android-drawer-text-selection/choice-click.md)

The RadioGroup test at line 866 starts with three radios and a button on either side. The former Android package exposed all three radios during sequential focus search. After eight arrow moves returned to the first radio, Tab advanced to the second radio in both LTR and RTL. The stock group now supplies one radio to Android's forward and backward focus search. The full replay exits to the following button, returns to the first radio, moves to the third radio with the direction-specific previous arrow, exits backward, and returns to the third radio. The Activity checks each resulting focused View. All three radios remain clickable and available to directional focus search, and an unrelated focusable child survives the group filter. [Pinned RadioGroup declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio-group/RadioGroup.test.tsx#L866)

This behavior uses the Android view manager for the default group View. Groups rendered through an app-supplied native root or a group-level Pressable keep that host's focus search. The retained app was unavailable for an installed Android replay. The iPhone measurements cover the related ArrowDown and shifted-arrow sequences. [iPhone results](../../device/radio-arrows-ios/README.md)

### Leaving and returning after an ignored arrow

RadioGroup line 819 has four cases. In three, two radios are enabled and Android receives ArrowDown with Meta, Control or Alt. In the fourth the second radio is disabled and Android receives plain ArrowDown. The Activity starts with focus on the first radio. It dispatches each key down and up through the window. In every case ArrowDown kept focus on the first radio, Tab moved to Outside, and Shift+Tab returned to the first radio. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio-group/RadioGroup.test.tsx#L819)

The React archive at `326ce28c` passed all four cases. The modified arrows produced zero scoped key events. With only one enabled radio the Activity emitted one ArrowDown on its registered scope. The packed renderer delivered that event, issued zero focus commands, and kept both radios unchecked through the observed focus transitions. The change callback remained silent. The companion renderer cases also send the modifier payloads directly and check default prevention.

Allowing any modifier through the scope broke all three modifier cases. Removing the forward Tab filter landed on the second enabled radio. Selecting on refocus checked the first radio in all four cases. Each control used an independently modified archive. The Android exchange uses a Robolectric API 35 Activity. Installed Android input delivery remains open.

## Accordion and Collapsible activation

The packed ReactFabric renderer captures the mounted View hierarchy, tags, focusability, roles and accessibility state for both Accordion trigger shapes and for an enabled and disabled Collapsible. A Robolectric API 35 Activity mounts stock ReactViewGroups with those properties. It gives the preceding button input focus and sends Tab down and up through the window. The enabled trigger receives focus. The disabled trigger is skipped in favor of the following button. The Accordion header stays an Android accessibility heading while its trigger receives keyboard focus.

Two Enter presses and two Space presses per route emitted no click on key down and one click at the focused tag on key up. The renderer replays the captured events against the same public components. Each enabled panel mounts, unmounts, mounts and unmounts, emitting exactly the corresponding four changes. In the disabled case, the following button receives all four clicks while the panel stays closed. This joins the window's actual key dispatch and default click payloads to the JavaScript Fabric renderer. Installed Android input delivery for these disclosures remains unmeasured. [Android Activity](src/test/java/com/rnbaseui/keyboard/DisclosureKeyboardTest.java) · [ReactFabric test](../disclosure-keyboard-fabric.native.test.tsx) · [iPhone observations](../../device/disclosure-keyboard-ios/README.md)

Three independently altered event recordings failed the corresponding renderer test. They moved the first Space click to key down, duplicated a release click, and reported the preceding button as the disabled trial’s Tab destination. Setting the header’s Android `accessible` flag to true also failed both Accordion Activity cases because Tab focused the heading.

Use the dependency and archive locator arguments from the Gradle example above. From the native conformance directory, set `RNBASE_DISCLOSURE_EXCHANGE` to a new directory and use the same packed React and Utils archives for both Jest runs. Provide `SELECT_PACKAGE_STAGE` (the standalone package directory containing node_modules), `SELECT_PEER_ROOT` (the workspace npm/@rnbase-ui directory), and `SELECT_PACKAGE_RESOLUTION` (a writable log file).

```sh
node __run.cjs --resolver "$PWD/select-aligned-packed-resolver.cjs" --testPathPattern=disclosure-keyboard-fabric
gradle --offline -p android-focus-scope test --tests '*DisclosureKeyboardTest' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PdisclosureExchange="$RNBASE_DISCLOSURE_EXCHANGE"
RNBASE_DISCLOSURE_PHASE=verify node __run.cjs --resolver "$PWD/select-aligned-packed-resolver.cjs" --testPathPattern=disclosure-keyboard-fabric
```
