# Select held mouse and scroll-arrow verification

The worker checkout started at `724837d7`. The React archive for the verified candidate was `8d1ed98e5846e7122803a9a71d946667e4962e4d4977c453fea183f926c8faa8`. The baseline archive was `5898ff656ca2b9d3e4a530d9ba882df86857d7296100d4d468c2e04e81b3ffa5`. Both used Utils archive `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

The Android API 35 Activity delivered stock `MotionEvent` samples to mounted React Native 0.88.1 hosts. Its capture includes input uptime, hit-tested coordinates, the trigger's Pressability touch end, the option or background mouse release, and the common-ancestor compatibility click. The packed public Select replay delivered those event payloads through ReactFabric, translating only the Android view tags to the corresponding committed Fabric host tags. The Activity also applied the replayed `[0, 40, false]` command to its mounted stock ScrollView and read offset 40 directly. Installed Android app input remains unmeasured. [Android Activity](../../native-conformance/android-drawer-text-selection/src/test/java/SelectMouseTransportTest.java) · [Captured events](../../native-conformance/android-drawer-text-selection/select-mouse-events.json) · [Packed replay](../../native-conformance/select-mouse-transport.native.test.tsx)

Android delivered the trigger's Pressability touch end before the pointer-up at the drag destination. The old package could close on the trigger press before resolving the item or applying the trigger tolerance. The native Select now keeps that matching trigger activation with the original pointer gesture, retains the pointer payload when activating the item, counts the boundary-crossing move, and uses elapsed input time when the native payload supplies it. Scroll arrows cancel pending measurements on leave and retain the original 40 ms schedule when movement continues.

The iPhone 17e and iOS 27.2 retained Fabric app showed the down arrow for four 30-point countries in a 40-point list. The focused filter received `jap`, exposed Japan, and reduced the content and viewport to 30 points. The arrow unmounted. In the 100-by-60 point case, a native offset of 40 started the down arrow's 100 ms native-driver animation. The same host entered its ending state, finished, and unmounted. The literal 0.4 and 0.2 point offsets both rounded to one device pixel. The one-point range control reported two and one pixels and switched the active arrow at the midpoint. The app preferences were restored byte-for-byte and the simulator returned to Shutdown. [iPhone fixture](../../native-conformance/select-scroll-arrows-device-fixture.tsx) · [iPhone observations](scroll-arrows-observations-ios.json)

## Completed pinned originals

The catalog promotes these 17 declarations at Base UI `ecd391a1`. The dedicated replays retain the original setup and assertions, and the packed Android and iOS runs supply the additional native evidence.

| Source                | Original title                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------- |
| SelectItem 605        | should not select an item on quick mouseup when showing a placeholder (no null item)          |
| SelectItem 657        | should not select an unselected item within the selected delay when aligned with the trigger  |
| SelectItem 691        | should call onClick when selecting via drag-to-select (mousedown on trigger, mouseup on item) |
| SelectItem 737        | does not fire click handlers on a disabled item during drag-to-select                         |
| SelectItem 780        | should not select a disabled item via drag-to-select                                          |
| SelectItem 867        | should accumulate drag-to-select movement across items                                        |
| SelectItem 915        | should select via drag-to-select when hover highlighting is disabled                          |
| SelectItem 999        | should not treat small pointer movement as drag-to-select                                     |
| SelectItem 1042       | should allow small pointer movement to select after the opening delay                         |
| SelectItem 1112       | should not select item when onClick calls preventBaseUIHandler during drag-to-select          |
| SelectPopup 1877      | is absent when a drag from the trigger releases on an item                                    |
| SelectTrigger 161     | keeps the popup open when the press slips up to 5px off the trigger                           |
| SelectTrigger 172     | closes the popup when the press is dragged off the trigger and released                       |
| SelectScrollArrow 266 | does not let continuous pointer movement postpone the scheduled scroll                        |
| SelectScrollArrow 280 | stops auto-scrolling once the pointer leaves the arrow                                        |
| SelectFilterRoot 1722 | hides the down arrow once the filtered list no longer scrolls                                 |
| SelectRoot 2642       | keeps a scroll arrow mounted while its exit animation runs                                    |

The held-pointer residuals include OS focus and ArrowDown after multiple selection, filter input focus during mouse selection, nested Popover and modal releases, the synthetic mouseup following touch, the option-targeted opening click, the stale release after immediate trigger-up, and Shadow DOM retargeting. Scroll residuals include the five specialized target geometries, the browser's stationary mouse-move synthesis, the exact sub-pixel top snap and write count, popup-only scrolling and item-less popup geometry, physical mouse opening for the StrictMode manual-unmount cases, and the two literal offsets that iOS rounds to the same pixel. [Select follow-up catalog](../../native-conformance/select-followup-catalog.cjs) · [Scroll-arrow catalog](../../native-conformance/selection-collections.cjs)

A later Android exchange measured all five specialized target offsets, the 0.4-point top snap and subsequent write count, and popup-only scrolling on the stock scroller. The two table cases with CSS offsets that round at 3× retain their literal geometry in the renderer. [Mounted geometry and controls](../../native-conformance/android-focus-scope/select-arrow-geometry.md)

## Checks

- The packed candidate passed 99 tests in six focused suites, including 16 mounted Android transport replays. The same 16 tests against the baseline passed two and failed 14.
- Removing the native input clock failed both delayed-delivery tests. Rebasing on every item entry failed the cross-item travel test. Removing the Pressability ownership check failed quick release and both trigger-tolerance rows. Omitting the native activation payload failed the held-click row. Allowing a canceled measurement to issue its command failed the pending-measurement leave case while the immediate-measurement control passed.
- The Android Activity transport test, iPhone receipt verifier, `vp check`, and `vp test run` passed. Stim reported no iPhone runtime errors.

Run Gradle in [the existing Android transport harness](../../native-conformance/android-drawer-text-selection/README.md) with its Android jar, dependency jars, and Robolectric SDK arguments. Set `-PselectMouseEvents=/absolute/path/select-mouse-events.json` and provide the same path through `RNBASE_SELECT_MOUSE_EVENTS` when running `node __run.cjs --testPathPattern=select-mouse-transport` from the native conformance directory. Supply the packed resolver and its three `SELECT_PACKAGE_*` environment variables as in the other packed replays.

Use the [existing Select staging workflow](README.md) with `select-scroll-arrows-device-fixture.tsx` as the app source. Open the retained Fabric app through its Stim Metro and agent-device session. Choose **filter**, type `jap` into `filter-input`, and capture the focused editor and Japan. Choose **fractional** and **pixels** and press both scroll controls in each case. Choose **exit** and press `scroll-first`. The fixture emits `[select-arrow-device]` records through Stim. Run `python3 verify_scroll_arrows.py` to check the committed observations.
