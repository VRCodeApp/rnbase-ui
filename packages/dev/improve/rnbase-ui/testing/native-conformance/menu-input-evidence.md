# Menu input evidence on a React Native device

Mount [menu-input-evidence.tsx](./menu-input-evidence.tsx) as the app entry or as a screen in the coordinated simulator app. Resolve `@rnbase-ui/react` to the candidate package build. Use the same device for the entire case, with the OS, candidate SHA, and input source recorded alongside the evidence. This fixture uses public Menu, Menubar, ContextMenu, and PortalHost exports.

Use the device selected for this workspace by Stim. After the coordinator reserves the slot and the app is running, use `agent-device open <bundle-id> --foreground` to inspect it, `agent-device press <ref> --settle` to change modes, and `agent-device screenshot <path>` to capture the trace. Where the session supports a secondary pointer, use `agent-device click <surface-ref> --button secondary --settle` for standalone right clicks. Use the simulator or emulator's connected keyboard or pointer for Tab chords and held-button movement. The displayed log includes elapsed milliseconds and records native focus, blur, pointer phases, item activation, and open changes with their reasons.

## Menubar

For each of the **contained**, **detached**, and **multiple** variants:

1. In **menubar** mode, focus **Before menu** and press Tab. Confirm `File trigger focus` with neither popup open. Press Enter and confirm that File opens.
2. In **bar disabled** mode, focus **Before menu** and press Tab. Confirm that the File trigger receives no focus. Attempt to activate File and confirm it stays closed.
3. In **first disabled** mode, focus **Before menu** and press Tab. Confirm that Edit receives focus and File is skipped.
4. In **menubar** mode, open File with a touch, open its Share submenu, then tap **Outside** once. Confirm that File and Share both close. Repeat by moving from a mouse press on File to ArrowDown twice, then separately to ArrowRight. Record the focused item or sibling transition.

In **triggerless** mode, tap **Outside** and record the close reason and any native focus events. The outside target should retain focus if the platform assigns focus to it during the press.

## Context menu

1. In **context** mode, focus **Context surface** using Tab. Open it with a secondary pointer press. Confirm whether native focus moves to the popup. Run Tab on one opening and Shift+Tab on a fresh opening. In each case record whether the popup closes and the surface regains focus.
2. Open from the surface with a held secondary button and release inside the initial popup, then repeat with release over the submenu trigger, over an item after moving the pointer, and inside the portaled submenu. Capture the down and up coordinates, menu state, and item activation for each pass. Capture the platform separately for desktop-style release behavior.
3. Long-press the surface, record the open time, and tap the backdrop immediately after opening. Repeat the backdrop press after 500 milliseconds. Compare the event order and verify that only the later press dismisses the menu.

The modal hides the screen log from accessibility while it is open. Read the recent events after closing and pair them with a screenshot or snapshot of the open popup.
