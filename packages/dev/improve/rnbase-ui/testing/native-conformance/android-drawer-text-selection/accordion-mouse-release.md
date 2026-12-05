# Accordion trigger mouse release

The pinned test <code>&lt;Accordion.Root /&gt; › allows onMouseUp to call preventBaseUIHandler on the trigger</code> dispatches a standalone `fireEvent.mouseUp(trigger)` on the intrinsic button and asserts that the caller's `event.preventBaseUIHandler()` does not throw. The Android counterpart is `onPointerUp` on the public packed trigger. The replay hits that host with a primary mouse down and up. [Pinned AccordionRoot line 472](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/accordion/root/AccordionRoot.test.tsx#L472)

The test exchanges the committed Fabric host tree with an Android API 35 Activity. The Activity lays out stock RN views and hit-tests both samples against the actual trigger or outside View. RN 0.88.1's `JSTouchDispatcher`, `JSPointerDispatcher` and `FabricEventDispatcher` emit the packets. The same React Native Fabric renderer receives each packet by its original host tag and timestamp. The pointer callback observes the trigger as both target and current target, `pointerType: "mouse"`, `button: 0`, and `buttons: 0`. The bare outside View receives a mouse pointer-up without the helper or any trigger activation.

| Trial                                     | Caller press | Caller click | Caller pointer-up | Stock click capture | Item changes | Final panel |
| ----------------------------------------- | -----------: | -----------: | ----------------: | ------------------: | -----------: | ----------- |
| Ordinary release                          |            1 |            1 |                 1 |                   1 |            1 | Open        |
| Pointer-up calls `preventBaseUIHandler()` |            1 |            1 |                 1 |                   1 |            1 | Open        |
| Click calls `preventBaseUIHandler()`      |            1 |            1 |                 1 |                   1 |            0 | Closed      |
| Default Android pointer flag              |            1 |            1 |                 0 |                   0 |            1 | Open        |

The trigger's `onPress` and public `onClick` run on the responder release and share its event. Android then delivers the separate pointer-up and compatibility click packets when the pointer flag is enabled. The pointer-up flag applies to its own event. A veto in the public `onClick` prevents the built-in toggle on that handler chain, while the separately delivered compatibility click reaches stock capture without producing another trigger activation. [Packed Fabric replay](../accordion-android-mouse.jest.tsx)

The release-veto trial hit trigger tag `6` at `1000` and `1040` ms. `topTouchEnd`, `topPointerUp`, and `topClick` all carried tag `6`, contact ID `0`, and the `1040` ms timestamp. Android set `isPrimary` on pointer-up. The outside control hit tag `96` and delivered the same event types there.

## Related caller vetoes

The original titles below are under <code>&lt;Accordion.Root /&gt; › BaseUIChangeEventDetails</code>. The packed replay drives each case and its uncanceled control through the same down/up sequence. It checks expanded state, the mounted region, and callback counts after the complete sequence. The neighboring disclosure renderer also checks the panel's `data-open` prop for line 650. Stock Fabric's host prop diff omits that attribute. The controlled fixture at line 676 keeps its external value fixed in both trials. Its uncanceled control reaches the root callback once. The controlled fixture at line 706 updates from the callback only when the change remains uncanceled. [Disclosure renderer](../disclosure.native.test.tsx)

| Line | Original title                                                | With cancellation                    |
| ---: | ------------------------------------------------------------- | ------------------------------------ |
|  595 | onOpenChange cancel() prevents opening while uncontrolled     | Closed, zero root callbacks          |
|  625 | onValueChange cancel() prevents opening while uncontrolled    | Closed, one root callback with `[0]` |
|  650 | onValueChange cancel() prevents closing while uncontrolled    | Open, one root callback with `[]`    |
|  676 | onOpenChange cancel() prevents onValueChange while controlled | Closed, zero root callbacks          |
|  706 | onValueChange cancel() prevents opening while controlled      | Closed, one root callback with `[0]` |
|  744 | onValueChange cancel() prevents opening while multiple        | Closed, one root callback with `[0]` |
|  769 | onValueChange cancel() prevents closing while multiple        | Open, one root callback with `[]`    |

The literal `onMouseUp` registration and standalone DOM `MouseEvent` on an HTML button require the original browser fixture. Line 472 remains partial. The seven change cancellation rows have native behavioral equivalents. The JVM projects host layout, supplies mouse cursor coordinates, replaces JNI map allocation and frame scheduling, and crosses the native-to-JS boundary at the event emitter. Installed Android delivery, live Fabric JNI transport, iOS mouse input, and the browser assertion were outside this run.

## Run

Use the dependencies in the [JVM setup](README.md) and fresh React and Utils archives from `vp run pack:rn`.

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run-accordion-android-mouse.cjs \
  npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz \
  npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz \
  "$ANDROID_HOME/platforms/android-35/android.jar" "$dependency_jars" "$instrumented_sdk_dir"
```

The runner verifies the pinned source lines and packed imports and prints archive hashes, original titles, and test outcomes. Set `RNBASE_ACCORDION_KEEP_EXCHANGE=1` to retain the full event packets.

The audit ran on `ce08fca0` with upstream pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The Android JVM exchange and all 12 Fabric registrations passed across 38 MotionEvents. The same archives passed 263 neighboring disclosure and choice assertions. The React archive SHA-256 was `1666ff606108b6e97f018f69ab5d98b3b0100265a24b866866eb5f5fd16d8753`. The Utils archive SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.
