# Reference press dismissal in an Android Window

The reference and portal originals are in `useDismiss.test.tsx` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Lines 403 and 409 use `referencePress: () => true` and send pointer down and click independently. Line 662 uses `() => false` and completes a click. Line 668 calls `useDismiss(store)` with default options and sends a bubbling pointer down to a button declared in a private portal inside an inline floating element.

The Android API 35 replay projects the packed private store and hook into an Activity with a public `PortalHost`. It retains the sibling reference and inline popup editor, or the nested private `FloatingPortal` for line 668. Android receives mouse and finger contacts through ViewRoot. The replay records the real hit tag, host identity, native event payload, callback reason and cancellation state. After a close it also checks that the projected popup View has detached.

| Original | Pointer dispatch off                                                                                                                            | Pointer dispatch on                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 403      | The public Button and the plain View close once on primary mouse down. The Android mouse module identifies the responder start in this profile. | The public Button and plain stock View close once on primary mouse down with `trigger-press`.                                        |
| 409      | Stock View `performClick()` closes once with no preceding contact. Its independent accessibility click does the same.                           | Both stock click actions also close once here. Each has no pointer metadata.                                                         |
| 662      | A complete primary mouse contact evaluates the false predicate once and leaves the same popup open.                                             | The pointer down evaluates the false predicate once. The trailing responder release and pointer-backed click do not close the popup. |
| 668      | A child of a storeless portal survives a primary mouse press and a finger tap. A fresh exterior tap dismisses the inline popup.                 | The same contacts preserve the child. Pressing an unrelated portaled sibling dismisses the popup on mouse down.                      |

Line 668 declares the private portal without a store. On parent `2c64da03`, both profiles kept the child open but also ignored an exterior tap. The native portal now uses a hidden source View to resolve the nearest open positioner at the declaration site. A second nested portal inherits that owner. A sibling portal outside the positioner keeps its own press external. Both profiles distinguish all three arrangements and an explicitly owned control, and verify that dismissal detaches the original popup View. All four reference and portal rows cover their original visibility assertions in both Android pointer profiles.

On the cumulative parent `c081cf02d98623bb10a5daa12152a5b8754ef68b`, the opt-in plain View receives a pointer-backed click with mouse button 2 on secondary release and closes. A prevented down followed by its click closes, and a vetoed down followed by its click calls the veto twice. On a public Button, Pressability invokes the same private handler from the responder release. That release closes on secondary input in both profiles, bypasses a prevented down with pointer dispatch enabled, and duplicates the veto in that profile.

The repair at `2c64da03` uses mouse down for the opt-in stream and filters its trailing pointer-backed click and matching compatibility responder release. The stock responder filter uses the existing native release identity to reject a secondary release where JavaScript lacks the button. Independent stock clicks and finger activation retain their handler. A caller can still prevent an independent click. A primary click also closes when reference dismissal was enabled after its down. An isolated control that discards every pointer-backed click loses this activation. With pointer dispatch off, there is no pointer-down event to prevent. The replay also runs cancellation, fresh finger contacts, and positive stock clicks after the rejected and vetoed sequences.

Literal DOM dispatch, bubbling and event flags remain browser assertions. This is a stock Android JVM window with a Fabric exchange and excludes installed app and physical input delivery.

