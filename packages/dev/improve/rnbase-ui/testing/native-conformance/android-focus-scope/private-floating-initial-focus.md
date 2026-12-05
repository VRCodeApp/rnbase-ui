# Private FloatingFocusManager initial focus and live reference

Base UI is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. All five original declarations are in the JSDOM-only suite. The initial-focus group opens through the reference and asserts real focus after flushing microtasks. Its setup drains the animation frame immediately. The live-reference case explicitly focuses the child, changes the reference callback while keeping the popup open, then clicks the inside Close and checks the new reference after the popup unmounts. [Pinned initial-focus tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L208-L243) · [Pinned live-reference test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L705-L756)

| Line | Exact declaration                                             | API 35 window result in both key profiles                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 208  | `default behavior focuses first tabbable element`             | The reference keeps focus while the opening frame is held. One native scope command moves focus to the first of three Buttons on frame one. The next two frames issue no further command.                                                                                                                                                                                                                                         |
| 217  | `default behavior focuses the checked radio in a named group` | Two public Radios share one named RadioGroup and precede an ordinary Button. The marked checked second radio receives the only command and stock View focus on frame one.                                                                                                                                                                                                                                                         |
| 226  | `ref`                                                         | The second of three Buttons supplies a Fabric ref. It receives the only command and stock View focus on frame one.                                                                                                                                                                                                                                                                                                                |
| 234  | `respects autoFocus`                                          | The public Input is mounted after the Buttons. The stock ReactEditText applies `autoFocus` during mount before the first frame. The editor stays focused with zero manager focus commands.                                                                                                                                                                                                                                        |
| 705  | `does not return focus while open when the reference changes` | Both reference Buttons and the child retain their host tags across the callback swap. The child stays focused for two frames with zero requests. A primary mouse-down on Close clears View focus while the window stays focused. Release delivers Close's click, unmounts the manager and popup, and schedules exactly one native scope command to the second reference. Its tag becomes the real Window focus and stays focused. |

All five pass on the unchanged React and Utils archives built from `19d0e6ad`. The fixture uses the packaged private manager, live store refs and the public native focus scope under PortalHost. It opens with a stock View click and selects the manager's keyboard initial-focus route. The live-reference close uses mouse down and up and the same native close-press metadata and store reason as public Dialog.Close. The Java projection instantiates stock ReactViewGroup and ReactEditText hosts from the committed Fabric tree. It reports native input focus, the matching decor focus, focus transitions during mount and commands, stock event payloads and rejected commands. The default profile disables generic hardware keys, imperative focus and imperative events. The opt-in profile enables all three. [Packed fixture](../private-floating-initial-focus-window.native.test.tsx) · [Android exchange](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

The retained renderer bindings at 208, 217 and 234 observe focus requests and use RNTL to deliver editor focus. The bindings at 226 and 705 check requests to the supplied ref, no extra request on rebinding, and a request to the replacement reference on close with the manager retained. The mounted exchange adds actual focus identity and conditional removal. The initial trial with two reference editors encountered stock Android's fallback to the old editor on popup detachment. The pinned fixture uses buttons, so the final exchange uses two Buttons and the stock mouse close route. Browser DOM tab order, HTML `autoFocus`, the browser's pointer and focus sequence, and installed React Native delivery remain separate. [Initial-focus renderer](../floating-focus-lifecycle.native.test.tsx) · [Ref and return renderer](../utility-floating-focus-manager.native.test.tsx) · [Lifecycle mappings](../floating-focus-selection.cjs) · [Ref mappings](../private-focus-dismiss-selection.cjs)

## Reproduce

Stage the packed React and Utils archives and start the two halves concurrently in a fresh exchange directory for each profile. Export `RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_STOCK_FLAGS=1` and add `-PpopupFocusDefaultFlags=true` for the default profile. Leave both unset for the opt-in profile. [Isolated archive setup](../composite-form-space.md#reproduce-with-isolated-package-archives) · [API 35 setup](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --runTestsByPath "$fixture/private-floating-initial-focus-window.native.test.tsx" \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --json --outputFile "$exchange/jest.json"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupInitialFocusInputInTheActivity' \
  -PpopupInitialFocusExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Generate each independent control archive with `python3 "$fixture/android-focus-scope/popup-initial-focus-control.py" "$control" "$react_archive" "$control_archive"`. Stage it with the original Utils archive and repeat both profiles. [Control repacker](popup-initial-focus-control.py)

| Control                           | Only failed private declaration in each profile | Stock outcome                                                                                                    |
| --------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `ignore-checked-radio`            | 217                                             | Frame one focuses the first, unchecked radio.                                                                    |
| `ignore-mounted-editor-autofocus` | 234                                             | The editor first gains focus during mount, then the incorrect frame-one request takes focus to the first Button. |
| `stale-floating-reference`        | 705                                             | The child still keeps focus during the reference swap. Close returns focus to the old first Button.              |

Each control changes one generated React module. The remaining 7,594 React members and the Utils archive match pristine. The stock-window public controls passed 24 of 24 in each profile on pristine and on each of the three controls. They cover modal Dialog, nonmodal Dialog and Popover default focus, supplied editor and View refs, eligibility, Button-first focus, later editor focus, close while a frame is pending and ordinary close. The packed ordinary renderer passed 65 tests across the two private focus suites and the Dialog default focus, Popover focus ownership and shared focus defaults suites. The audit matched 54 upstream bindings and 11 native contracts with zero missing, duplicate or unmatched results. All 10,699 catalog identities are unchanged. [Public window controls](../popup-initial-focus-window.native.test.tsx)

| Archive                                      | SHA-256                                                            |
| -------------------------------------------- | ------------------------------------------------------------------ |
| React from `19d0e6ad`                        | `8ea37ec1363d660e1f4f2e425989490a0de7aceacc52d31e2607f11d5eba78da` |
| Utils in every stage                         | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| React with `ignore-checked-radio`            | `5f0a0f52f887fd9d7201d7b8da496be3079e3277d14a922e87dc2c0256738782` |
| React with `ignore-mounted-editor-autofocus` | `296f059ff5b17f87f8aaeac89b39f426d951f45f042c328969b0d63e54d70551` |
| React with `stale-floating-reference`        | `d39ca9208e3402473377d5585f7d824bc6c6aaad3c5ecca69e6ebc60567bea02` |

The local evidence directory at `~/Library/Caches/rnbase-ui/private-floating-initial-focus-19d0e6ad/` contains the exact Jest titles, traced focus and commands, archive identities, module resolutions and the catalog comparison.
