# Popover Tab fallback when content changes

The pinned `FloatingFocusManager.test.tsx:3018` declaration is **floating element with managed tabIndex is downgraded once content becomes tabbable**. It keeps an empty, nonmodal floating element open with `initialFocus={false}` and focuses the reference. It checks `tabindex` and `data-tabindex` at `0`, adds a button, then checks both attributes at `-1` after focus leaves the reference for the button. Both literal attribute assertions remain browser coverage. [Original declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L3018-L3054)

The mounted native equivalent starts with the same public nonmodal Popover, controlled open with no initial focus. The fixture focuses its trigger through the stock View, then sends Tab and Shift+Tab down and up through the Android API 35 window. It repeats the round trip through empty, enabled, disabled, re-enabled and removed content states. A sixth sequence inserts the enabled Button while the empty popup holds focus and checks the next Tab handoff. The harness reads the actual focused View and checks that it matches the mounted Fabric tag. It relays Android focus events to the packed React Native `0.88.1` renderer. Generic key events and imperative View focus are disabled. [Shared public fixture](../popover-button-tab-fixture.tsx) · [Window test](../popover-tab-window.native.test.tsx)

On `8c4fc0ae` the popup stayed mounted, but Tab from the trigger had no destination with empty, disabled or removed content. It stayed on the trigger. The next Shift+Tab sent `focus-out`. With an enabled Button, Android traversed to the Button and back in this two-stop layout.

The repair registers an empty-popup fallback only for a nonmodal Popover with `initialFocus={false}` and no caller-supplied Tab index. The Android scope checks the current mounted children on each Tab. It selects a native child when one is eligible and grants the empty container temporary focusability only for its focus visit. It restores the container's focusability when focus leaves. The existing editor path and other Popover bindings retain their previous entry checks. The browser focus manager and its DOM attributes are unchanged. [Native Tab routing](../../../../../../../npm/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbasePopoverKeyboard.java)

| Content at the start of a round trip | Focus after Tab down and up | Focus after Shift+Tab down and up |
| ------------------------------------ | --------------------------- | --------------------------------- |
| Empty                                | Popup                       | Trigger                           |
| Enabled Button inserted              | Button                      | Trigger                           |
| Same Button disabled                 | Popup                       | Trigger                           |
| Same Button re-enabled               | Button                      | Trigger                           |
| Button removed                       | Popup                       | Trigger                           |

The candidate kept popup tag `1070` mounted and open with zero open-change callbacks throughout. Inserting the Button while the popup held fallback focus left focus on the popup. The next Tab focused the Button and the popup returned to `focusable=false`. The candidate passed all 24 mounted cases and 165 adjacent packed renderer tests. The two exact floating-focus titles at lines 3018 and 3138 each resolve once as `dedicated-partial`. The 3138 fixture still checks its separate mouse opening and Button round trip. [3138 audit and opening-focus negative](../private-browser-only-audit.md#verified-native-assertion)

The stale-stop control passed the empty round trip. It failed line 3018 when Tab selected the popup after an eligible Button was inserted. Line 3138 still passed. The package comparison found just the targeted Java change between the repaired and stale-stop archives. Both archives used byte-identical Utils. Generated web runtime files also matched the baseline.

| Packed archive                | SHA-256                                                            |
| ----------------------------- | ------------------------------------------------------------------ |
| Baseline React                | `1666ff606108b6e97f018f69ab5d98b3b0100265a24b866866eb5f5fd16d8753` |
| Repaired React                | `52ed0cf25ee8a834791fdfb7eb44b2a117f59d55447c17b8d0724d5b57e37052` |
| React with a stale popup stop | `97647b1a99b2b6b34f12264671a7166d0b401f49763d4ba71c93ae76859d9059` |
| Utils in all runs             | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

## Reproduce

Stage matching React and Utils archives with the [packed setup](../composite-form-space.md#reproduce-with-isolated-package-archives). Use the [Popover window exchange](popover-editor-tab.md#repeat-the-exchange) with `RNBASE_POPOVER_TAB_FILTER='^(3018|3138)-'` for the two exact floating-focus titles. Omit the filter to include all existing Popover Tab cases. The Android test consumes the Java sources from the same React archive the renderer resolves. Each case records the request packets, stock key and focus payloads, DOM-independent open state and committed native host tags.

For the stale-stop control, replace `target = focusable.isEmpty() ? popup : edge;` with `target = binding.focusEmptyPopup ? popup : edge;` in the archived `RnbasePopoverKeyboard.java`. Repack and stage that React archive with the same Utils archive. This changes one Java file and keeps the latest empty-popup behavior while forcing the popup to take the stop even when it has an eligible Button. Installed Fabric transport and iOS Tab order remain outside both window replays.