At `2c64da03`, the React archive has SHA-256 `4421289ada1f82632f77f0ca8ca691564a1a6784ed433fe676b9b508c386449e` and Utils has `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Both pointer profiles passed all 18 Window cases. Reverting the private interaction module reproduced the stock secondary Button failure and seven failures with pointer dispatch enabled. Removing click handling lost the independent click in both profiles. Bypassing the false predicate closed the popup in case 662 in both profiles.

For the portal repair, React has SHA-256 `77614c2c98190625767e7680be35364d997d7cf99dce8d299e9d6fb071129a32` and Utils matches the earlier archive. Each Android pointer profile passes all 20 Window cases. Restoring only the parent portal implementation loses outside dismissal for the implicit arrangements. Assigning all storeless portals to the top layer loses dismissal at the unrelated sibling. Omitting inherited ownership loses the second nested portal in both profiles. In the pointer run the sibling case also lost its child click immediately after that interrupted sequence. Replaying the sibling alone passed, while the nested case alone reproduced its failure.

For line 403, parent `b4321534` left both reference hosts open after a stock primary mouse down. Only the public Button subsequently closed on responder release. The current window replay records the synchronous result of `RnbaseMouseModifiers.getPrimaryPressRoute` against the event surface, target, contact identifier and timestamp. The hook uses the responder start when Android assigns that mouse contact to the responder stream. The pointer-enabled profile uses the pointer down. Both deliver the original native event with one `trigger-press` request. After a caller veto or prevented start, the corresponding release cannot request a second close. Finger activation still waits for release, and a disabled Button receives neither phase.

The matched React archive for this repair has SHA-256 `01767ecb869446ee92a77cbaa89412d7dda5ca41059a87def33004e6363dd0b2` and Utils matches the portal repair. Both profiles passed all 22 cases. With only the previous release method exposed, the stock Button waits for release and the plain View can close on an independent native click. Both profiles passed nine compatibility cases in this configuration. Reverting just the packed hook restored the late mouse response. Treating unsigned touch starts like primary mouse presses broke finger timing and secondary-button behavior. Allowing a matching responder release to run again evaluated the false predicate twice, repeated a veto, and bypassed a prevented start.

## Outside clicks on an inline popup

Lines 332, 415, 656 and 704 of the same upstream file click the document body while a popup and its reference are mounted. The Android scenes use the private hook, an inline popup with an editor, a public Button reference, and a public PortalHost. A complete primary mouse contact hits empty space on the native ancestor shared by the reference and editor. The trace verifies that the hit target is outside the popup. Separate contacts on the reference and editor preserve it.

On parent `1c7e366c`, the empty-space click never reached the inline popup's outside handler in either pointer profile. With the repair, default options dismiss exactly once, `outsidePress: false` keeps the original popup, and both function guards run once and decide the outcome. Clicking empty space in the owning host still dismisses after a click in a separate host leaves the same popup intact. A hit on the ancestor directly beneath a disabled reference stays inside the reference bounds.

The matched React archive has SHA-256 `e0e23ee85602a1cacf3fae5a94eb598a7656b898cdcbf23d0a387c16725422b3`. Utils matches the reference press repair. Each pointer profile passed all 27 Window cases. Removing inline host discovery lost outside dismissal. Accepting a layer from any host broke the sibling-host control. Removing the positioner lookup made an editor press reach the outside handler. Omitting the anchor rectangle check broke only the disabled reference in the pointer control.

## Clicks inside nested inline popups

At line 540, each popup starts open. The original clicks the child and then the parent in four arrangements. The two focus managers are both modal, only the parent is modal, only the child is modal, or the parent is modal and the child has no manager. The Android replay mounts the two positioners inline without an explicit popup tree. An Activity mouse contact hits the child's positioner, then a second contact hits the parent's own background. The first contact keeps both original hosts and produces no close request. The second emits exactly one `outside-press` from the child. The child's native bounds disappear, and the parent retains its Android View identity. [Upstream nested popup case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L540)

On parent `bd09211a`, the child click closed the inline parent. With a portaled parent, clicking the inline child closed the child itself. Both failures reproduced with Android pointer events off and on. The repaired React archive has SHA-256 `5147833d43225112e0a3a2e48eee7f323cb2a1753ab6086749423d227e70a079`. The Utils archive matches the reference press repair. Each profile passed all 30 mounted cases. Reverting only `NativeOverlayLayer.native.js` lost the inline original and the control without a focus manager. Reverting only `NativePortalHost.native.js` lost the portaled-parent control. These runs measure the native equivalent on API 35 through the JVM Window exchange. Installed Fabric input delivery remains unmeasured.

## Outside mouse down through a popup tree

Lines 803, 821 and 844 send a pointer down to the document body while two dialogs are open. The Android equivalent mounts both focus managers under a PortalHost and connects the two stores with the packed PopupTree, PopupTreeNode and usePopupNodeId APIs. A primary mouse contact hits empty space outside both positioners. The Activity dispatches the down and release separately so the test can check the callback sequence and both hosts at each phase. [Upstream outside-press bubbling cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L803)

With the default options, the down closes the child and parent in that order. If the child stops bubbling, the parent keeps the same host through release and closes on the next down. This holds whether the parent allows bubbling or stops it. A veto on the child leaves both views mounted after release with exactly one close request. A finger contact and an intentional mouse activation both wait for release.

On `537a3e16`, the stock mouse missed all three down assertions. With pointer dispatch enabled, the default down closed only the child. Correcting the responder timing alone still left the parent open in both profiles. The repair uses the Android contact identity to deliver the configured mouse phase and resolves the parent store by node ID within its own popup tree. A child inside an independent tree closes on the first down and leaves the enclosing popup open through release.

The matched React archive has SHA-256 `e5ac248ae5b2ac4da8aed52e3f39531f9fd3db367a57a108f47925bd6ac89db9`. The Utils archive matches the reference press repair. Both profiles passed all 37 mounted cases. Restoring the previous portal host reproduced the late down on stock Android. Restoring the previous layer registry lost the parent callback in both profiles. Ignoring tree identity closed the independent parent. Treating unsigned contacts as mouse input closed on finger down, and forcing propagation broke the false and mixed options. With only the older release method available, stock mouse dismissal still waits for release. Installed input delivery remains unmeasured.

## Outside mouse clicks across an open change

The API 35 Window dispatches a primary mouse down and its release separately. The responder profile closes on `topTouchEnd`. With pointer events enabled, the same contact delivers `topTouchEnd`, `topPointerUp` and a pointer-backed `topClick` in order. The test records which event reaches the close callback, the original down time and the identity of the mounted popup. [Upstream intentional mouse cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L1361)

| Upstream line | What the mounted replay checks                                                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1361          | The owner opens the popup after mouse down. Release over empty space preserves the same popup, and the next complete click closes it once.                                                                               |
| 1376          | Mouse down on a separate Button opens the popup. Release over the outside ancestor leaves it open. A fresh click closes it. The browser also sends a compatibility mousedown to the opener.                              |
| 1472          | While the mouse is held, the store dispatches close and open within one React batch. Android keeps the original View. Its previous press expires, and one fresh click closes it.                                         |
| 1519          | Requesting open again while the mouse is held preserves the pending click. Release closes the same View once.                                                                                                            |
| 1557          | Changing `escapeKey` during the press keeps the View and its pending click. The browser reattaches document listeners here. The native hook keeps its callback identities stable.                                        |
| 1571          | A mouse pointer down followed by its native click closes the popup once. The enabled pointer stream delivers both events with the same pointer ID and button. The stock responder stream closes on the matching release. |

The unchanged React archive from `124c173a` has SHA-256 `fcdf78353490750a383925928595a836d380f58e8bc23f2d8de1095f49342f96`. Utils has `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Both profiles passed all 43 mounted cases. Accepting a release that had no popup at press time broke 1361 and 1376. Reregistering the layer when `escapeKey` changed broke 1557. Keeping the old layer identity after close broke 1472. Replacing it on every open request broke 1519. Forcing intentional clicks to close on down broke the timing assertions. Installed mouse delivery remains unmeasured for these cases.

