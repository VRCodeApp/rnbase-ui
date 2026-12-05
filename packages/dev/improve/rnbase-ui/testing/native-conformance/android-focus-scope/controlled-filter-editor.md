# Active options in controlled Menu and Select filters on Android

The mounted Android API 35 window runs the public Menu and Select filter providers from matched package archives. MenuFilterRoot line 90 and SelectFilterRoot line 67 each register the same two cases from the pinned Base UI revision `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`.

| Shared test in `packages/react/test/filterablePopupConformanceTests.tsx` | Observed behavior                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Line 146, controlled open after an accepted keyboard open                | ArrowDown on the trigger requests one open with reason `list-navigation`. The editor holds Android focus. Its active descendant identifies Alpha and its accessibility node reports the state description “Alpha.” After the parent closes and reopens the popup, all three options appear and the editor has no active descendant or state description. |
| Line 275, controlled open after an ignored keyboard open                 | The parent keeps the popup closed through the ArrowDown request. It then opens the popup through its controlled prop. The three options appear with no highlight, state description or second open request.                                                                                                                                              |

In both families the editor retains the accessible name “Filter.” A separate control renames the highlighted option from “First letter” to “Renamed first letter” while its native tag, public ref and editor focus stay stable. ArrowDown then changes the state description to “Beta.” The retained-exit cases cover clearing the state description while the old editor is still mounted.

The package supplies the option name through the existing Android hardware scope's `comboboxActiveOption` property. On a bridge without that property the editor still receives focus and the JavaScript active descendant follows the options. Its Android state description stays empty.

## Archive comparisons

| React SHA-256                                                      | Observation                                                                                                                                                                                  |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0306199f5b1c991c735a1874b5d11a8378a84fba918cb495d8e35a147465cfe8` | The exact parent `173fdb22` identified Alpha in the renderer. The focused Android node reported no active option in either family. Both ignored-open cases passed.                           |
| `59239c7e5e5ffc12dd2ed5ec4678bbec0d4c8e294ea28786e94d4a50de884c20` | The repair passed all 18 cases in each key profile, six older-bridge controls and 279 neighboring renderer cases.                                                                            |
| `8cf39b88ff7ecc6b48a398a776ad70510ac29738e0c62e2febc1cbddc140247b` | Removing the active option from the packed Menu input lost the state description after the accepted open and in the rename control.                                                          |
| `fb6b696d2ef508509dc92465a8ad42471e0b248b8d8807eea5f346ff3681f116` | Removing it from the packed Select input failed the corresponding two Select checks.                                                                                                         |
| `ce3baa614b3931471ac6daefbd3841235aea6d9ad4444512a2cd55410dd8f963` | Suppressing the delayed closed-state reset in the packed `useKeyboardOpenReset.js` left Alpha highlighted after a refused open in both families. The accepted-open and rename checks passed. |

All five pairs used Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The item-name controls each replace `comboboxActiveOption: activeItemName` with `comboboxActiveOption: undefined` in the respective packed native input. The delayed-reset control replaces the guard `if (!store.select('open'))` with `if (false)` in that one module.

## Replay

Use the [retained filter editor replay](retained-filter-editor-keys.md#replay). Set `RNBASE_RETAINED_FILTER_EDITOR_FILTER='controlled|active-option'` for the six controlled scenes. For the older bridge also set `RNBASE_FILTER_ACTIVE_OPTION_LEGACY=1` in the renderer environment. The JVM receipt reads the editor's Android accessibility node after processing the packed props and focus commands. Browser IDREF semantics, installed Fabric transport, physical key delivery, TalkBack speech and UIKit remain outside this replay.
