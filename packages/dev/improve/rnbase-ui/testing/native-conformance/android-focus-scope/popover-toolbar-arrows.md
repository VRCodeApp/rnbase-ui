# Arrow keys in a Popover opened from a Toolbar

The two declarations come from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `PopoverPopup.test.tsx` blob `b9bfa08b7f2c455d6f6ceade1386745be0ec5210`. The existing renderer mappings remain partial at the same two titles. The nested and ordinary Toolbar sequences are controls. [Pinned assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/popup/PopoverPopup.test.tsx#L210-L269) · [Catalog](../selection-overlays.cjs)

| Line | Pinned title                                                | Android Window assertion                                                                                                                                                                                                                                                                                         |
| ---: | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  210 | does not relay composite keys from the popup to the toolbar | Tab from an ordinary focusable host enters First. ArrowRight moves to Open. Enter opens the popup and default initial focus reaches Inside. ArrowRight starts from that same native button. Last is the stock rightward focus candidate, and its input focus and the outer Toolbar's active item stay unchanged. |
|  242 | keeps composite keys working inside the popup content       | A mouse press and release hit Open and default initial focus reaches the stock `ReactEditText` with text `ab`. Set its native selection to `(0, 0)`. Stock ArrowRight changes the selection to `(1, 1)` on the same editor. Last stays unfocused throughout.                                                     |

The packed public Popover, Toolbar, Button, and PortalHost commit their host identities in React Native 0.88.1 Fabric. The exchange projects those hosts, props, and commands into a Robolectric Android API 35 Activity, with a supplied horizontal Toolbar and popup layout and native text graphics. It dispatches keypad down and up through `ViewRootImpl`. The Activity Window, decor, and projected RN view must agree on the focused object. Focus listeners record intermediate transitions, and the portal places popup focus outside the outer Toolbar's native ancestry. [Fabric exchange](../popover-toolbar-window.native.test.tsx) · [Android exchange](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

On cumulative `4a96f959ca1f1db44ca48a8e66f5655e10fd0d53`, the button case sends no popup arrow to the outer Toolbar's JavaScript handler. Android's fallback focus search nevertheless moves from Inside to Last during key-down, changes the outer active item, and closes the popup through `focus-out`. The stock caret case, nested Toolbar, and ordinary Toolbar pass. The native repair checks the active trigger of an open, portaled Popover after its descendants have handled the key. It consumes an unhandled directional keypad press when Android's next focus target is outside the portal in the originating Toolbar. The isolated control restores the leak by removing only that last fallback check from the packed Android source.

An ordinary Toolbar navigates from First through Open to Last. A nested Toolbar inside the popup moves right and left between its real hosts. Rerender preserves the open popup and its focused host. A caller veto on the retained nested item keeps focus there on the next right arrow. Unmount detaches the observed popup and leaf, and the outer Toolbar moves to Last again. The caret case retains offset 1 on rerender. Generic RN key capture is exercised both enabled and disabled, with imperative focus and events enabled for both exchanges.

The web implementation stops React DOM propagation from the portal and leaves browser default handling available. DOM focus, `setSelectionRange` and `selectionStart`, and React DOM propagation remain browser assertions. The earlier renderer evidence used an inline fallback and delivered key events. Retained Android Toolbar activation and iOS Toolbar caret replays used different fixtures. Android kernel input, installed Fabric transport and layout with the new native capability, and iOS for this Popover remain unverified. [Earlier renderer](../popover-toolbar.native.test.tsx) · [Retained Android Toolbar activation](../../device/toolbar-form-space/README.md) · [Retained iOS Toolbar editor](../../device/toolbar-editor-ios/README.md)

## Replay

Build with `vp run build:rn`, pack React and Utils with `pnpm pack --ignore-scripts`, and extract them into a fresh staged app. Set `android_jar`, `dependency_jars`, `instrumented_sdk_dir`, and JDK 17 as in the [Android fixture setup](README.md). Start Gradle and Jest with the same fresh exchange directory. The Java exchange writes `android-ready.json` before Jest sends its first scenario.

```sh
repo="$PWD"
fixture="$repo/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopoverToolbarArrows' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PpopoverToolbarExchange="$exchange" -PpopoverToolbarGenericKeys=true
```

```sh
cd "$fixture"
SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$repo/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_POPOVER_TOOLBAR_EXCHANGE="$exchange" RNBASE_POPOVER_TOOLBAR_GENERIC_KEYS=1 \
  node ./node_modules/jest/bin/jest.js --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --testPathPattern='popover-toolbar-window\.native\.test\.tsx$'
```

For the replay with generic capture off, use `-PpopoverToolbarGenericKeys=false` and `RNBASE_POPOVER_TOOLBAR_GENERIC_KEYS=0` with a new exchange directory and the same archives.
