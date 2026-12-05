# NumberField Android clipboard provenance

The public `@rnbase-ui/react/number-field` ran against React Native 0.88.1 in the API 35 JVM Activity exchange. The stock `ReactEditText` receives `ClipboardManager` content through `onTextContextMenuItem(android.R.id.paste)`. The Fabric renderer receives the mounted view's event payloads and sends controlled text and selection commands back to the same editor. The exchange models adjacent `topChange` coalescing at the RN event boundary. Installed Fabric transport, a physical IME, and system menu presentation remain outside this run. [Measured packets](number-field-paste.ndjson)

The upstream pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Source coordinates refer to `packages/react/src/number-field/root/NumberFieldRoot.test.tsx`, blob `bd39fd5a67a7d14a97cfbcd2b6376b63ed6e6cf2`. The source input implementation is blob `78d88a95f6c3b946a3a07f41e93920b531eead78`.

| Upstream line            | Mounted result                                                                                                                                                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2686, Persian `۱۲۳`      | Selected `0` at 0–1. Retains `۱۲۳` at 3–3 while focused and asks for `123` once as `input-paste`.                                                                                                                                        |
| 2686, Arabic-Indic `١٢٣` | Selected `0` at 0–1. Retains `١٢٣` at 3–3 while focused and asks for `123` once as `input-paste`.                                                                                                                                        |
| 2686, fullwidth `１２３` | Selected `0` at 0–1. Retains `１２３` at 3–3 while focused and asks for `123` once as `input-paste`.                                                                                                                                     |
| 2686, Han `一二三`       | Selected `0` at 0–1. Retains `一二三` at 3–3 while focused and asks for `123` once as `input-paste`.                                                                                                                                     |
| 2705 and 2952            | Replacing selected `12` or `1` with `abc` generates a stock text event. The controlled editor restores the original text with zero value callbacks. Upstream browser paste default prevention remains specific to the DOM.               |
| 2965                     | The public ref focuses the read-only editor, which selects `1`. The stock paste action leaves it at `1` without a text edit or value callback.                                                                                           |
| 2976                     | Pasting `5` at 3–3 in `123` displays `1235`, leaves the caret at 4–4, and asks for `1235` once.                                                                                                                                          |
| 2989 and 3000            | Pasting `9` over the 1–2 selection displays `193` and leaves the caret at 2–2 after the controlled commit.                                                                                                                               |
| 352                      | `setComposingText` sends `n` and `ni` before `finishComposingText`. There are zero callbacks until committing `一`, which changes to 1 once. Native blur commits 1 once. DOM composition event delivery remains specific to the browser. |

The listener shares OTP's editor registration and cleanup. NumberField delegates the replacement to stock `onReceiveContent`. An editor-scoped event observer emits boundaries around the stock change counts from that call, on the same native target. This preserves Fabric queue ordering and leaves adjacent stock changes eligible for coalescing. The final count must agree with the delivered TextInput event before NumberField applies the parsed value. The callback retains the delivered TextInput payload, while the original browser receives a clipboard event.

An IME commit and `SOURCE_APP` replacement with the same Persian glyphs both report `input-change`. A clipboard attempt rejected by `maxLength`, a same-value paste, and an empty paste each produce zero change or boundary events. Following each with a stock hardware `4` reports one `input-change`. A plain sibling TextInput receives stock paste with no NumberField boundaries. With the bridge property absent, all four variants keep their glyphs and report `input-change`. A consumer `cancel()` leaves the root's numeric value at 0 while the canceled glyphs are shown. The next key changes it to 4 and blur commits 4.

The previous iPhone result remains in [the UIKit paste-origin audit](../device/number-field-stepper-ios/paste-origin/scope/README.md). All four iPhone variants parsed to 123 with `input-change`. The stock iOS paste flag could also persist into a following typed edit after rejection by `maxLength`.

## Scrubbing after a clipboard paste

