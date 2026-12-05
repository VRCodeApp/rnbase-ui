# Popup final focus in a mounted Android Activity

The pinned Base UI helper contributes 25 declarations and 35 runs across modal Dialog, non-modal Dialog, Popover, Menu, and Select. Fifteen declarations and 25 runs previously described renderer-only trigger, editor, or callback observations. The replay also covers each family's explicit ref and `false` case, the two adjacent Dialog declarations at lines 238 and 274, and three native controls. All 40 scenarios passed across 45 opening and dismissal cycles. Each upstream invocation and concrete parameter title appears once in the observations. [Pinned focus helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupFocusPropsTests.tsx#L226) · [Exact case observations](popup-final-focus-observations.json)

| Upstream assertion                         | API 35 Activity observation                                                                                                                                                                                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default return and explicit ref            | A stock mouse press and release on Close or the list item dismisses the popup. The resulting command puts focus on Open or the requested outside TextInput.                                                                                                                         |
| Callback returns an element, true, or null | Fabric records one invocation per row. The window focuses the outside editor for the element and Open for either fallback value.                                                                                                                                                    |
| Callback receives the close type           | The first opening closes with a mouse and returns to Open. The second opens with a mouse and closes through Escape down/up from the popup. The callback records mouse and keyboard in order, and the keyboard path focuses the outside editor.                                      |
| `finalFocus={false}`                       | The packed popup issues no return-focus command. Open never gains focus after dismissal. The Select fixture passes `keepMounted` and its close item stays attached beneath a hidden ancestor. The other families remove it. The pinned document-body assertion is browser coverage. |
| Dialog initial focus outside the popup     | The window first focuses the preceding editor. Closing with the explicit ref focuses the following editor. Closing without the ref focuses Open.                                                                                                                                    |
| Native controls                            | Returning false or undefined from a callback issues no return-focus command. An outside mouse press leaves the editor it focused as the window's input owner.                                                                                                                       |

On the baseline, Android entered touch mode on mouse down. The stock View focus command left the default Dialog trigger unfocused. The Menu replay briefly focused the underlay editor on release and dismissed with zero mouse callbacks. The Android scope now focuses its eligible target before leaving touch mode and restores the target's focusability flags. The public focus manager uses the scope for mouse focus inside the mounted host, including return to the trigger. A reopened Select with a selected row uses the same path to give Escape a focused popup descendant. A default outside-press close preserves the editor focused by the press. [Native scope](../../../../../../../npm/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseHardwareKeyScope.java) · [Public Fabric fixture](../popup-final-focus-window.native.test.tsx)

The replay uses an API 35 Robolectric window with stock RN 0.88.1 View, TextInput, and ScrollView managers. It sends pointer and key events through the window and captures the stock touch, pointer, focus, and keyboard payloads. The packed Fabric renderer handles each batch and specifies the committed host tags, properties, and commands for the Activity. The test supplies layout frames and projects Fabric's hidden hosts to Android visibility. The Activity reads the focused View through both its window and decor, before commands and after dismissal. It substitutes the JNI map and event bridge between processes. Installed Fabric scheduling and Android hardware delivery, native Modal windows without a shared `PortalHost`, iOS focus, virtual keyboard behavior, and accessibility focus remain open. [Mounted JVM fixture](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

## Default Android keyboard and focus settings

At `da450c3c` all 40 scenarios passed with default keyboard and focus settings and with generic keys and imperative focus enabled. Android Window and decor agreed on the focused host after each dismissal. Each family returned to its trigger by default or for a callback returning true or null, focused the outside editor for a ref or returned element, and recorded mouse then keyboard across the two close-type trials. Select kept its hidden item mounted when finalFocus was false, with no focus on its trigger after closing. The other four registrations for false also require a browser document-body assertion.

Removing the default return destination in a separate React archive failed 21 of 38 checks. Each family lost its default, true, null and mouse-close destination, and the standalone Dialog lost its trigger after outside initial focus. The 17 explicit destinations and suppressed returns still passed. Add `-PpopupFocusDefaultFlags=true` to repeat the default configuration using the command below. [Pinned focus assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupFocusPropsTests.tsx#L226)

## Reproduce

Build and pack React and Utils as in the [isolated packed staging example](../composite-form-space.md#reproduce-with-isolated-package-archives). Set `fixture` to the native-conformance directory, `app` to the staged consumer, and `exchange` to a fresh directory. Use the same React archive in both processes and the [API 35 JVM dependencies](README.md). Start the renderer before Gradle.

```sh
RNBASE_POPUP_FINAL_FOCUS_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='popup-final-focus-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test --tests '*PopupFinalFocusTest' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PpopupFinalFocusExchange="$exchange"
```

Set `RNBASE_POPUP_FINAL_FOCUS_FILTER` to a scenario ID pattern to narrow the run. Each scenario writes its exact title, callback arguments, native input batches, and the window focus before and after its public commands. A packed mutation that changed false into a request for the default destination made the modal Dialog negative fail with Open focused. The normal archive sent no restoration command in that case. [Archive identities and negative outcome](popup-final-focus-observations.json)
