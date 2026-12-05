# Programmatic Dialog focus after another popup

The pinned DialogPopup cases cover four [popup item variants](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/popup/DialogPopup.test.tsx#L367-L396) and [the default-open Popover](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/popup/DialogPopup.test.tsx#L399-L439). The fixture uses the original sibling Roots and portals, the public item and Close parts, and a controlled state update to open the Dialog. The Dialog receives no `initialFocus` override. The Menu portal and the retained Dialog variant stay in the tree after close. Hidden Select hosts can stay attached for option registration.

The API 35 JVM exchange projects the packed Fabric tree into an Activity with React Native 0.88.1 View managers. It dispatches coordinate mouse input and a stock keyboard Escape down and up. Native window and decor focus must agree at every checkpoint. The window records focus transitions from projection, package commands, and input as separate phases. The fixture also records accessibility focus requests. Both profiles leave RN imperative View focus off. One uses stock flags and one enables generic key events.

On `e3c974dc`, the four item cases hold Window focus on the source trigger when the Dialog appears. After the Popover Close click, the exchange blurs the current native View with automatic reassignment paused only for the blur and restores normal focus search before opening the Dialog. That scene starts the Dialog with no focused View and stays there. Stock Escape does not dismiss the Dialog in these runs. The default Dialog path had interpreted an unclassified programmatic open as touch. Android now uses the default focus search for a programmatically opened modal and issues the scoped focus command when it finds a descendant. A genuine touch opening keeps its separate default behavior.

Escape is delivered once on release with Dialog Close as the native focused tag. The four original item scenes end on their source trigger. Menu and Select versions with an unrelated first focus stop show that a scoped return command can displace Android's automatic selection. An independent real opener exercises the same distinction, and `finalFocus={false}` leaves the unrelated stop focused. The default return scope is limited to an observed noneditor opener or the closing item's trigger. The focus target still comes from the existing return policy.

All ten scenes pass in each key profile on the original repair. The original `e3c974dc` parent fails all ten in both profiles. A separate archive with only the initial-focus change focuses Close and dispatches Escape, then leaves the unrelated stop focused even though it requests accessibility focus on the real opener. That control isolates the missing Window return command from the opening failure.

The trigger named Tip receives neither an input-focus command nor an accessibility focus request from the programmatically opened Dialog. The Window focuses Tip during removal when Tip is its sole remaining focus stop. With an unrelated first stop, the Window selects that stop at the same phase without a package request. The browser's body-focus outcome is therefore a separate platform assertion. The unfocused Menu case checks actual Window focus through both sides of a stock press. Browser `mousedown` cancellation, installed Fabric scheduling, and iOS delivery are outside this exchange.

An Android modal from a Menu item with no eligible descendant uses the separate default-host fallback from `c5785161`. That path still focuses the default popup host while eligible descendants use the programmatic initial-focus route. See [the empty Menu/Dialog controls](menu-dialog-window.md).

## Reproduce

Stage a matching React and Utils package pair, then run the packed renderer and Android test together against an empty exchange directory. Use the [API 35 JVM setup](README.md). Run each flag setting in its own process and exchange directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_DIALOG_PROGRAMMATIC_FOCUS_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='dialog-programmatic-focus-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchDialogProgrammaticFocusInTheActivity' \
  -PdialogProgrammaticFocusExchange="$exchange" -PpopupFocusDefaultFlags=true \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
```

For generic keys, set `RNBASE_DIALOG_PROGRAMMATIC_GENERIC_KEYS=true` in the renderer and `-PpopupFocusDefaultFlags=false` in Gradle. `RNBASE_DIALOG_PROGRAMMATIC_FOCUS_FILTER` selects case IDs. Each `*-trace.json` records the public root callbacks, packets, focus phases, and commands for one case.
