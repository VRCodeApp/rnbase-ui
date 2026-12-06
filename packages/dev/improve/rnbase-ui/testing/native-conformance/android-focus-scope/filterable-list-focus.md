# Filterable popup list input focus on Android

The four declarations in Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` run once each through `MenuFilterRoot.test.tsx` and `SelectFilterRoot.test.tsx`. The Android replay uses the public FilterProvider, trigger, editor, list, group label and three items in both families. The same packed React archive supplies the Java focus primitive and the React components. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/filterablePopupConformanceTests.tsx#L288) · [Mounted cases](../filterable-list-focus-window.native.test.tsx)

| Line and exact title                                                                      | Menu.FilterProvider                                                                                                                                                                                               | Select.FilterProvider                                                                                                                                           |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 289 · returns focus to the input when a press focuses the list                            | A mouse press hits the label and leaves the editor focused. A list request during the press focuses the list, then the packed Menu restores the editor before release.                                            | The same sequence restores the editor from the ScrollView.                                                                                                      |
| 303 · returns focus to the input when a touch press focuses the list after the touch ends | Down and release hit the label with the editor still focused. The subsequent list request accepts focus. The baseline leaves focus on the list. The repair issues an editor focus command and Android accepts it. | Down and release hit the label with the editor still focused. The subsequent request transfers focus to the ScrollView and the editor regains it on both packs. |
| 323 · keeps focus on the list when a screen reader moves it there from the input          | With the editor focused and no intervening pointer event, an explicit request puts input focus on the list and it stays there.                                                                                    | The ScrollView also retains input focus after the same request.                                                                                                 |
| 335 · leaves focus on the list when the input did not have it                             | The actual touch opening leaves the editor unfocused. A list request gives it input focus and it stays there.                                                                                                     | The actual touch opening and ScrollView request give the same result.                                                                                           |

The nested label renders as a stock native View through each public GroupLabel. The fixture verifies the hit tag and the dispatched pointer down and up targets. For 303 it also checks the stock touch click and advances the Android looper by 20 ms after release. Android keeps the editor focused during contact. A later explicit request makes the stock list take input focus, so the test observes the component's restoration on an actual focus transfer. For 289 a second request after release proves that the first transfer consumed the press. In 335, attempting to blur the only editor after mouse opening made Android immediately refocus it in the mounted window. The replay uses the touch-opening setup described in the source comment to verify the intended no-editor-focus precondition. [Window observations](filterable-list-focus-observations.json)

Unbounded Menu uses a stock React View and Select uses a stock React ScrollView. Menu also uses ScrollView when its list has a height bound, so the replay covers all four rows with a bounded Menu as supplemental cases. Android's plain ScrollView focus request uses its default descendant preference and focuses Alpha in both scroll hosts. For the list-specific request the fixture uses the shipped popup focus primitive, which temporarily prefers the ViewGroup itself for the stock request. It verifies an accepted window focus transfer to the exact list tag before applying any new editor command.

In the unbounded Menu the Android touch-end event completes the Pressable activation before React handles the pointer-up event. Clearing the pending press from that activation lost the editor owner before delayed focus could reach the list. The repair remembers that the original pointer was Android touch and preserves ownership for 150 ms after click or pointer release. It consumes that ownership on focus. A delayed independent list request also remains on the list after the window expires. Reinstating only the old click handler in the repaired archive reproduces the Menu failure with Select and the remaining controls still passing.

The API 35 Robolectric Activity mounts stock RN 0.88.1 View, TextInput and ScrollView managers and dispatches input through Android's window. The Java process and packed Fabric harness exchange projected tags, props, native events and commands. Layout and the JNI transport are provided by the fixture. The observations cover window input focus, with installed Fabric delivery, iOS, Android accessibility focus and Safari VoiceOver navigation still open. Browser compatibility mouse events also remain outside this replay. The exact DOM `MouseEvent.defaultPrevented` assertion in adjacent `ComboboxItem.test.tsx` line 251 remains browser coverage. [Pinned Combobox assertion](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/item/ComboboxItem.test.tsx#L251)

## Reproduce

Build and stage both archives using the [isolated package staging example](../composite-form-space.md#reproduce-with-isolated-package-archives) and the [API 35 JVM dependencies](README.md). Start the React harness first and use the same React archive for both halves.

| Archive                                        | SHA-256                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| Baseline React at `39418ce8`                   | `1675c2d27494f275aa08c7c6372471e10269468c0d73748a78721cd595f99386` |
| Repaired React                                 | `fd6bd69bd82d0d6ce2d500311af1214ba70f9e9e09558036f13bfb8bc89b1dca` |
| React with only the old click handler restored | `967abd845bd8b3f5c290b1911327f0e0e251fd8a0881307514bd652e04c503d7` |
| Utils for all runs                             | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

```sh
RNBASE_FILTER_LIST_FOCUS_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='filterable-list-focus-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchFilterListFocusInTheActivity' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PfilterListFocusExchange="$exchange"
```

To repeat the isolated control, replace only the emitted `onClick()` in `dist/native/filter-dropdown/list/useNativeFilterListFocus.native.js` with `onClick: clearPress` before repacking React. Each exchange writes an exact title and a phase trace for every scenario.

The repaired pack passed 15 mounted scenarios and 106 neighboring conformance tests across nine suites. The baseline and isolated counterfactual each passed 14 of 15 mounted scenarios, with Menu 303 the only failure. The focused inventory matched each of the eight exact declarations once as `dedicated-shared-partial`. Both strict native fixture type checks, the NodeNext and Bundler native React type checks, `vp check`, `vp test run` and the 18 AST tests passed.

## Mouse, finger and stylus opening focus

The shared input-focus declaration at line 75 supplies three contacts to each public filterable popup. The upstream fixture focuses the trigger before each contact, locates the search editor named “Filter,” checks its focus callback and checks that no option is active. The Android exchange starts a fresh Activity per contact and sends a down and up at the center of that trigger. The Activity records the hit tag, the actual focused view and the editor’s accessibility node. The packed public component records the focus and open callbacks. [Shared declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/filterablePopupConformanceTests.tsx#L75)

| Contact at the Menu or Select trigger | Default RN event flags                                       | Pointer dispatch enabled                                     |
| ------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------ |
| Primary mouse                         | The editor receives focus and one focus callback             | The editor receives focus and one focus callback             |
| Finger                                | The editor receives zero focus callbacks and stays unfocused | The editor receives zero focus callbacks and stays unfocused |
| Stylus                                | The editor receives zero focus callbacks and stays unfocused | The editor receives zero focus callbacks and stays unfocused |

All six opens report `trigger-press` once. The searchbox has the Android accessibility name “Filter,” an empty active-option state and no active-descendant prop. On the parent, with default event flags, Android identified the two primary mouse starts but the component treated their responder releases as touch. A filterable trigger now remembers the native primary-mouse start and matches its surface, target, pointer identifier and time to the responder release. The stock binary that lacks the optional start query retains the prior default behavior. The pointer dispatcher supplies its own tool identity.

Each family also exercises two separate mouse presses. The caller refuses every request during the first press, then accepts the second. The trigger stays collapsed and the editor stays unfocused during the refused gesture. On pre-fix `c2a93972`, pointer dispatch could deliver a second opening request from the compatibility responder after the caller vetoed the pointer-down request. The separate one-shot veto replay now verifies exactly one request on that first gesture in both families. The popup stays closed, and a fresh press opens it once. [One-shot mouse veto replay](filter-mouse-open-veto.md)

| Packed archive                            | SHA-256                                                            |
| ----------------------------------------- | ------------------------------------------------------------------ |
| Parent React at `14d88b42`                | `a8a6ad12493c146c96b20bcc3e57d516f052d0cf484522b298ffd5af2c59caeb` |
| React with responder mouse classification | `db277795fb736f77448ef91b118c9aca781cfc51ef5e1732571b0ac982f8de7f` |
| React with Menu classification removed    | `41262eaf12027e2a4f5ba77ea4eb9c59273519b4983d89fa454d1be1ec853555` |
| React with Select classification removed  | `b660ff7da9a0278ef0582ca00d33ce21cd82f834f66a6edd1635151909fa395c` |
| Utils for all runs                        | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Use the replay commands above with `RNBASE_FILTER_LIST_FOCUS_FILTER='-open-'` to run the eight opening scenes. Pair `RNBASE_FILTER_LIST_FOCUS_DEFAULT_FLAGS=1` on the renderer with `-PfilterListFocusDefaultFlags=true` on Gradle for the default responder route. Add `RNBASE_FILTER_LIST_FOCUS_LEGACY=1` on the renderer to withhold the optional mouse query. Each control archive replaces only `const responderMouse = mouse.takeMouse(event);` with `const responderMouse = undefined;` in the indicated family's native open-method module. Both registrations retain the qualification for the browser's synthetic compatibility-event sequence. Installed Fabric transport, physical contact delivery and UIKit opening focus remain unmeasured here.

The default profile passed eight opening cases. The pointer-enabled profile passed the same eight plus the 15 list-focus cases above. Restoring the old classification in either family failed only that family’s default mouse-open and mouse-after-veto checks. The four finger and stylus originals passed both controls.

## Select keys when the list receives focus

The seven SelectFilterRoot cases open a public filtered Select with Australia, France, Germany and Japan. The named search editor first has Android input focus. An explicit focus request then moves focus to the list, as in the pinned test setup. The replay sends paired Android keyboard down and up events through the Activity and records the focused View, editor contents, public callbacks and mounted option IDs. [Upstream scripts](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/filter-root/SelectFilterRoot.test.tsx#L1414)

| SelectFilterRoot line | Observed result on Android API 35                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1428                  | Two Down presses keep the same list View focused and point its active descendant at Australia, then France.    |
| 1446, 1471            | Down, Down and Enter or Space call `onValueChange` once with `fr` and reason `item-press`.                     |
| 1455                  | End highlights Japan and Home highlights Australia while the list retains focus.                               |
| 1480                  | Typing `g` on the list focuses the editor, sets its text to `g` and leaves Germany as the only visible option. |
| 1492                  | Typing `g` while France has focus transfers the character and focus to the editor.                             |
| 1504                  | Up from the first highlight returns focus to the editor and clears its active descendant.                      |

On the previous packages at `1c201799`, the first Down moved Android focus into Australia. The stock route lost all seven original behaviors. With generic keys enabled, the printable and selection scripts passed, but list focus and the two endpoint scripts still failed. The repair registers the open filter list with its portal's keyboard scope. The scope delivers navigation to the focused list before Android searches its children for a focus target. Stock printable keys bubble from the focused option or list to the existing filter handler. A caller canceling a list arrow or an option character receives one event and prevents the corresponding change.

The stock profile passed 17 mounted cases and the generic profile passed 32, including the seven originals and both cancellation controls in each. Removing the list registration alone lost all nine stock checks. Restricting printable delivery to the list itself lost only the two checks starting on a focused option. Linking the candidate JavaScript to the previous Java bridge reproduced the stock baseline. The 95 adjacent renderer checks passed with exact catalog accounting.

Use the replay commands above with `RNBASE_FILTER_LIST_FOCUS_FILTER=select-list-key`. Run once with the default flag pair above and once with generic keys and pointer events enabled. Matched SHA-256 digests are `027ad02d0cf6010c9dc241577f976ad08cfe31b6081b5a91073aabd158cea8e8` for React and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for Utils. The parent React digest was `f4cb974c39a2748d3c0ea3e2ba6d8e0e13efa631323f8156d4d14ff71476de6e`.

The active-descendant comparisons at 1428, 1455 and 1504 read React Native host props. Those rows retain their qualification for literal HTML attributes. The Window replay exercises keyboard input after an explicit focus request. TalkBack, VoiceOver and installed hardware delivery remain unmeasured.

## Tab from a filtered Select editor

The two line 1169 arrangements open Select with Enter on the focused trigger and a filter value of `a`. Tab closes the popup once with `focus-out` and places Android Window focus on the following independent editor. At line 1196, Shift+Tab closes the popup and returns focus to the trigger. At line 1213, canceling that close request keeps the same editor focused and the popup visible. The harness checks native focus identity and popup visibility after Android dispatches the key. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/filter-root/SelectFilterRoot.test.tsx#L1169)

| Android API 35 replay                                  | Stock | Generic keys and pointer events |
| ------------------------------------------------------ | ----: | ------------------------------: |
| Parent `201c688e`, four original arrangements          |   0/4 |                             1/4 |
| Repaired pair, original arrangements and four controls |   8/8 |                             8/8 |
| Whole filterable list focus suite                      | 25/25 |                           40/40 |
| Menu filter Shift+Tab and canceled close               |   2/2 |                             2/2 |

Both parent profiles moved forward focus to the default Clear button. The generic profile already handled an accepted reverse close. With the repair, the editor receives one public key-down. A caller can veto it in either direction. An additional editor or an explicitly tabbable Clear receives focus before the external editor, and the popup stays open until focus leaves.

With the forward boundary removed, all five forward checks failed. With the boundary active but public key dispatch disabled, the native focus move bypassed the caller and the same five checks failed. Removing the editor's reverse registration failed only the three reverse checks. Pairing the updated JavaScript with the parent Java implementation also bypassed the forward caller handler. All three controls changed one React archive member each. All 95 adjacent renderer checks passed with exact inventory accounting.

Use `RNBASE_FILTER_LIST_FOCUS_FILTER=select-filter-tab` with the Android and React commands above. Matched archive SHA-256 values are `96e932270cacacf82865b6b27cc2c460ad58f075a82a3a73a12c533de0e7e2b8` for React and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for Utils. These results cover the mounted Android Window and the public handlers reached by the Fabric harness. Installed keyboard delivery and UIKit traversal require separate measurements.

## Held mouse release on a filtered Select

The line 1259 arrangement opens a multiple Select with a primary mouse press on the trigger. Hover highlighting is off. The press focuses the editor before release. With the button held, the window hits Germany's nested text, moves eight points down and advances the Android input clock by 450 ms. Releasing over the same text selects Germany once with reason `item-press`. The same Android option View changes from unselected to selected and the same editor keeps Window focus. The popup stays open. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/filter-root/SelectFilterRoot.test.tsx#L1259)

On parent `193e73b8`, the pointer-enabled route passed. Stock Android delivered the mouse down to the trigger through the touch responder and the popup remained closed. The repaired route opens on a verified primary mouse down and uses Android's hit path for the matching move and release. A finger still opens on a completed tap. The older mouse bridge also opens on a completed click.

Both profiles passed all eleven arrangements. A quick release without movement skipped selection. Eight points of travel before the hold delay selected an unselected option and preserved an already selected one. An enabled hover reported Germany with the pointer reason. A single Select closed once after selection. An outside release closed without committing, a disabled row stayed unselected, and both the option click veto and the opening veto took effect.

| Single archive change on stock Android           | Result                                                                                        |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Skip opening on responder mouse down             | All ten mouse checks failed at the opening request. The finger tap passed.                    |
| Remove the native hit path                       | Six selection, hover, outside-release and caller-cancellation checks failed.                  |
| Accept releases regardless of duration or travel | The quick stationary release and the fast drag over a selected option both changed the value. |

Run `RNBASE_FILTER_LIST_FOCUS_FILTER=select-filter-drag` in both profiles using the exchange commands above. The complete filterable-list suites passed 36 stock and 51 pointer-enabled checks. The neighboring Combobox held-release suites passed all 18 stock and 13 pointer-enabled checks, and 151 ordinary renderer checks passed. The matched React archive SHA-256 is `0db6d060ae01e546c3b1dcbb57db5da697abe71a0b510658c628c4c7bdb7bbc3`. Utils is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The original HTML `aria-selected` attribute, installed input delivery and UIKit remain outside this Android Window replay.
