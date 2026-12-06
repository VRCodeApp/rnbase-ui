# Android Tabs.Root arrow navigation

The paired replay covers the 19 Tabs.Root declarations that previously recorded key dispatch and the composite highlight alone. It uses Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and the Tabs.Root test blob `991f80daee5590c0de4f09adf5ca926ce7fd410d`. The existing exact-title generated cases remain in the inventory. The Android fixture adds 62 supplemental cases. [Pinned Tabs.Root tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx) · [Coverage mappings](../selection-collection-controls.cjs)

## Tabs.List endpoints and disabled render hosts

The four Tabs.List originals start by calling the public ref on the first or last tab of a controlled list. In the API 35 Window the request moves focus from the preceding button to that tab before the first arrow arrives. Each replay compares the focused View and selected state before and after the key sequence, and checks the identities of all three mounted tabs. [Pinned Tabs.List tests](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/tabs/list/TabsList.test.tsx#L62)

| Line | Starting tab             | Key and observed focus                                                                                                                                                                                                                   |
| ---- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 62   | First, with wrapping off | Left keeps focus on the first tab.                                                                                                                                                                                                       |
| 85   | Last, with wrapping off  | Right keeps focus on the last tab.                                                                                                                                                                                                       |
| 110  | First                    | Right focuses the disabled middle Tabs.Tab through its mounted disabled-focus registration. The first tab remains selected.                                                                                                              |
| 132  | First                    | Right skips the middle tab rendered with a disabled stock RN Pressable. Left returns from the last tab to the first. The same Pressable remains natively disabled throughout. Enabling that Pressable allows a single Right to reach it. |

The Window installs each disabled-focus registration from the target tag and registration tag emitted by the packed component. An early fixture sent a selection-only accessibility update on every key. Android then re-enabled the disabled Pressable even though selection had stayed on the first tab. The fixture now sends the committed accessibility state only when it changes.

All five routes passed in the four combinations of stock or imperative focus and stock or generic key delivery. Forcing wrapping broke both endpoint cases. Disallowing focus on a disabled Tabs.Tab broke line 110, while making a disabled render host eligible broke line 132. Suppressing the public ref's focus command left the Window on the preceding button in all five stock routes before any arrow was dispatched.

React and Utils rebuilt byte-identically to `5e83de4c`, with SHA-256 digests `0830a5223324c10bd2759f462282a2fb0f4696fe4c5300c1b693d63b19fb4c75` and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The evidence covers RN focus behavior on a mounted Android Window. The browser's intrinsic button implementation, installed input transport and UIKit are outside this run.

## What the replay checks

- The 12 arrow declarations at lines 1331–1710 run in all three layouts. An arrow wraps or advances to the expected stock Android View. Disabled tabs can hold focus but stay unselected. A second press from the disabled tab advances to the next tab.
- Line 1750 exercises all four modifiers and both directional keys in each layout. A mounted window enters with Tab. The pressed modifier and arrow events retain their original flags. Focus and selection stay put.
- At line 1166, removing the controlled selection leaves both remaining tabs unselected. Tab enters on the first, Right moves to the second, Tab exits and Shift+Tab re-enters on the second. A companion case enters and re-enters on the last selected tab even though the first and middle remain focusable by arrows.
- At line 2530, the disabled tab gets focus first. Automatic activation takes the original focus event from the third tab. In manual mode, Android's Enter release emits one click, and the packed component adopts that value asynchronously.
- Line 2609 changes the controlled value while the first tab has focus. The highlight stays on the first tab until the arrow moves focus to the second. The third stays selected.
- Line 2386 uses the public nested Tabs and a mounted Android projection with a separate outer list. Right and Enter act on the inner tabs. The outer selection remains intact, and its next click removes the inner root.
- Lines 2443 and 2487 open the public Popover and Dialog in the renderer before replaying Android focus and the arrow against their mounted Tabs. The Android window projects the tab list and establishes first-tab focus directly. Installed automatic popup entry remains open.
- Six non-looping boundaries hold the original focus across press and release. Their enabled-loop counterparts wrap as in the pinned rows.

Every owned arrow is dispatched as an Android `KeyEvent` through a mounted API 35 window. Stock RN 0.88.1 `ReactSurfaceView`, its generic key dispatcher, and the shipped view managers participate. Android records focus before the press, before any React command, after the command and after release. The JS Fabric renderer checks the registered target tag, the callback's native-event identity and `defaultPrevented`, the actual focus command, and selected state. Android applies the matching accessibility state to its stock View. The fixture supplies the surface's JNI event boundary and bypasses the unrelated legacy TV event channel.

The shipped scope intercepts only the owning Tabs axes and the existing Home and End keys for registered descendants. JS retains the navigation policy, including wrapping and modifier guards. The native focus command verifies the original focused tag and the registered destination. Android sequential focus search exposes the current tab stop while preserving programmatic focusability of the other tabs.

The fixture has separate mounted Android and JS Fabric processes. The installed Fabric transport, physical keyboard delivery on the emulator, iOS traversal, and original HTML `tabindex` literals remain open.

The [mounted Tabs pointer replay](tabs-pointer.md) checks primary and secondary mouse targeting, touch release, cancellation and the real focus origin of the next hardware arrow.

## Packed results

All 62 cases passed with RN generic key delivery disabled and with it enabled. The neighboring packed suites passed 293 cases in total, with 205 upstream runs and 88 supplemental runs matched by the inventory. Each archive below used Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

| React archive                       | SHA-256                                                            | Observed behavior                                                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repair                              | `1b341c82487db8adde9d4d73a386fe690437101fce68ad0d2048110db3ef6e96` | Android kept focus on its original View until the scoped command and delivered one matching down and up for each owned key.                         |
| Baseline at `bfac757f`              | `bb80a7685f0f74ccd3ef375752377fda4eed29062fa4bef728b7908e274a29ed` | With generic key delivery enabled, 45 of 59 mounted cases rejected early directional focus movement, a failed focus command, or the wrong Tab stop. |
| Arrows bypass the scope             | `a94323a6ba48e790b7e533bf682d58371d4b0c0d20670cf02d75521136de8c3c` | 61 mounted cases rejected early spatial focus movement or a missing key event. The Tab-only case still passed.                                      |
| Sequential search includes all tabs | `e006c48866913103f7cdca9aff8cfe2a99ba71a3d6c9165fa40d7df34584bc9c` | Four RTL modifier cases entered on the wrong tab. The selected-entry control entered on the first instead of the selected last tab.                 |
| Forward direction ignores RTL       | `c7f508a4e4b9382307afa56230d0b21e84b78f66162c86dcb7bba397996afb5a` | 13 replay cases rejected the wrong direction or a missing focus command.                                                                            |
| Disabled activation guard removed   | `71bf69fa7847d03ff96b6be2842193dc8ad2081c96ffa49b41fa3ea4be700e6c` | The controlled automatic-activation case observed a callback from the focused disabled tab.                                                         |

The pack rebased onto `60f42003` repeated both Android key configurations with React Native's imperative-focus flag at its stock disabled setting. Its React archive SHA-256 was `9cc802e2751f0545c8379b2d2d1bbaf92485804d25d1bba2ca0b54b8e17f3674`.

## Focus through the public tab ref

The twelve upstream arrow declarations at lines 1331–1710 and the six Home and End declarations at lines 1798–1945 start by calling the first, middle or last tab's public `focus()` method. The Android replay starts with the preceding button focused, executes the command issued by that ref, and checks the focused View before sending the first hardware key. All 44 variants reached their original target and matched the upstream callback counts. The list handler saw the original event with `defaultPrevented` set. The fixture checks selection and automatic activation after the keydown focus change and again after release. In the disabled-middle cases, the second arrow reached the third tab. [Pinned TabsRoot declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1331-L1970)

The packed React archive from `cdebdb93` had SHA-256 `494524dccae5b4c5253eff0a786fc1a73e5594fc81a979eaa534035ba304f21d`. Utils had SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. All 76 mounted scenarios passed with each combination of generic key events and imperative focus enabled or disabled. The fixture reads the resulting Window focus at keydown, after the React command and at release. These measurements use the API 35 JVM Window and packed RN Fabric renderer. Installed keyboard delivery and UIKit remain unmeasured for these archives.

Bypassing the ref command left focus on the preceding button for all 44 variants and the six non-looping controls when imperative focus was disabled. For each generic key setting, forcing LTR direction broke the twelve RTL variants, exchanging Home and End broke all eight endpoint variants, and allowing disabled tabs to activate broke the two automatic disabled-endpoint variants. Removing keydown default prevention failed all 44 variants. Each control changed one member of the React archive. The same archives passed 469 ordinary tests across 21 suites.

## Held modifiers and controlled activation

TabsRoot line 1750 enters from the preceding button with hardware Tab. It holds Shift, Control, Alt or Meta while pressing the next arrow, releases and presses the same modifier again, then sends the previous arrow. In all three layouts, the same first tab stayed focused and selected. The list's public handler received two keydowns after the first chord and four after the second. Each arrow carried the Android meta-state of the modifier still held in the Window. Releasing the modifier at teardown produced one keyup and no additional keydown or value change. [Pinned modifier scripts](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L1750-L1793)

Line 2530 begins by focusing the first tab through its public ref. The first Right press focused the disabled middle tab with the first still selected. The next Right focused the third tab. In automatic mode that focus requested value 2 once. In manual mode both arrows produced zero value requests and Enter release requested 2 once. In both modes the third Android View stayed focused after the asynchronous controlled selection reached the Window. [Pinned controlled activation scripts](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L2530-L2585)

The React and Utils packs were byte-identical to the pair above. Each of the four key and focus configurations passed 76 mounted scenarios. For both generic-key settings, removing the modifier guard failed all twelve held-modifier variants. Suppressing focus activation failed the automatic controlled case, and suppressing the release click failed the manual case. All three unmodified arrow controls passed in each fault run. These are mounted API 35 JVM and packed Fabric observations.

## Mouse opening inside Popover and Dialog

TabsRoot lines 2443 and 2487 click the public overlay trigger, wait for Overview to take focus, then press ArrowRight and expect Projects to take focus. The mounted fixture starts with the popup closed and sends the primary mouse press and release to Open. The popup, list, three tabs and panels mount through the public Portal. The Window trace identifies the focused Overview View after opening and the focused Projects View after the arrow. Overview remains selected during manual navigation. [Pinned popup cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L2443)

At `b5532bf7` Popover passed with stock flags. Dialog received the mouse through the touch responder, recorded a touch opening and left focus on Open. Its first ArrowRight reached Overview. Dialog now recognizes the primary mouse release matched to its own press through the linked Android mouse module. A genuine finger opens either overlay without giving keyboard focus to a tab. The earlier roving replay still exercises navigation within an already-open list. The new exchange also measures how focus gets there.

The matched React archive was `1ccfcea2c74ad36e01d0b84df25749c2a7a8d13561e3f7b2dbc136cf21dfafbd` and Utils was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The two originals and two finger controls passed with stock flags, with generic keys, pointer dispatch or imperative focus enabled individually, and with all three enabled. Removing only Dialog’s responder mouse recognition restored the stock Dialog failure. Treating every Dialog touch as a mouse broke the finger control. These observations cover the packed Fabric renderer and mounted Android API 35 Window. They do not measure installed Fabric delivery or UIKit.

Use the portal Window runner with `RNBASE_POPOVER_TOOLBAR_FILTER='^tabs-'`. Set the Java and renderer pointer, key and imperative-focus flags to the same values. [Portal Window replay](toolbar-list-popup-focus.md)

## Repeat the exchange

Build and stage matching React and Utils archives as in the [packed useClick staging example](../README.md#native-useclick-phases). The [Android focus fixture setup](README.md) lists the JDK, Gradle, React Android, and instrumented platform jars. Use a fresh directory for each flag setting.

```sh
export SELECT_PACKAGE_STAGE="$app"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_TABS_ROVING_EXCHANGE="$exchange"
export RNBASE_TABS_GENERIC_KEYS=0
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
run_tabs() {
  node "$fixture/__run.cjs" --testPathPattern='/tabs-roving-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
}
RNBASE_TABS_ROVING_PHASE=capture run_tabs
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*TabsRovingTest' -PtabsRovingExchange="$exchange" \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
RNBASE_TABS_ROVING_PHASE=verify run_tabs
```

Repeat with `RNBASE_TABS_GENERIC_KEYS=1` to enable the React Native generic key route. `capture` records the mounted Fabric tags and focus commands. `verify` requires the matching Android events and checks that the commands are exactly the ones produced from those events.

Set `RNBASE_TABS_ROVING_IMPERATIVE=1` for both renderer phases to repeat with imperative focus and events enabled. The JVM reads the setting from the captured projection.
