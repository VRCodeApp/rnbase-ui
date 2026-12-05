# ScrollArea scrollbar ownership on mounted Android

The source pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The replay mounts the public packed `ScrollArea.Root`, `Viewport`, `Scrollbar`, and `Thumb` in the RN 0.88.1 Fabric renderer. It projects the committed host tags and layout into an Android API 35 Activity. A stock `ReactScrollViewManager` applies the committed snap props and Fabric scroll commands. The exchange reads the resulting offset and snap fields from the stock Android view. The stock `JSResponderHandler` applies the renderer's responder commands. The framework mouse and finger `MotionEvent` packets reach Fabric at their original tags, IDs, buttons, and timestamps. [Pinned Scrollbar tests](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx#L225) · [Pinned Thumb tests](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/scroll-area/thumb/ScrollAreaThumb.test.tsx#L235)

The viewport and vertical track are 200 points long. The overflowing content is 1,000 points and the thumb is 40 points. The snap policy uses a 100-point interval, explicit stops from 0 to 800, and paging. The 200-point content trial mirrors the nonoverflowing setup and the 1,000-point trial distinguishes a missing thumb from a zero scroll range. The primary track press at the matched off-thumb coordinate exercises a real scroll command and settles on release.

| Pinned declaration | Original title                                                           |
| ------------------ | ------------------------------------------------------------------------ |
| Scrollbar 225      | ignores non-primary pointer presses                                      |
| Scrollbar 261      | does not start a track gesture without a thumb                           |
| Thumb 235          | clears scrolling state on pointer cancel without releasing stale capture |
| Thumb 305          | ends a drag whose release was missed instead of scrolling on hover       |
| Thumb 503          | restores viewport scroll snap on pointer cancel                          |
| Thumb 517          | ignores a second pointer while a drag is active                          |
| Thumb 535          | lets a new pointer take over when capture was silently dropped           |
| Thumb 555          | ignores non-primary pointer presses                                      |

With pointer events enabled, stock Android reports secondary `button: 2` and `buttons: 2` on down and `button: 2` and `buttons: 0` on up. The touch-first sequence provisionally assigns the track as the stock JS responder for those mouse presses. The subsequent pointer-down rejects the scrollbar gesture before scrolling or suspending the policy. The native responder clears on up. A matched primary track press moves the stock viewport to 435 with snapping suspended and settles to 400 on release. The active native responder and the committed snap fields are measured independently.

Baseline `d8594fda` passed eight of nine registrations over 35 MotionEvents. The owning mouse's buttonless hover left snapping suspended at offset 180. A late release settled the viewport to 200. The React archive SHA-256 was `199e9b1f30de3782ef8d32e9d056ad3a45c59e013741cbc86e876d1d778c7865`. The Utils archive SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. All 198 packed ScrollArea neighbor assertions passed on this baseline.

The repair finishes the scrollbar gesture when its own mouse hovers with the primary button released. The stock responder can remain assigned until Android delivers a terminal phase. A fresh singleton start on the scrollbar can resume at the current offset during that interval. The independently repacked hover-only control passed line 305 and failed the fresh press control at offset 100 with snapping still enabled. Its React SHA-256 was `0e894946dbc2f9ab495dd6e338e22c586a52787ef9c6f1d8a77e4e9d78e0a1a6`.

The final React archive SHA-256 was `5d64b61348e6b9399c895fde84dc77d501fc8879eaa631c71b8f9dab45c5c79e`, with the same Utils archive. All 11 registrations passed across 47 MotionEvents. The owning mouse's first buttonless hover restored snap and cleared scrolling at 180. Further hover and a late release left that offset intact. The unrelated pointer's hover kept snapping suspended while the original mouse continued dragging. Fresh presses with both the reused ID `0` and the distinct ID `4` moved the viewport from 100 to 165 and settled to 200 on release. Owner cancellation after movement preserved 165 and restored snap. Releasing a competing contact left the owner active at 100 until the owner moved and released. The same archives passed 198 neighboring tests and the native and web declaration gates. [Mounted Fabric tests](../scroll-area-android-ownership.jest.tsx)

The browser tests exercise CSS `scrollSnapType`, DOM pointer capture, and its loss, including a throwing `releasePointerCapture` spy. The JVM replay uses the Android pointer dispatcher with React Native pointer events enabled. It starts at the RN host projection and crosses at the native event emitter. The JVM supplies cursor coordinates, layout, JNI map allocation, and frame scheduling. Installed hardware, live Fabric mounting and JNI, and the original browser assertions remain outside the replay. [Prior iOS snap replay](../../device/scroll-area-snap/README.md)

## Run the exchange

Use fresh React and Utils archives and the dependencies in the [JVM setup](README.md). The runner checks archive resolution and exact pinned titles. Set `RNBASE_SCROLL_AREA_KEEP_EXCHANGE=1` to keep the raw request, response and event files.

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run-scroll-area-android-ownership.cjs \
  npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz \
  npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz \
  "$ANDROID_HOME/platforms/android-35/android.jar" "$dependency_jars" "$instrumented_sdk_dir"
```