ScrubArea line 288 starts at 10. Android selected offsets 0–2 and pasted `20` into the stock editor. The primary mouse press landed on the ScrubArea at x=120. Moving to x=122 changed the same editor’s visible text to `22` and emitted a value change of 22 with reason `scrub` before release. Releasing the button committed 22 once. Both pointer-event settings passed. The responder-only run received touch events for the mouse gesture, and the pointer-enabled run also received a mouse pointer move with its primary button held. [Original assertion](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/scrub-area/NumberFieldScrubArea.test.tsx#L288) · [Mounted replay](../number-field-paste-window.native.test.tsx)

The matched React archive was `d81bb4a8b11813387866c4e078ea88ead39804952be51cae8dba3c1f58eddfad` and Utils was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Two independent single-module changes distinguished the failure modes. Starting the drag at the original value displayed `12`. Disabling text synchronization for scrubbing left `20` on screen. In both profiles, each change failed line 288 and preserved the wheel-after-paste and clipboard-selection controls. The measurements cover the Android API 35 JVM Window and packed Fabric replay.

## Wheel changes on the same editor

Three additional NumberFieldRoot declarations ran on the package pair built from `44fbfa9d`. The API 35 Activity dispatched mouse scroll events directly to the focused stock editor. The packed wheel registration emitted the direction and input tag. The renderer applied the resulting text back to that editor. Both Android key profiles passed all 22 clipboard and wheel scenarios. The three wheel scenarios also passed with the clipboard capability withheld. [Event and text observations](number-field-paste.ndjson)

| Upstream line | Observed result                                                                                                                   | Single-member control                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1558          | Starting at 5, two wheel events changed and committed 4 and 5 exactly once each. Moving focus outside produced no further commit. | Keeping the pending commit after a wheel commit produced a third callback on blur.                             |
| 1590          | At the maximum of 5, the editor received an upward wheel event and kept its text. Both callback counts stayed at zero.            | Committing an unchanged wheel step emitted a commit of 5.                                                      |
| 1612          | Clipboard paste replaced the selected 10 with 20. The next wheel notch changed both the callback value and the editor text to 21. | Omitting the wheel handler’s text synchronization left the display at 20 even though the callback reported 21. |

Each control changed only `dist/native/number-field/root/NumberFieldRoot.native.js` in the React archive. Each failed its targeted row and passed the other two. The React archive SHA-256 was `1ca76384b3b12eaf2d5fc67911c2836632f97d5124432754dbba45fae1b51c4a`. Utils was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Physical mouse delivery through an installed app and system clipboard-menu presentation remain unmeasured. The existing ScrollView tests cover ancestor routing independently.

### Wheel values, modifiers and eligibility

The same stock editor exchange covers eight more pinned NumberFieldRoot declarations. A mouse `ACTION_SCROLL` goes to the mounted `ReactEditText`. Each accepted event identifies that editor, and the fixture reads the text back from the same editor after the public callbacks run. [Source declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L1412)

| Source line | Input and observation                                                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 307         | With value 4, a wheel event with `deltaY = -100` produced exactly one change to 5 with reason `wheel`.                                                     |
| 1412, 1421  | A disabled field and a separately focused read-only editor stayed at 5. Neither registered a wheel handler or emitted a change.                            |
| 1435, 1445  | Down and up changed the editable field from 5 to 4 and back to 5. With wheel scrubbing disabled, both motions left it at 5.                                |
| 1455, 1465  | The registered field ignored a Control-wheel over the focused editor and an ordinary wheel while another view held focus. Both motions remained unhandled. |
| 1541        | An upward Shift-wheel changed 0 to 10 once with the configured large step.                                                                                 |

Five single-member archive controls separated the failures. Changing the public wheel reason failed line 307. Registering an opted-out field failed 1445. Accepting Control-wheel or ignoring editor focus failed 1455 or 1465 respectively. Dropping the modifier when choosing the step failed 1541 even though Android still reported Shift. The other cases selected alongside each control passed.

All 30 clipboard and wheel scenarios passed under each Android key profile on the archives from `c3cf1e15`. For the wheel cases alone, set `RNBASE_NUMBER_FIELD_PASTE_FILTER=wheel` in the command below. The separate ScrollView exchange checks parent scrolling and mixed-axis events. The retained Android binary used in the earlier device replay lacked the wheel manager. Installed delivery of the current package remains unmeasured. [Prior device and ScrollView results](../android-number-field-wheel/README.md)

## Reproduce

[Stage the matching React and Utils archives](../composite-form-space.md#reproduce-with-isolated-package-archives) using the [API 35 dependency paths](README.md). Run the Fabric and Android commands in separate terminals with a fresh exchange directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
mkdir -p "$exchange"
RNBASE_NUMBER_FIELD_PASTE_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='number-field-paste-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*NumberFieldCaretWindowTest.dispatchNumberFieldInputInTheActivity' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PnumberFieldCaretExchange="$exchange"
```

Set `RNBASE_NUMBER_FIELD_PASTE_LEGACY=true` for the missing-capability control. For the one-member negative, change `REASONS.inputPaste` to `REASONS.inputChange` at the clipboard completion in `dist/native/number-field/input/NumberFieldInput.native.js` and repack. Filter to `^(2686|352|ime-|app-|max-length)` with `RNBASE_NUMBER_FIELD_PASTE_FILTER`. The Java members and platform packets are identical; the four original callback assertions fail while the four controls pass.

## Matched results

| React archive    | SHA-256                                                            |
| ---------------- | ------------------------------------------------------------------ |
| Basis `1aa74d77` | `059a89f7b903a8af0c49cc0268f80fff48baa90bb6e7478731829b7ad4432fab` |
| Repaired         | `54c48777eafb8afa4c54562834057e588842cbd946e67285be4a1b6d373fa93e` |
| Reason fault     | `6032e5c4a97d34c8ae22b344b046712241fbe924af1f20f142f0ca44ceb906e7` |

All three use Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The basis passes 8 of 19. The four script cases, three valid caret cases, veto, and consecutive-edit scenarios expect a paste reason where the basis reports an ordinary change. The two invalid cases restore the original value and fail only the provenance-boundary check. The repaired pair passes 19 of 19 with the bridge and 19 of 19 with the capability hidden. The reason fault fails the four script reasons and passes the four independently selected controls.

The repaired pair also passes 20 OTP clipboard cases and eight NumberField caret and key cases in each Android generic-key profile, plus 120 focused NumberField renderer tests. Strict fixture types pass. The 10,699 source declarations keep their existing registrations and statuses. Android evidence is added to the existing partial rows at 352, 2686, and 2965.
