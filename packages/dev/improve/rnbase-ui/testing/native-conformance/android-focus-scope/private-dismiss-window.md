# Escape with no focused View in an Android Window

Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` sends Escape keydown to `document.body` in all three originals. Line 91 expects the popup to close. Line 98 inspects the accepted event's literal `defaultPrevented` flag. Line 112 vetoes the close and checks that the flag stays false and the popup stays open. The existing renderer counterparts deliver Escape to a popup host and test its JavaScript handler. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L91-L146)

The mounted replay uses the packed private floating store, `useDismiss`, `FloatingPortal` and public `PortalHost`. It projects the Fabric hosts into a focused stock Android API 35 Activity and sends real Android keyboard down and up through the Window. It reads the Window's actual focused View and the Activity's delegated keys. Both generic-key settings run against React Native 0.88.1. The two profiles use imperative events and focus for the Fabric exchange.

The exact parent `c718524a5a8452976f3c54286c1c924743de449b` reaches the Activity with both phases and no focused View. The popup remains open and the private hook receives no Escape. The focused-popup control already dismisses through its own scope in both profiles. Focused siblings preserve the normal native event path, including a marked text editor.

The repair observes a matched unmodified hardware Escape after dispatch to the owning Activity, when neither phase is handled and neither has a focused View. The PortalHost checks that the release still belongs to its current hosted dismissal layer. A canceled release, loss of Window focus, a new open session or any application-handled press prevents it from closing a new layer. Toggling `escapeKey` updates only the Escape registration so a held outside press keeps its existing ownership.

| Window scenario                                            | Result                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accepted Escape with no focused View                       | Both phases reach the Activity. The release emits one Fabric Escape. One accepted `escape-key` closes the popup and sets the synthetic event's default-prevention flag.                                                                             |
| Vetoed Escape with no focused View                         | Both phases reach the Activity. One vetoed request keeps the popup open. The synthetic default-prevention flag stays false. A fresh accepted Escape closes once.                                                                                    |
| Canceled, modified, application-handled and stale presses  | The Activity receives the native input. The popup stays open. The next independent plain Escape dismisses once.                                                                                                                                     |
| Focused siblings inside and outside the PortalHost         | Printable and Escape keys stay on their own stock path. The popup remains open and focused View identity is preserved. The marked-editor sibling keeps the composing span and the popup remains open through ordinary stock editor Escape behavior. |
| Neighbor layer in either the same or a separate PortalHost | The newer layer alone receives a veto and later accepts a fresh Escape. The next independent press reaches the older layer.                                                                                                                         |

The accepted and vetoed synthetic events stop before the ancestor in this fixture. Both native phases still reach the original Activity in both cases. The JavaScript decision arrives after Android dispatch, so the browser's synchronous native event flag remains a browser assertion. Physical input, installed Fabric transport, and popups outside a PortalHost are outside this receipt. The marked-editor path is tested separately through the existing [IME replay](popup-ime-reopen.md).

## Escape inside an inline popup tree

The three nested-dialog originals use the private popup tree and focus manager. Both dialogs start open, and a button sits inside the inner dialog. The Android fixture preserves that structure inside a public PortalHost. It checks both committed Fabric tags and the attachment and visibility of the corresponding Android Views. [Original Escape cases in useDismiss](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L938)

| Original                           | First Escape                                                 | Second Escape            |
| ---------------------------------- | ------------------------------------------------------------ | ------------------------ |
| 938, both dialogs bubble           | The inner and outer dialogs close in order.                  |                          |
| 956, neither bubbles               | The inner dialog closes. The same outer View stays attached. | The outer dialog closes. |
| 979, only the outer dialog bubbles | The inner dialog closes. The same outer View stays attached. | The outer dialog closes. |

Before the repair, the Activity received both phases with no focused View, but the host never emitted Escape for the inline layers. Both dialogs stayed open in all three cases. The host now finds the inline positioner inside its own destination. A canceled close on the inner dialog leaves both Views mounted. A fresh Escape can subsequently close both.

The API 35 replay passed with generic keys off and on, including with both imperative focus and imperative events disabled. Android delivered both phases to the Activity. The host issued one tagged Escape notification after the unconsumed release. The original three tests check the dialogs after the complete key press. They make no assertion between down and up. Installed keyboard transport remains unmeasured.

## Disabled and default Escape options

At line 649 the reference button and inline tooltip mount as siblings. With `escapeKey: false`, the same tooltip and its editor remain attached after Android keydown and release, with no close request. Enabling Escape on that same layer allows the next press to close it. Forcing the packed hook to enable Escape breaks the disabled inline and portaled cases in both generic key profiles. [Upstream disabled option](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L649)

The inline versions of lines 91, 98 and 112 use the hook's default options. The first two mount the original editor. The veto case renders the empty tooltip from the upstream test. The matched native keydown leaves the tooltip visible in all three. On release the accepted request closes it and marks the delivered Fabric event default-prevented. A veto keeps the same tooltip open and leaves that event uncanceled. These three rows stay partial for the original browser keydown timing or the flag on the original DOM event.

## Escape after opening an independent layer

Lines 1046 and 1065 open an independent inner layer from a button inside the outer popup. Line 1080 uses sibling components, opens the inner layer twice and keeps outside dismissal disabled on the outer layer. The fixture uses the packed private click and dismissal hooks without a popup tree. An Android mouse press and release hit the inner trigger and produce a `trigger-press` request for each opening. The Activity confirms it has no focused View before Escape. [Original document Escape tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L1046)

| Original | Result after a complete unhandled Escape                                                                    |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| 1046     | The inner popup closes. A second press closes the retained outer View.                                      |
| 1065     | The inner popup allows Escape to bubble. Both close on the same release, inner first.                       |
| 1080     | Each of the first two presses closes a freshly opened inner popup. A third closes the original outer popup. |

On the parent archive, line 1065 left the outer popup open. The repair applies the configured Escape bubbling to earlier independent layers in the same host. A separate sibling arrangement also closes both layers, while a popup in a different host survives the first press. These cases exercise both generic key profiles and responder-only or pointer-enabled mouse delivery. Browser keydown timing remains partial for all three rows. The Android release follows both Activity phases, and the Android mouse click already leaves the window without keyboard focus.

## Repeat

Use the [packed package resolver](../composite-form-space.md#reproduce-with-isolated-package-archives) and the [Robolectric prerequisites](README.md). Use a fresh exchange per run. Start Android once the renderer has written `ime-scenarios.json`. Set `generic=0` and `keys=false` together or `generic=1` and `keys=true` together.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_PRIVATE_DISMISS_EXCHANGE="$exchange" RNBASE_PRIVATE_DISMISS_GENERIC="$generic" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='private-dismiss-window\.native\.test\.tsx$'

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupImeReopenWindowTest.replayImeFinishesAndEscapeInTheWindow' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PpopupImeReopenExchange="$exchange" -PpopupImeReopenGenericKeys="$keys"
```

Set `RNBASE_PRIVATE_DISMISS_BASELINE=1` for the exact parent. To make the independent fault, replace the equality check `layer.unfocusedEscapeId === native.rnbaseWindowEscape` with `false` in the packed native `NativePortalHost.native.js` member and stage the same Utils tarball. The stock Window still delivers the event tagged for the hosted layer. The deferred close fails while focused-sibling, composing-editor and focused-popup controls pass.

For the cases with stock imperative and pointer settings, add `-PpopupImeReopenImperative=false -PpopupImeReopenPointerEvents=false` to the Gradle invocation. Use both generic key profiles. The receipt for each Android frame records the focus and event flags.
