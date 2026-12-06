# Controlled active triggers and stock Window focus

The shared helper at line 366 runs with two contained or two detached triggers. AlertDialog.Root at line 38, Dialog.Root at line 16 and Popover.Root at line 206 configure the same click sequence and a Close part. The two outside buttons set `open` and `triggerId` together. Popup content follows the chosen trigger, then the public Close asks the caller to close the controlled popup. The latest external opener is the browser focus destination. Only Popover supplies a Positioner. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/detachedTriggersConformanceTests.tsx#L366-L445)

The packed renderer mounts the actual public parts and bare, focusable React Native Pressables. The Android API 35 Window dispatches a measured primary mouse down and up. Stock React Native 0.88.1 supplies the hit, click and focus events. Every packet checks that Activity and decor focus agree and identifies the original native View. A separate finger route and keyboard route use the same markup. The keyboard route uses Tab to land on the second opener from an unfocused Window and presses Enter to open and to activate its Close. Bare Pressable and public Button controls run without a popup. [Packed fixture](../detached-active-window.native.test.tsx)

The mouse and finger profiles are calibrated separately. A stock Pressable accepts the click without taking input focus in either route. The ordinary public Button has the same focus outcome. After a programmatic mouse open and switch, restored focus can reach the registered active trigger. The keyboard controls establish a real focused external opener and can test input-focus restoration to that same original View. Browser `openTrigger2.toHaveFocus()` after an ordinary mouse click, HTML role queries and the literal active-trigger attributes retain their original meaning. Installed Fabric scheduling and physical input are outside the Window exchange.

In both contained and detached arrangements, mouse Close restores the actual native trigger 2 host. The finger release instead leaves the Window focused without a focused View. The initial open focuses Close in the two modal families. Popover's first pointer open leaves no focused View. The Window anchor rectangles are `[0, 0, 240, 48]` and `[0, 48, 240, 48]`. The projected Positioner top moves from 48 to 96, with zero gap at both anchor bottom edges and the same Positioner identity. The focus harness places both anchors at the Window's left boundary, where the native collision calculation resolves a projected left of 120. The browser's margin-adjusted horizontal edge assertion and physical popup placement remain separate.

The controlled Popover can dismiss on the release that the caller is using to switch triggers. The mounted baseline issues an `outside-press` request for trigger 1 after the second opener activates. The nonmodal controlled Popover now records the active controlled ID at press time and checks it after the caller's update has had a frame to commit. A different active trigger makes the old outside request ineligible. With the ID unchanged, an outside mouse or touch still closes once. The immediate pointer-down route for trap-focus, modal backdrop ownership, and the default uncontrolled outside route use their existing timing.

Stock Android Enter on a Close produces a View click with no pointer fields. The default programmatic return path recognizes that payload and requests Window focus for the observed opener through the existing scoped focus route. The mouse and touch classifiers retain their own payloads. The programmatic modal route also handles the AlertDialog focus scope. A nonmodal Popover can use the observed external opener for the same keyboard return.

The repaired archives pass 28 mounted scenarios in each key profile. They include all six original mouse arrangements, their separate finger and keyboard controls, four unchanged-anchor outside presses, and six bare Pressable or public Button cases. Replacing only the native PortalHost module with its baseline member reintroduces the four Popover switch failures and preserves all four ordinary outside presses in each key profile. Replacing only the native FloatingFocusManager module reintroduces all six stock keyboard return failures and preserves both bare button keyboard controls.

The three original registrations stay partial with two parameters each. The existing packed renderer still executes both titles for each registration. The mounted exchange adds Android evidence without changing their browser assertions or mapping.

To replay, stage React and Utils from the same build and enter the paths for the [API 35 JVM dependencies](README.md). Start the renderer and the Window test in parallel with an empty exchange directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_DETACHED_ACTIVE_EXCHANGE="$exchange" RNBASE_DETACHED_ACTIVE_GENERIC_KEYS=0 \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='detached-active-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupInitialFocusInputInTheActivity' \
  -PpopupInitialFocusExchange="$exchange" -PpopupFocusDefaultFlags=true \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
