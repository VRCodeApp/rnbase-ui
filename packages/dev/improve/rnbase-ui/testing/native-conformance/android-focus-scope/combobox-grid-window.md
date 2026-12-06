# Combobox grid keys in a mounted Android window

The six navigation declarations below come from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `ComboboxRoot.test.tsx` blob `a630eae0cecc4ec2c4e604c9b34211abe9ac9119`. Each declaration keeps its original generated renderer mapping and adds the Android evidence below. [Source mapping](../combobox-portable.cjs) · [Packed Fabric test](../combobox-grid-window.native.test.tsx) · [Android test](src/test/java/com/rnbaseui/keyboard/ComboboxGridWindowTest.java)

| Declaration                                                                                                                                             | Android key sequence                                    | Highlighted cell after each key | Highlight callbacks        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------- | -------------------------- |
| [6946](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L6946-L6993) | Down, Right, Right, Down, Left, Up                      | 1, 2, 3, 6, 5, 2                | 1, 2, 3, 6, 5, 2           |
| [6995](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L6995-L7036) | Down, Shift, Right                                      | 1, 1, 2                         | 1, 2                       |
| [7113](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7113-L7142) | `a`, Right                                              | 1, 2                            | 1 (`none`), 2 (`keyboard`) |
| [7144](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7144-L7187) | Down, Left, Left, Right in RTL                          | 1, 2, 3, 2                      | 1, 2, 3, 2                 |
| [7189](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7189-L7255) | Down, Right, Right, Down, Up, Down, Down, Left, Up      | 1, 2, 3, 5, 2, 5, 7, 6, 4       | 1, 2, 3, 5, 2, 5, 7, 6, 4  |
| [7257](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7257-L7319) | Down, Right, Right, Down, Up, Down, Down through groups | 1, 2, 3, 5, 2, 5, 7             | 1, 2, 3, 5, 2, 5, 7        |

Every arrow highlight reports `keyboard`. All 29 navigation presses emit one scoped keydown each with the stock TextInput tag. Android window focus stays on that editor through press, release, and commit. The projected Android grid and cells expose their roles and distinct native IDs. The Fabric editor's `aria-controls` resolves to the mounted grid and every `aria-activedescendant` resolves to the highlighted Android cell inside it. Android sees the grouped row ancestry and the fixture's 48-point cell positions increase in LTR and decrease in RTL. The RTL case dispatches physical DPAD Left and Right codes in their original order. Shift alone has both stock key phases when generic capture is enabled and emits zero additional callbacks.

## Editor regression and controls

The original React archive passes all eight cases with generic key capture disabled and six of eight with it enabled. With capture enabled, Left with no highlight wrongly highlights cell 2. Shift+Left from cell 1 wrongly reports cell 4, and Shift+Down moves the highlight again while the Android editor extends its selection. Generic RN key events deliver their key and modifiers through `nativeEvent`, while the root's grid guard read the top-level event fields. The repair reads the native payload and lets shifted arrows keep their native selection behavior. [Product patch](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/combobox/root/AriaCombobox.tsx/+.ts)

The repaired pack passes all six pinned sequences and both editor controls with generic capture enabled and with React Native's default disabled setting. With `abc` and no active cell, Left moves the caret from 3 to 2, Home moves it to 0, two Right presses move it to 1 and 2, End moves it to 3, and Shift+Left keeps the anchor at 3 and extends to 2. With an active cell, Shift+Left extends left, Home collapses to the start, Shift+Down extends to the end of the single line, and End collapses to the end. The active cell remains 1 until plain Right highlights cell 2. RN's generic payload identifies Home and End as `Unidentified`, and the native editor receives both keys. The exchange detects highlight callbacks from the original pack and distinguishes the following single-member archive controls.

| Control                                                                                                                                                 | Selected evidence                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remove `hardwareKeys.push('ArrowLeft', 'ArrowRight')` in `dist/native/combobox/input/ComboboxInput.native.js` and disable generic capture               | Line 7113 still highlights cell 1 after the stock typing event. The following Right produces zero scoped events and leaves cell 1 highlighted.                                |
| Replace `const rowEl = nativePopupItemMetadata.get(el)?.row ?? null` with `const rowEl = null` in `dist/native/internals/composite/listIndex.native.js` | In lines 7189 and 7257, Up from cell 5 selects cell 3. The declared sequence expects cell 2.                                                                                  |
| Set `rtl: false` in `dist/native/combobox/root/AriaCombobox.native.js`                                                                                  | In line 7144, Left clears cell 1's highlight and the remaining arrows keep the highlight empty. Android receives the same DPAD codes with the same right-to-left cell frames. |

The repaired archive also passes all 29 private ListNavigation declarations and 32 expanded mounted cases. The private renderer and mounted verification together pass 98 checks. The neighboring public packed Combobox renderer suites pass 298 checks, including editor caret, multiline, composition and autofill. Android Space and Tab checks and popup Escape checks with IME composition pass against the same archived Java sources.

