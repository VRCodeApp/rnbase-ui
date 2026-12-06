# Active Combobox options on Android

The public Combobox now exposes the highlighted option’s label through the focused Android editor’s accessibility state description. The stock `ReactEditText` keeps input focus and its accessible name. The active row keeps its own accessibility node and selection state. Clearing the highlight, closing the popup, or removing the active row clears the description. The package uses `View.setStateDescription` on Android API 30 and later. [Android state-description API](<https://developer.android.com/reference/android/view/View#setStateDescription(java.lang.CharSequence)>)

The replay mounts the stock React Native 0.88.1 managers in an API 35 Robolectric Activity and feeds Android key and pointer events into the packed Fabric fixture. On the baseline, committed Fabric props linked the highlighted option by ID, but the mounted editor’s Android node had no state description and the Activity saw no state-description events. The candidate passed the same 20 trials. The Activity root received 47 `TYPE_WINDOW_CONTENT_CHANGED` events with `CONTENT_CHANGE_TYPE_STATE_DESCRIPTION`. Each event’s framework source node ID matched the same stock editor’s `AccessibilityNodeInfo` while the editor held Android input focus. Every observed description change produced one event, including clearing. Reading settled nodes and events kept the option’s stock `isSelected` separate from the transient highlight. [Per-title observations](combobox-active-option-observations.json)

## Pinned helper assertions

Each declaration below is registered by public `Combobox.Root` at line 275. The values are the descriptions of the same stock editor’s node. “Cleared” indicates that Android reported a null description. [Combobox registration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L275) · [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx)

| Line     | Action                                                             | Editor description and outcome                                                                                               |
| -------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| 231      | Hover Item 2                                                       | Cleared → Item 2.                                                                                                            |
| 265      | Hover Item 4 and press ArrowDown                                   | Cleared → Item 4 → Item 5.                                                                                                   |
| 281      | Hover Item 6 and press Enter                                       | Cleared → Item 6 → cleared. The popup closes after one item activation and one value change.                                 |
| 298      | Navigate with the keyboard, then move the pointer                  | Item 0 → 1 → 2 → 3 → 1.                                                                                                      |
| 617      | Open with ArrowDown, then move down and up                         | Item 0 → 1 → 0.                                                                                                              |
| 841      | Leave the list past the first item                                 | Item 0 → cleared. The popup stays open.                                                                                      |
| 859      | Leave the list past the last item                                  | Item 11 → cleared. The popup stays open.                                                                                     |
| 243      | Move the pointer from Item 1 to After, then press Enter            | Item 1 → cleared. Android hit-testing reaches After, and Enter commits nothing.                                              |
| 475      | Open with the pointer, then press ArrowDown                        | Cleared on pointer opening, then Item 0.                                                                                     |
| 489, 502 | Open with ArrowDown or ArrowUp                                     | Item 0 or Item 11, respectively.                                                                                             |
| 527      | Open past a disabled first option                                  | Item 1. Item 0’s stock node reports disabled.                                                                                |
| 554      | Navigate to Item 7, close with Escape, and reopen with the pointer | Item 7 → cleared on close. The description stays cleared after reopening.                                                    |
| 684      | Navigate over a disabled option                                    | Item 0 → 1 → 2 → 1. Item 2’s node continues to report disabled.                                                              |
| 901      | Cross the boundary, recover the only item, and activate it         | Item 0 → cleared → Item 0 → cleared. The item activates once.                                                                |
| 922, 942 | Open an empty or entirely disabled list                            | The editor holds focus with an empty description, zero state-description events, and zero item activations or value changes. |

With two Comboboxes open under the same `PortalHost`, the second editor keeps a separate node ID and shows no state description or event while the first moves and clears. Removing the only highlighted row from the rendered list clears the owning node while input focus stays on the editor. An option with an explicit accessible name of “First choice” exposes that name on its own node and on the owning editor while highlighted. Moving to Item 1 changes the same editor node to “Item 1”.

The stock Android editor node exposes the label as state. Browser `aria-activedescendant` still identifies a destination element, including when options share the same label. An installed Android 16 accessibility client subsequently queried the editor after key input for lines 489, 502 and 617. It read Item 0, Item 1 and Item 11 and observed the description clear on Escape. Accessibility-focus following and spoken output remain open. [Installed keyboard replay](../../device/combobox-editor-android/README.md) The earlier TalkBack replay used the installed `com.helloworld` binary on `stim-app`. The earlier `stim-app` AVD was unavailable. A read-only boot of `vrcode-shared` found TalkBack on API 36, and `agent-device` returned `APP_NOT_INSTALLED` for `com.helloworld`. The emulator was stopped without an APK build or installation. [Earlier TalkBack replay](../../device/combobox-talkback-live-regions/README.md)

The original assertions at lines 684, 901, 922 and 942 check highlight movement, activation counts or input focus. Their complete native mappings also have the node and event observations above. Lines 489 and 502 call the helper that compares the editor’s active-descendant ID with the highlighted option’s ID. Those two mappings retain that identity distinction, including when two items expose the same label.

## Repeat the packed exchange

Build and pack the React and Utils archives separately for baseline and candidate. Extract them in separate consumer directories. Use the same React archive for the packed native resolver and Gradle. [Packed and Android setup](popup-list-scroll.md#repeat-the-exchange)

Run the Fabric command from the scroll exchange instructions with these additional variables. Set `RNBASE_POPUP_ACTIVE_OPTION=baseline` on the baseline to record the absence. The Gradle command takes the same exchange path and `PopupListScrollTest` target.

```sh
export RNBASE_POPUP_ACTIVE_OPTION=candidate
export RNBASE_POPUP_SCROLL_FILTER='^combobox-(hover-|keys-focus|keys-disabled|boundary-|a11y-|pointer-opening|disabled-first|reopening)'
```

The original baseline archive fails the candidate assertions for lines 231 and 841 at the editor node, with its description still null. In an isolated copy of the candidate tarball, removing the `input.setStateDescription(previousInputStateDescription)` call leaves stale Item 0 after passing the first boundary and after row removal, and stale Item 6 after activation. The same mutation still passes the hover assignment on line 231.

| Independently packed source | React SHA-256                                                      | Utils SHA-256                                                      |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Baseline `cd24d3af`         | `ed1c5fe566798da1814230416f5997d3d2235ef836e48438196169e01107c457` | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| Candidate `d8d71410`        | `4898ce8111d883383e70026a10e30340f732ad2fe2f42949d8b3bc92a8fb581f` | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

A fresh build and pack at `d8d71410` reproduced both archive digests. Seven neighboring packed renderer suites passed 61 checks, and 34 adjacent mounted Menu and Select cases passed. The AST, Vite+ check and test, and strict native types gates passed. [Shared registration inventory](../shared-selection.cjs)
