# Private useButton keyboard and focus on Android

The Base UI pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The pinned `useButton.test.tsx` blob is `74ea4038f1319bc34aa01dd31b718b9d6cd83eef`. The exchange covers the 19 generated partial declarations with simulated key phases or default click synthesis and the two associated Tab traversal declarations. Line 19 expands to separate Enter and Space runs, giving 22 original variants. The generated renderer tests keep their exact upstream titles. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/use-button/useButton.test.tsx) · [Selection and residuals](../selection-utilities.cjs)

The fixture mounts the packed private `useButton` on stock React Native View and Pressable hosts with the packed host adapter and the actual CompositeRoot context. The Android half mounts the committed tags and host props in an API 35 Robolectric Activity under React Native 0.88.1's ReactSurfaceView. Its ViewRootImpl receives Android KeyEvents. On each phase the fixture sends Android events to the matching Fabric handle and applies the resulting React commands in Android before moving to the next phase. The registered route uses the shipped `useNativeButtonKeyboard` and Android manager with generic RN key capture disabled. The focusable-disabled controls use the shipped disabled focus registration and turn on generic key capture so the suppressing hook receives actual key events. [Fabric fixture](../use-button-window.native.test.tsx) · [Android window](src/test/java/com/rnbaseui/keyboard/UseButtonWindowTest.java)

| Original line       | Mounted assertion                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 19, Enter and Space | Tab reaches the non-native host. Enter clicks once on down. Space clicks once on up.                                                                                                                                           |
| 120                 | The disabled stock button receives an imperative focus command and one matching focus callback.                                                                                                                                |
| 136                 | An explicit external disabled prop is overridden for focus inside CompositeRoot. The old and replacement host tags each receive a separate focus command. The Android accessibility node stays disabled.                       |
| 170                 | Tab reaches the disabled non-native control. Enter, Space, and the touch produce zero consumer key and activation callbacks. Android enters touch mode and blurs on contact. A keyboard-only trial sees blur once on Tab exit. |
| 282, 311, 345       | Space clicks once after keyup on the standalone button and once after keydown on the composite span and hash anchor.                                                                                                           |
| 368, 390, 412       | A Space down veto blocks the composite menuitem link and cell. The composite switch consumes the same keydown veto and clicks once.                                                                                            |
| 434, 463, 725       | Explicit and contextual native composites click once after Space keydown. Android produces no second click on release.                                                                                                         |
| 483                 | Two hook instances compose on the same host. Space and Enter each issue a single native activation command and call the consumer once.                                                                                         |
| 565, 597            | The Base UI handler veto suppresses composite Space and standalone Enter and Space. Both hardware phases are tracked.                                                                                                          |
| 635, 662            | Default prevention on Enter down or Space up suppresses the corresponding activation.                                                                                                                                          |
| 689, 756            | CompositeRoot context activates on Space down. An explicit `composite: false` activates on Space up inside the same context.                                                                                                   |
| 787                 | Enter passes the original keydown to the consumer before the single click.                                                                                                                                                     |

The six additional rows cover repeat on composite Space and on standalone Space and Enter, a direct stock Pressable as the custom host, the same event object at `onPress` and `onClick`, a press veto that suppresses the subsequent click callback, and disabled Tab exit without a touch. Activations expose the committed host as target and current target and the native command's payload names the same tag, key and `detail: 0`.

The intrinsic HTML button and its disabled attribute, HTML anchor focus, and the browser's Tab order remain browser observations. The pinned anchor includes a fragment href. Its assertions cover focus and the click count. The API 35 Window and the [packed Form renderer](../composite-form-space.md) cover different parts of lines 507 and 536. Installed Fabric mounting and event transport, physical keyboard and pointer delivery, and iOS remain open. The Android window exchange replaces JNI transport and uses fixture layout frames.

## Exact callback and Form controls at `33efef6f`

The current registered route passes 34 scenarios and the registered generic-key route passes 42. The release-only control for line 597 accepts Space down and calls `preventBaseUIHandler()` solely on Space up. It still sees both key callbacks and no click or activation command. The original veto on both phases remains a separate test.

The Form exchange records key, click and Form callbacks in one sequence. An accepted Space down produces `down`, `click`, `submit` or `down`, `click`, `reset`. The Form is the event target and current target, and the submitter matches the focused public Button ref. Both Form events can be canceled. The keyup delivers the key callback alone. Separate mounted click vetoes block submit and reset, and an ordinary Form-owned Button only clicks. With the legacy activation capability hidden, the same accepted Form actions follow one stock release click. The packed Form renderer separately verifies the named submitted value and preservation of an edited field after a reset veto.

The per-declaration catalog keeps the exact titles and parameter variants. Its Window registrations follow the same opt-in, key profile and scenario filter as the Jest fixture. The ordinary gate includes the generated and server equivalents and the dedicated Form cases.

Three isolated module edits exercise these assertions. Ignoring the text-navigation veto fails the link and cell while the switch and Base UI veto controls pass. Ignoring the Base UI flag at Space release fails the release-only case while the original two-phase veto and the default-prevention control pass. Substituting the Form for the submitter fails the submit case while reset, both click vetoes and the ordinary action pass.

## Packed results

The registered route passed all 28 cases. The generated behavior and server suites passed all 29 tests with exact mappings, including both line 19 variants.