## Secondary mouse releases and canceled finger presses

At line 1581, a secondary mouse press over empty space reached the stock responder as a touch. Releasing the button closed the popup on parent `a0babbf1`. With touch-drag dismissal enabled, moving the held button 70 points closed the popup before release. Android reported a secondary mouse at each of those boundaries. Pointer-enabled Android already kept both popups open. [Pinned secondary mouse and cancellation cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L1581)

The portal checks Android's mouse classification at the start of a dismissible drag and at the end of a tap. A secondary click or drag leaves the original popup open. A fresh primary click closes it once. A finger drag dismisses on movement, and a finger canceled at line 1596 leaves the popup and its identity intact for the next click. These replays exercise native contacts in the API 35 JVM Window. The catalog retains the standalone browser compatibility click after an invalid press as a separate assertion.

React SHA-256 `081c77397ac6ac72d18ef445e8556c30f46be9b651f4fa6d5d101166ec8ccd05` and the preceding Utils archive passed all 47 cases per pointer profile. Removing the release check broke only the secondary click. Removing the drag check broke only the secondary drag. The older bridge exposing only release classification also distinguishes a secondary click from a completed primary click. Identifying a secondary drag before release requires start classification.

## Outside activation without a pointer press

The stock Android Window dispatches Enter to a focused, clickable View outside the popup. Key down keeps the popup open. Key up emits one `topClick` with a timestamp and closes it once with reason `outside-press`. No pointer contact precedes the activation. [Pinned line 1412](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L1412)

