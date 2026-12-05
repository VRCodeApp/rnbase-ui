# Focus restoration after Escape on Android hover popups

Base UI is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`.

| Pinned declaration                                                     | Exact title and assertion                                                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/tooltip/root/TooltipRoot.test.tsx:1688`                           | `<Tooltip.Root /> › close requests › reports the active trigger for an Escape close`. The default-open Tooltip reports one Escape close with its active trigger.               |
| `src/preview-card/root/PreviewCardRoot.test.tsx:885`                   | `<PreviewCard.Root /> › close requests › reports the active trigger for an Escape close`. The default-open PreviewCard reports one Escape close with its active trigger.       |
| `src/preview-card/root/PreviewCardRoot.detached-triggers.test.tsx:271` | `<PreviewCard.Root /> › multiple triggers within Root › should open again after escape when focusing another trigger`. Focus A to open, press Escape, then focus B and reopen. |

The pinned focus interaction observes an accepted Escape via the popup store's `openChange` event and blocks the active trigger until the focus or hover visit changes. The public change callback runs first and can veto that transition. The [Escape owner replay](hover-popup-escape.md) covers the default-open originals with no focused View. The [Window return replay](hover-trigger-window-return.md) starts with focus on the trigger and covers the Tooltip trigger declaration at line 148 and the PreviewCard trigger declaration at line 28. This replay starts with focus inside the popup.

The combined composing Escape replay surfaced an additional `trigger-focus` opening request after the expected `escape-key` close. The Android Window had removed the editor, delivered its blur and end-editing events, and focused the original trigger. The package treated that focus return as a new visit and mounted a second popup.

The fix records the popup descendant focused when the store accepts Escape. It skips the opening request only when Android's next direct focus on the original trigger came from that exact descendant and its recorded popup owner is closed. The affected consumers are Tooltip and PreviewCard. The exact trigger still receives native focus and the original close request. Fresh focus visits continue to open the popup.

## Mounted replay

The public packed Root, Trigger, Portal and Popup run in the Fabric renderer harness. A focused Android 35 Activity projects the committed hosts into stock React Native 0.88.1 Android Views. The replay drives paired unmarked keyboard events through the Window input path and returns stock native events against committed tags. It measures the focused View, the host identities and whether the popup is attached and shown.

Both families start default-open on A with a stock editor inside the popup. Escape must either keep the same editor and popup when vetoed or request one accepted close against the exact ref for A. After the editor is removed, Android focuses A and keeps its identity. The old popup detaches and no opening request may follow that focus return. The replay then moves Window focus to a separate stock Button and sends a new hardware Shift+Tab back to A or Tab onwards to B. That visit must produce one `trigger-focus` request against the respective ref and mount a distinct popup and editor. The fresh-B route supplements the existing direct renderer mapping at line 271.

This replay measures Android Window behavior in the JVM and renderer behavior over the existing event exchange. The original HTML focus and event targeting, an installed Fabric binary and iOS keyboard delivery remain unmeasured here. The existing fresh-hover case and the Window-blur cases keep their own mappings.

## Archive comparison

The exact baseline is `d629d5df1b482fdf67ce6700b53f8f795eb68140`. Its React archive SHA-256 is `d92049832c7a39b7a28c4e572e14c95aa8841ad8079d8fca96fb65812cb50a34`. The rebuilt React archive is `d98fd89e3a453308dbcb5c8863878d2995d2a0a097e2ba03f1f38ad1da83da7b`. Both use the same Utils archive, `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

On the baseline all four cases in each key profile issue a second request when A regains focus. The rebuilt pair passes all four cases in each profile. Generic key events are the profile switch, with imperative focus and events enabled in both. Disabling only the new return check in the packed focus module isolates the unwanted reopening. Suppressing every focus open in that same module tests the opposite error by blocking the fresh Tab visit.

## Reproduce

Extract the matched React and Utils tarballs using the [packed setup](../composite-form-space.md#reproduce-with-isolated-package-archives) and the [API 35 dependency paths](README.md). Start the renderer and Gradle against the same fresh exchange directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_HOVER_POPUP_DISMISS_FOCUS_EXCHANGE="$exchange" \
  RNBASE_HOVER_POPUP_DISMISS_GENERIC_KEYS=false SELECT_PACKAGE_STAGE="$packed" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='hover-popup-dismissal-focus-window\.native\.test'
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupImeReopenWindowTest.replayImeFinishesAndEscapeInTheWindow' \
  -PpopupImeReopenExchange="$exchange" -PpopupImeReopenGenericKeys=false \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
```

Use `true` for both keyboard switches in a fresh exchange directory to replay with generic native key events enabled.
