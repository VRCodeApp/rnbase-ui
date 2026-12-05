# Dialog focus ownership on Android

The packed public components run against stock React Native 0.88.1 View and TextInput managers in a mounted Robolectric Android API 35 Activity. The exchange projects committed Fabric hosts and routes mouse and key events through `ViewRootImpl`. It records the Window's focused View, visible tags, focus transitions, native commands and public close reasons. The upstream revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and the DialogRoot test blob is `e5cea93f413e6992c6c979c788cc6140f9db526d`. [Public fixture](../dialog-focus-ownership-window.native.test.tsx) · [Window exchange](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

- **Line 1185.** A default-open `trap-focus` Dialog starts on the only button. A real mouse down blurs it and removes it in the next commit. The Android Dialog scope puts native focus on the original popup View before the contact ends. The same release preserves the popup and a fresh outside press dismisses once. The test covers contained, detached and multiple detached triggers. If the child stays mounted, no popup recovery runs. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.test.tsx#L1185-L1223)
- **Line 2173.** The outer Dialog contains a draft editor and a user backdrop. A separate AlertDialog portal belongs to an AlertDialog Root nested under the outer Root. The Android window types `x`, the parent vetoes the backdrop close, and the triggerless AlertDialog focuses Go back through default initial focus. Enter closes the confirmation and returns focus to the same draft with `x` intact. The ordinary backdrop mouse press leaves the draft focused until the confirmation takes focus. The same return succeeds when the editor blurs first and the window has no focused View at opening. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.test.tsx#L2173-L2241)
- **Line 2245.** The held-open nonmodal Dialog and triggerless AlertDialog have sibling roots and sibling portals. A stock non-focusable outside surface leaves the editor focused on mouse release. To recreate the original's blurred precondition, the fixture temporarily blocks descendant refocus while applying the native editor blur and opening the alert, then restores ordinary window traversal. After Enter, the stock window automatically selects the only available editor during removal. RNBase UI issues no return-focus command for that editor. With a neutral button present, Android selects the button and it keeps focus. An explicit `finalFocus` ref to the unrelated editor moves focus from the neutral button to the editor after dismissal. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.test.tsx#L2245-L2305)

In the baseline at `7fa37c39`, Android dropped button focus before React received `pointerdown`, so the popup never took focus after removal. The triggerless confirmation left the editor focused. Independently replacing the candidate's focus manager with its baseline module reproduced the removal failure while the nested confirmation passed. Replacing only the Dialog Popup module reproduced the confirmation failure while removal passed.

Removal recovery uses the pressed host if Android already blurred it and that host was the last focus owner in the same portal scope. The next frame verifies detachment, the absence of intervening focus and dismissal ownership before using the Android Dialog focus scope. Programmatically opened Android AlertDialogs with default initial focus use their registered initial focus candidates through the PortalHost. The explicit and default final-focus routes keep their existing policy.

The repaired pack passed all ten mounted scenes with stock flags and with generic keys and imperative View focus enabled. The same pack passed 122 renderer tests across Dialog, AlertDialog, Popover, shared final focus and disclosure suites.

| Archive                           | SHA-256                                                            |
| --------------------------------- | ------------------------------------------------------------------ |
| React baseline                    | `5a4cb5de3cf822c454866ec9058bac7c634229136e3409fdd7269c66c51d8959` |
| React repair                      | `7ce9dbb3dd10df52c816b1f30879d0c78c4f427b5c0bf68c2954f0f742d3ba49` |
| React with baseline focus manager | `939f0ca9a8a1a18f8d5e5e149818df4710edc783ae0e9ec7c99538ccacd2dcf9` |
| React with baseline Dialog Popup  | `172a3cfe95e30c2ce582a178e895407f35fae358fc23d01a6022938b1dbc300d` |
| Utils in all runs                 | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

## Replay

Use the packed package resolver and existing Android API 35 setup with a fresh exchange directory. Set `RNBASE_DIALOG_FOCUS_OWNERSHIP_EXCHANGE` for Jest and `-PdialogFocusOwnershipExchange` for Gradle. `RNBASE_DIALOG_FOCUS_OWNERSHIP_FILTER` selects the scene IDs. [Packed setup](../composite-form-space.md#reproduce-with-isolated-package-archives) · [Android dependencies](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_DIALOG_FOCUS_OWNERSHIP_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$packed_app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='dialog-focus-ownership-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchDialogFocusOwnershipInTheActivity' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PdialogFocusOwnershipExchange="$exchange"
```

Set `RNBASE_DIALOG_FOCUS_STOCK_FLAGS=false` in Jest and `-PdialogFocusStockFlags=false` in Gradle for the opt-in key profile.

Installed Fabric event transport, iOS keyboard focus, and the literal `document.body` focus state remain separate. The retained iPhone touch trial for line 1185 observed a fallback focus request without verifying the UIKit focus owner. [Existing iPhone evidence](../device/overlay-focus/remaining-originals.md#newly-exercised-removal-cases)