A primary mouse press on the popup's stock editor focuses it and leaves the same popup visible. Android then executes `View.performClick()` on the outside View. Its click reaches the target and the dismissal callback with the same native event object. If the target prevents the click, the popup stays open until a fresh, accepted activation. [Pinned line 1612](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L1612)

Both pointer profiles passed all 50 cases on the React archive from `4c908030` (SHA-256 `1e887b4dbf88d47e9a445c566d63762547940eafb0a72bac43f215f4bc72dac6`) and the same Utils archive. Removing the portal's independent click lookup prevented both forms of dismissal. Skipping default prevention broke only the caller cancellation control. Run `RNBASE_PRIVATE_REFERENCE_DISMISS_FILTER='^(1412|1612|outside-click-prevented)$'` to select these three cases. Physical keyboard and installed Fabric delivery remain unmeasured.

## A right-click outside a public Dialog

The line 1407 fixture starts with a `Dialog.Root` open in `trap-focus` mode. A secondary mouse down hits the outside Button. The Dialog retains its native View and makes zero close requests through release. A primary click at the same point makes one `outside-press` request and unmounts the Dialog. [Pinned DialogRoot test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.test.tsx#L1407)

With RN pointer dispatch off, the stock touch responder reports a secondary mouse press and release through the Android module. With dispatch on, the Button also receives a mouse pointer-down with button 2. Accepting secondary pointer-down in an isolated PortalHost archive closes the Dialog on down in the pointer-enabled profile. Removing the responder's secondary-release check closes it on up in the stock profile.

Set `RNBASE_PRIVATE_REFERENCE_DISMISS_FILTER='^dialog-1407$'` for this case. The two profiles used React SHA-256 `71b2c83806d9e4a61e240f2768e0d8a06b26af3a46a6bc512e053b3664ea3610` and Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The input ran in a mounted API 35 JVM Window. Installed mouse delivery remains unmeasured.

## Repeat

Use the [packed package resolver](../composite-form-space.md#reproduce-with-isolated-package-archives) and [Robolectric prerequisites](README.md). Start Gradle after the renderer writes `scenarios.json`. Run with `pointer=0` and `enabled=false`, then with `pointer=1` and `enabled=true`, each in a fresh exchange.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_PRIVATE_REFERENCE_DISMISS_EXCHANGE="$exchange" \
  RNBASE_PRIVATE_REFERENCE_DISMISS_POINTER_EVENTS="$pointer" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='private-reference-dismiss-window\.native\.test\.tsx$'

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ContextMenuReleaseTest.dispatchesPrivateReferenceDismissThroughTheActivityWindow' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PprivateReferenceDismissExchange="$exchange" -PprivateReferenceDismissPointerEvents="$enabled"
```

Set `RNBASE_PRIVATE_REFERENCE_DISMISS_PRESS_BRIDGE=release-only` to exercise the older native module. Use `RNBASE_PRIVATE_REFERENCE_DISMISS_BASELINE=1` when comparing the original callback traces from `c081cf02`. For the product fault comparison, replace only `package/dist/native/utils/popups/interactions/useDismiss.native.js` in the repaired React archive with the parent member and use the same Utils archive. Run the normal assertions with the baseline flag unset.