```

Set `RNBASE_DETACHED_ACTIVE_GENERIC_KEYS=1` and `-PpopupFocusDefaultFlags=false` for the generic-key and imperative-focus profile. `RNBASE_DETACHED_ACTIVE_FILTER` selects case IDs. Each replay emits exact native tags, Java View identities, measured anchor inputs, projected placement, callbacks, the controlled state and focus commands.

## Escape from an inactive Dialog trigger

At line 1497, a primary mouse click opens a nonmodal Dialog from the first detached trigger. The Window then focuses the second, inactive trigger. On parent `b733df8e`, stock Android delivered no Escape to that View and left the Dialog open. At line 114 the same triggers live inside a Popover. In both key profiles, the Popover captured Escape, unmounted the Dialog and closed without the Dialog receiving a close request. [Standalone arrangement](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.detached-triggers.test.tsx#L1497) · [Nested arrangement](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.detached-triggers.test.tsx#L114)

While a Dialog is open, its enabled triggers register for Android Escape. A trigger rendered inside another popup can receive the key before the ancestor's scope. The repaired Window delivers a single Escape key-down event to the focused second View. The Dialog requests one `escape-key` close. Three consecutive nested cycles retain the same parent View without a Popover callback. The trigger can prevent the key, the Dialog can cancel the close, and the Popover can close when Escape starts on a trigger whose Dialog is already closed.

Set `RNBASE_DETACHED_ACTIVE_FILTER=inactive` to run these four cases in each key profile. Reverting only the packed Dialog trigger reproduced the detached stock failure and the nested failures. Turning off only the nested trigger registration reproduced the two generic-profile nested failures. The packed renderer also checked the inactive trigger's render count during repeated opens, closes and retargeting.

The React archive has SHA-256 `0bb4656a546d89abe387c965c25b5e0926747d34b7234a2e567043fd6e52cab8`. The Utils archive has SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The replay uses Android's real focus request on the inactive View and sends hardware KeyEvents through the API 35 JVM Window. Installed Fabric keyboard delivery and UIKit remain unmeasured.

## Focus after a programmatic Popover reopen

At line 510, the Window first returns focus to trigger 1 after a mouse click on Close. The Window then clears focus. A click on an external, nonfocusable Pressable opens the same controlled Popover with trigger 2 selected. Closing it returns focus to the original trigger 2 View. At line 3418, a second Popover opens and closes before focus clears. A stock View click opens the first Popover without giving its external button focus. The popup then takes input focus, receives Escape and returns focus to the trigger that last opened that Popover. The replay checks the Java View identity at the end of both sequences. [Explicit trigger selection](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.detached-triggers.test.tsx#L510) · [Reopening from neutral focus](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L3418)

On `7476a886`, both API 35 key profiles passed line 510 and left the Window without a focused View at line 3418. The repair uses the Popover's remembered trigger to recognize a programmatic reopen from neutral focus. Stock Android can now focus the popup and return keyboard focus to the remembered trigger. Changing the first click to trigger 2 changes the return destination. With `initialFocus={false}`, the Window keeps neutral focus. With `finalFocus={false}`, the pointer-enabled Window selects its first focusable View when the popup detaches. The responder-only Window retains neutral focus. Neither issues a return command.

Set `RNBASE_DETACHED_ACTIVE_FILTER=programmatic` to run the two originals and three controls. Reverting only the packed Popover popup reproduced the opening failure in both profiles. Disabling only the scoped keyboard return reproduced the two remembered-trigger return failures with stock View focus. Discarding the explicit reference from the programmatic fallback broke only line 510 in each profile. The React archive has SHA-256 `d7e857a0b3848a61ed5621161e408b49e2a74c7d99819124f27cd4a0f4b8a642` and Utils has SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. These focus and Escape measurements come from the mounted API 35 JVM Window.

## Returning from a nested Popover to its mouse opener

PopoverRoot line 2624 clicks a parent trigger, a bare button inside the parent popup, the child Close, and finally the parent Close. The child has a separate reference trigger. Closing the child should return input focus to the bare button and leave the parent open. Closing the parent should return focus to its trigger. All three upstream parameter registrations render this same local component. [Pinned nested Popover](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L2624)

On `40ceb569`, the Android Window returned to the child's positioning trigger after the mouse click. When the bare Pressable already held input focus and opened the child with Enter, the return reached the right View. The repair remembers the focusable host of the primary mouse click through the opening commit. The nested popup can consume that host when its own reference is inside the same parent popup. A new interaction or the next animation frame expires the handoff. A finger tap, an explicitly nonfocusable opener and an opening deferred by two frames each return to the child's reference.

With pointer dispatch enabled, the exchange checks the actual Window hit on press and release, the public pointer click, and both return View identities. With pointer dispatch disabled, the exchange checks the Window module's matching primary responder press and release and the absence of a pointer-up event. These five cases ran in both stock and generic key profiles in both pointer configurations. The React archive has SHA-256 `ff8d4383b5057f9ee69f7445e7047f0bd6a08d7d42dcf75a37c3fdf3a7410b45` and Utils has SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

Set `RNBASE_DETACHED_ACTIVE_FILTER=nested-opener` to select the five cases. For responder delivery, also set `RNBASE_DETACHED_ACTIVE_POINTER_EVENTS=0`, use the Java method `PopupFinalFocusTest.applyPublicPopupFocusCommandsInTheActivity`, and pass the same exchange directory as `-PpopupFinalFocusExchange` with `-PpopupFinalFocusPointerEvents=false`. The measurements use the API 35 JVM Window and packed Fabric renderer.

## Closing after the Popover trigger unmounts

The controlled Popover at line 580 removes its trigger in the opening commit. In the original test, clicking an ordinary button first gives it focus. In the mounted API 35 Window, the same primary mouse click hit the bare React Native Pressable and left the Window without a focused View. This part of the declaration remains partial. [Original trigger-removal test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.detached-triggers.test.tsx#L580)

When Tab first gave the fallback View focus, the mouse press on the disappearing trigger cleared focus as Android entered touch mode. On parent `428fb75b`, clicking Close left focus empty. The repaired Popover uses the focus associated with the matching primary press when its active trigger has unmounted. The Window returned to the identical Java View after closing, including when Tab had reached a second button. Focus stayed empty after a finger tap, after an explicit blur, after the ordinary mouse click alone, and with `finalFocus={false}`.

Set `RNBASE_DETACHED_ACTIVE_FILTER=removed-trigger` to select the seven scenarios. Both key profiles passed with pointer dispatch enabled and disabled. With the focus handoff removed, the two Tab-focused cases failed. Removing responder release validation from the fallback also lost both returns with pointer dispatch disabled. Ignoring the native timestamp restored the wrong View after an unrelated blur and a later mouse down within the same JS frame.

The matched React archive has SHA-256 `70d1c4f77f826cfa713cd44f63ecb18679a1961d46171bef9697169d4ce06b7f`. The Utils archive has SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. These measurements use the Android JVM Window and packed Fabric renderer.
