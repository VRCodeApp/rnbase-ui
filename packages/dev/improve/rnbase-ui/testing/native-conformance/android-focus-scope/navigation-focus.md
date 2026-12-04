# NavigationMenu keys and focus in an Android window

The pinned Base UI source has 14 targeted declarations across List, Root, and Trigger at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The Trigger declaration at line 200 expands to ArrowDown, Enter, and Space, bringing the total to 16 variants. The receipt records the inventory titles, declaration lines, source blob hashes, and per-variant results. The existing renderer covers portable event propagation, callback and retention behavior, and focus commands. [Pinned tests and measured results](navigation-focus-observations.json) · [Portable renderer tests](../navigation-menu-keyboard.native.test.tsx)

The mounted replay uses the public NavigationMenu, DirectionProvider, PortalHost, and Button exports from the archives. ReactFabric commits the host tree and queues focus commands. A Robolectric API 35 Activity projects the tree into stock React Native 0.88.1 Views and the packaged Android managers, then sends keyboard and pointer input through the window. The renderer accepts only the resulting native payloads. Focus assertions compare the window's focused View instance and its tag with the committed host and the public ref. The fixture provides layout and timestamps at the Fabric boundary. [Fabric exchange](../navigation-menu-focus-window.native.test.tsx) · [Android exchange](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

The mouse activation cases use a five-second hover-open delay so the timer does not race the down/up exchange between processes. The hover declaration uses the pinned default delays. The projected geometry arranges the List horizontally and the inline levels vertically. The Tab cases retain the normal PortalHost separation between the underlay and overlay.

On Space, the pristine package opens on generic key-down. The same gesture closes the panel when Android emits a stock click after key-up. The candidate leaves Space activation to the stock host click for the default Android trigger. Custom render hosts handle Space through their key callbacks.

| Pinned declarations             | Mounted Android observations                                                                                                                                                                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List 29 and 77                  | ArrowUp and ArrowDown stay inside the List callback boundary. PageDown bubbles once with the stock `Unidentified` key name. Right, Right, removal, Left focuses the original Middle, Last, and Middle hosts.                                                                                                                                |
| Trigger 167 and 200             | RTL ArrowLeft opens and ArrowRight leaves the menu closed. ArrowDown, Enter, and Space each open once on the candidate and preserve the exact trigger.                                                                                                                                                                                      |
| Root 1545 and 2031              | Mouse hover opens and closes while Before retains focus. A focused disabled trigger receives ArrowDown and Enter without opening or emitting a value change.                                                                                                                                                                                |
| Root 3295 and 3329              | Both nested arrow routes follow the expected trigger refs and return to the same links. The three-level case repeats the sequence inside Level 2 content.                                                                                                                                                                                   |
| Root 1492, 1520, 1567, and 1725 | The stock click opens the panel, then the release's hover-leave notification closes it. Escape from a link returns to the original trigger after keyboard opening. The separate keyboard switch opens the second item on ArrowDown with one callback. Mouse clicks activate the outside Button without giving the default View input focus. |
| Root 2184 and 2436              | The outside click preserves a manual exit until unmount, which completes once. After a keyboard click, native Tab bypasses the portaled Action, focuses Outside, and closes with `focus-out`.                                                                                                                                               |

Ten of the 16 original variants passed the mounted assertions without a recorded residual. Six variants preserved the mouse or Tab gaps in the table. The five controls cover the mirrored LTR pair, focus-command suppression with reversed Android geometry, an outside click while closed, Escape after keyboard opening, and switching after keyboard opening. The outside click control emits one action and no menu change while Android leaves input focus empty. Withholding the focus command leaves First focused even though React requests Middle.

The two archive runs produced the same assertion outcomes on every case except Space. The pristine run passed 20 fixture cases and failed Space. The candidate passed all 21 with the recorded residuals. The packed neighboring run passed 217 of 218 tests across 19 suites. The remaining placement test measured 463 ms against its 325 ms limit during that run. All 28 placement tests passed on an isolated retry with the same archives. The native-conformance typecheck reports four errors in the existing Select focus fixture. [Archive SHA-256s and validation counts](navigation-focus-observations.json)

The originals still use browser focus, mouse events, and DOM portal traversal. This replay measures the Android window with a projected Fabric tree. Installed Android Fabric event transport, device-level keyboard and pointer delivery, and iOS remain open. This audit ran without an APK build.

## Reproduce

Build and pack each revision into its own staging directory. Extract React and Utils under `$packed/node_modules/@rnbase-ui`. Use one fresh exchange directory per run. For the Android SDK and dependency paths, use the [API 35 Gradle setup](README.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
export RNBASE_NAVIGATION_FOCUS_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"

node "$fixture/__run.cjs" --testPathPattern='navigation-menu-focus-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

Start the Android half while the renderer waits for the first response.

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchNavigationFocusCasesInTheActivity' \
  -PnavigationFocusExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$robolectric_sdk"
```

Set `RNBASE_NAVIGATION_FOCUS_FILTER` to select case IDs with a regular expression. The default run checks both passing assertions and the recorded mismatches. Set `RNBASE_NAVIGATION_ASSERT_ORIGINALS=1` to require every selected assertion. Each case writes a result with its completed assertions, focus transitions, values, and commands. The raw exchanges and the archived packages used here are in `~/Library/Caches/rnbase-ui/navigation-arrow-window`.