### Opening mouse click and key ownership

The six navigation declarations and both caret declarations start with an unfocused editor and their original open grid. Android hit testing resolves both phases of the primary mouse click to the stock editor. The native event stream delivers touch start and end to that editor, and it has focus by mouse release. The six navigation scripts then satisfy every upstream grid-role and public highlight-callback assertion, including silence on Shift. The two key profiles use the archive pair identified below.

Changing only the row lookup in the React archive breaks the navigation on lines 6946, 7189 and 7257. Forcing LTR breaks only line 7144. Removing the two horizontal keys from the editor's native scope breaks the key-ownership check for all six navigation scripts. With generic key events off, a horizontal arrow can leave the previous cell highlighted. With generic events on, the public handler can still move the highlight through its fallback. The two unhighlighted caret scripts pass under all three controls.

## Editing with no highlighted cell and typing Space

The packed grid fixture also replays three editor declarations from the same upstream revision. Both Android API 35 runs enable imperative focus and imperative events. One enables generic key events and the other disables them. Each key travels through the Activity window, and the stock ReactEditText supplies the resulting text, selection endpoints, focus and accessibility state description.

| Upstream declaration                                                                                                                              | Initial state and action                                             | Observed result                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [7039](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7039) | Type `abc` into the open two-cell grid, then press Left at offset 3. | Both selection endpoints move to 2. The editor retains focus and text, with zero highlight callbacks.                                                                                                                            |
| [7076](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7076) | Type `abc`, set the Android editor's caret to 1, then press Right.   | Both endpoints move to 2. The editor retains focus and text, with zero highlight callbacks.                                                                                                                                      |
| [9794](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L9794) | Start with a closed two-row grid, type `new`, then press Space.      | The editor contains `new ` at offset 4. Before and after Space, its active-descendant prop resolves to the same highlighted Android cell and its Android state description reads `new york`. The selection callback never fires. |

The caret declarations have complete RN equivalents. Line 9794 retains its browser-specific highlight attribute and active-descendant reflection. The native accessibility observation reads the editor's state description directly. Assistive speech and installed input delivery require separate measurements.

Both profiles passed all 11 grid scenarios using React SHA-256 `70d1c4f77f826cfa713cd44f63ecb18679a1961d46171bef9697169d4ce06b7f` and Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Each fault changed only `dist/native/combobox/input/ComboboxInput.native.js` in the React archive. Registering horizontal keys without an active cell left the carets at 3 and 1. Capturing Space with nonempty editor text left `new` at offset 3. The first fault failed only the two caret scenarios and the second failed only line 9794, with line 6946 passing alongside them in both profiles.

## Packed archives and replay

| Archive at version 0.1.0                            | SHA-256                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------ |
| React at `e49c5ebbc6d8e1a12b5cebf24051a8fa8dafd6d2` | `4fd352ead3ec1fd5212e5379ff59b0d916d1b4d90d7ae868c7fa5f3dfbe3d505` |
| React with the grid editor guard                    | `cfce57435c95433f9c4a802f28788de468e2f363b35744b2b8fdba1e956a196b` |
| React without the horizontal scope binding          | `219d2d9a3f22a7d4e9c93b5e38a254287a5e8d56a929a9f445396782bff07d4b` |
| React without row metadata lookup                   | `c8d02fd806d8535656d58882ad7a5e25dc894c889deb818da3ff0c29d5c4af12` |
| React forced to LTR                                 | `2670429beeae81feba0f17ead95ab76f6b626d064e873ef03b537eeaf1d8b9a5` |
| Utils in every run                                  | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Build and [stage each set of archives](../composite-form-space.md#reproduce-with-isolated-package-archives). The repaired archive changes only the generated native AriaCombobox source and its compiled JavaScript. The resolver log records the extracted public exports and runtime members used by Fabric. Run the two commands in separate terminals using a fresh exchange for each archive and flag setting, with the [API 35 JVM dependency paths](README.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_COMBOBOX_GRID_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='combobox-grid-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ComboboxGridWindowTest' -PcomboboxGridExchange="$exchange" \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

Use `RNBASE_COMBOBOX_GRID_FILTER` to select a line or editor control. Set `RNBASE_COMBOBOX_GRID_GENERIC_KEYS=false` and `-PcomboboxGridGenericKeys=false` together for the default-key setting. Each scenario writes the tagged native events, focus, coordinates and Android selection beside the Fabric highlights, callback details and committed relations.

The exchange mounts stock React Native 0.88.1 views and the archived key scope in a Robolectric API 35 Activity. The eight open-grid declarations begin with a primary Android mouse click on the editor. The two supplementary editor controls and line 9794 use a stock editor focus request. All keyboard phases go through the Android window. Fabric and Android run in separate processes and exchange tag, prop, command and event packets. This fixes the evidence boundary at the native window and committed Fabric host state. Installed Fabric transport, physical HID delivery, iOS, HTML behavior and accessibility-service announcements remain open.
