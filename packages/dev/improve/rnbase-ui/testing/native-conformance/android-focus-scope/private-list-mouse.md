# Private list navigation with a mounted Android mouse

The upstream pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The `useListNavigation.test.tsx` blob is `50032c6b6f6a7b58f25dd5b9e528c01f367ee878`. The seven exact mappings preserve the existing private renderer cases and add mounted-window evidence. The upstream fixture uses the real `useClick` and `useListNavigation` with three items. Line 746 deliberately holds the animation-frame callbacks, sends a leave to `document.body`, then drains the callbacks. The later cases cover the selected index, disabled hover and a leave from a clipped list. [Pinned opening cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useListNavigation.test.tsx#L605-L621) · [Pinned hover cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useListNavigation.test.tsx#L745-L895)

The packed hooks commit stock View hosts to the RN 0.88.1 Fabric JS renderer. The Robolectric API 35 Activity projects their tags and committed geometry and dispatches `SOURCE_MOUSE` press, release and hover through `ViewRootImpl`. The fixture delivers the stock RN pointer packets to those same tags. It observes `onNavigate`, committed active index, Android `findFocus()` and native focused-node identity at each checkpoint. It advances the JS frame clock separately from Android's input and focus dispatch. The supported private configuration supplies the shipped `focusPopupView` fallback used by Select. [Private Fabric fixture](../private-list-mouse-window.native.test.tsx) · [Android replay](src/test/java/com/rnbaseui/keyboard/PopupListMouseLeaveTest.java) · [Observations and exact titles](private-list-mouse-observations.json)

| Original line | Mounted observation with the existing focus bridge                                                                                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 606           | Mouse release selects row zero and reports `onNavigate(0)`. At that checkpoint Android has no focused View. The next frame focuses the original row zero View once.                                                                                                      |
| 614           | The same click leaves the index and Android focus empty, with no navigation.                                                                                                                                                                                             |
| 746           | Row zero is active and unfocused when real pointer leave reaches it. The first JS frame reports `onNavigate(null)` and clears the index. The row and popup remain unfocused with zero focus commands.                                                                    |
| 801           | Hover hits the nested View. The owning row is `currentTarget`, becomes active and takes native focus. A move to bare popup space keeps row one focused until the leave frame, then clears the index and focuses the popup root.                                          |
| 813           | `selectedIndex=1` leaves the active index empty during opening with `focusItemOnOpen=false`. Hovering the same child selects its owning row, calls `onNavigate(1)` once and focuses that row.                                                                            |
| 825           | The same enter and move reach the child. With `focusItemOnHover=false` the active index stays empty with zero navigation and no native row focus.                                                                                                                        |
| 835           | The item is at `[36,128,132,28]` and its clipped parent at `[36,100,132,40]`. Moving from `(60,134)` to `(60,150)` leaves the parent while still inside the item bounds. Android dispatches `topPointerLeave`, then the JS frame clears selection and focuses the popup. |

Delaying the outside leave by one JS frame lets row zero take focus first. The leave then moves focus to the popup root. Moving between two rows within one frame navigates `[1,2]` with no intervening `null`. Android's stock pointer-leave packets lack a related target. The fixture establishes an actual hover hit on the row before leaving, whereas the original line 746 supplies the leave directly. Browser DOM focus, event scheduling and installed-device delivery remain open.

The baseline opened from a stock primary mouse click whose payload has no DOM `type`. The hook issued focus immediately and Android focused the first row before the leave could cancel it. The repair recognizes the primary mouse release payload and lets the pending frame wait for the Android leave decision. Restoring the old click classifier reproduced the three early-focus failures. Removing just the wait failed only line 746. Android focused row zero and then the popup in the same frame, and the resulting row focus event reselected row zero. Forcing hover despite `focusItemOnHover=false` failed only line 825. [Independent archive controls](mutate-private-list-mouse.py) · [Measured controls](private-list-mouse-observations.json)

The raw stock View profile sends the same input and reaches the same JS indices and callbacks. Mouse down enters Android touch mode and clears the original reference's focus. The subsequent stock View `focus` commands leave the window unfocused in this profile. Native focus parity for this sequence is scoped to the package focus bridge. The bridge operates on stock Android Views and uses the package's existing touch-mode focus handling.

The final archives passed nine mounted cases with the focus bridge, nine stock-only comparators, 15 mounted public Menu, Select and Combobox neighbors, and 80 packed renderer tests. The base React archive SHA-256 is `b537af0ffa9e8587bc9011f5230e42f1eeebee7553ef368a6328d1c5f8cf296c`. The repaired React archive is `8edeec78988c7e9643651e6bd9d15835eedb05f47acc6e4322c1094228a2288d`. All lanes use Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The baseline and repaired packs differ only in the emitted native hook and shipped source. Each control changes only the emitted hook.

## Reproduce

Build and pack React and Utils on the revision under test, then extract the archives under `$packed/node_modules/@rnbase-ui`. Run both halves concurrently with a fresh `$exchange`. Use `RNBASE_PRIVATE_LIST_STOCK_ONLY=1` on the Fabric command for the raw stock View configuration. [Packed resolver setup](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_PRIVATE_LIST_MOUSE_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$packed" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/fabric.ndjson" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='private-list-mouse-window[.]native[.]test' --json --outputFile="$exchange/results.json"
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupListMouseLeaveTest.dispatchPopupMouseTransitionsInWindow' \
  -PpopupMouseLeaveExchange="$exchange" -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$instrumentedSdkDir"
```

The control builder accepts `click`, `leave` or `hover`, the repaired React archive and a fresh output path. Pair each output with the same Utils. The verifier reads the original Git blob, checks the extracted hook against each archive, verifies the window, callback and focus receipts and emits the checked-in JSON. Its lane names are defined in the script. [Receipt verifier](verify-private-list-mouse.py)