In the unregistered Android baseline, Enter reached the consumer as a stock click on release. That gives line 19's Enter variant its expected total of one and fails line 787's keydown checkpoint. Space emitted a stock click on release as well as the hook's activation, producing two clicks for standalone and composite controls. The extra release click also bypassed the JavaScript veto in the menuitem link and cell and in the Base UI handler and default-prevention trials. The baseline applies the same per-phase checks to the same hook and hosts with the stock React Native key dispatcher supplying both phases.

With the registration and generic RN capture enabled, all 22 original variants and four additional controls passed. The two repeat controls failed. React Native 0.88.1's generic Android key payload omits the repeat flag, so a held composite Space and a held standalone Enter produce extra activations. The registered key dispatcher carries the repeat flag when generic capture is disabled.

### Generic capture repair

The repeat cases extend the pinned `useButton › event handlers › key: Space fires keydown then click on composite buttons` (line 311) and `useButton › event handlers › key: Enter fires keydown then click on non-native buttons` (line 787). The standalone release control follows `useButton › event handlers › key: Space fires keyup then click on non-composite buttons` (line 282). The replay also retains `useButton › event handlers › key: Enter does not click non-native buttons when keydown calls preventDefault` (line 635), `useButton › event handlers › key: Space does not click non-native buttons when keyup calls preventDefault` (line 662), and `useButton › event handlers › does not fire duplicate clicks for Space on native composite buttons` (line 463). The held-key variants are Android controls. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/use-button/useButton.test.tsx)

The parent delivered a stock `KeyDownEvent` with no `repeat` for both the first down and the repeated down. The root takes this snapshot before invoking the focused stock View's listener. The packed renderer processed the repeat as a fresh down, sent a second `activateButton` command, and the native scope emitted an extra `topClick` in response. In a native ancestor scope, Android's pre-IME dispatch consumed the key before it reached the root and the parent emitted no key at all.

The candidate intercepts only linked hardware repeats before the Activity's generic root dispatch. That path emits one bubbling `topKeyDown` with `repeat: true`, the same key and target, and zero activation commands or click events. Initial downs, releases, and unowned keys continue through the existing Activity callback and stock root. A native ancestor that consumes a key during pre-IME dispatch emits its linked phase directly. When generic capture is disabled, the existing registration delivers the three phases. The public stock Button still receives a stock native click on release, and a focused descendant retains the stock key events while the enclosing Button issues no activation command.

| Archive                      | SHA-256                                                            |
| ---------------------------- | ------------------------------------------------------------------ |
| React at `55185bba`          | `660774721b801a50f912d3767e6d7d7acef98711faed0dcb5d83a9a0b2412657` |
| React with the repeat repair | `424e8cc73fb13aa0601a09b23bc2a37fba655d3a37d4993b7cebe0492dc4c1e6` |
| Utils at both revisions      | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The expanded generic replay passed 36 of 36 on the candidate and 29 of 36 on the parent. The eight added cases cover stock and custom public Buttons, a containing native scope, ancestor capture, callback veto, focus leaving and returning during a hold, and a separately focused descendant. The Activity supplies repeat counts 1 and 3. The replay checks key order and payloads on both sides, command counts, and stock or command-driven clicks separately. Both default registered runs passed 28 cases. Two candidate controls passed with the bridge's `buttonActivation` capability hidden. The candidate also passed the 76 choice and Form cases, 46 Toolbar and standalone Button cases, 40 popup final-focus cases, six Menu-to-Dialog cases, and 36 focused generated, server and composite Form renderer cases.

Gradle compiled the Android sources unpacked from each React archive, and the Fabric replay resolved native modules from the corresponding extracted pair. The Activity ran Android API 35 key dispatch and stock React Native 0.88.1 Views. The fixture exchanged events and commands at the JNI boundary. Installed app transport and physical keyboard input remain unmeasured.

### Historical guard controls

An isolated copy of the React archive changed three guards in `dist/native/internals/use-button/useButton.native.js`. The JVM exchange completed and Jest detected five expected failures. The switch and custom stock Pressable passed.

| Removed guard                                              | Discriminating result                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Text-navigation check before composite Space activation    | Lines 368 and 390 each emitted one click despite `preventDefault`.                                 |
| `preventBaseUIHandler()` after a linked activation command | Line 483 issued two Space commands on down and received two clicks.                                |
| `keyEvent.repeat` checks                                   | A repeated composite Space down and standalone Enter down each issued one extra command and click. |

The modified React archive SHA-256 was `f692759c57a665632f0e75a29741153b5597db14c2fd3391042618c985bd5078`.

## Replay

Pack React and Utils from revision `1736bbc5` and extract both under `$app/node_modules/@rnbase-ui` using the [isolated package instructions](../composite-form-space.md#reproduce-with-isolated-package-archives). Supply the Android dependencies described in the [Gradle setup](README.md). The stock and registered routes used the same package bytes.

| Archive | SHA-256                                                            |
| ------- | ------------------------------------------------------------------ |
| React   | `364815f8e21824b6588e3598032649d633765d989314a2cd38fd315172003807` |
| Utils   | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Create a fresh `$exchange` per run. Start Jest in one terminal and run Gradle in another. The exchange writes focused tags, event payloads, activation commands and callback order for every phase.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_USE_BUTTON_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='use-button-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test --tests '*UseButtonWindowTest' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PuseButtonExchange="$exchange"
```

Set `RNBASE_USE_BUTTON_STOCK=1` on the Jest command for the unregistered stock baseline with generic key delivery. Set `RNBASE_USE_BUTTON_GENERIC=1` for the registered route with generic capture enabled. `RNBASE_USE_BUTTON_FILTER` selects scenario IDs.
