# Menu input evidence on a React Native device

Mount [menu-input-evidence.tsx](./menu-input-evidence.tsx) as the app entry or as a screen in the coordinated simulator app. Resolve `@rnbase-ui/react` to the candidate package build. Use the same device for the entire case, with the OS, candidate SHA, and input source recorded alongside the evidence. This fixture uses public Menu, Menubar, ContextMenu, and PortalHost exports.

Use the device selected for this workspace by Stim. After the coordinator reserves the slot and the app is running, use `agent-device open <bundle-id> --foreground` to inspect it, `agent-device press <ref> --settle` to change modes, and `agent-device screenshot <path>` to capture the trace. Where the session supports a secondary pointer, use `agent-device click <surface-ref> --button secondary --settle` for standalone right clicks. Use the simulator or emulator's connected keyboard or pointer for Tab chords and held-button movement. The displayed log includes elapsed milliseconds and records native focus, blur, pointer phases, item activation, and open changes with their reasons.

## Menubar

For each of the **contained**, **detached**, and **multiple** variants:

1. In **menubar** mode, focus **Before menu** and press Tab. Confirm `File trigger focus` with neither popup open. Press Enter and confirm that File opens.
2. In **bar disabled** mode, focus **Before menu** and press Tab. Confirm that the File trigger receives no focus. Attempt to activate File and confirm it stays closed.
3. In **first disabled** mode, focus **Before menu** and press Tab. Confirm that Edit receives focus and File is skipped.
4. In **menubar** mode, open File with a touch, open its Share submenu, then tap **Outside** once. Confirm that File and Share both close. Repeat by moving from a mouse press on File to ArrowDown twice, then separately to ArrowRight. Record the focused item or sibling transition.

In **triggerless** mode, focus **Before menu**, switch to **triggerless**, and tap **Outside field** once. Record the close reason and which input is focused after dismissal. Tap the same field once more as a control for native focus delivery.

## Context menu

1. In **context** mode, focus **Context surface** using Tab. Open it with a secondary pointer press. Confirm whether native focus moves to the popup. Run Tab on one opening and Shift+Tab on a fresh opening. In each case record whether the popup closes and the surface regains focus.
2. Open from the surface with a held secondary button and release inside the initial popup, then repeat with release over the submenu trigger, over an item after moving the pointer, and inside the portaled submenu. Capture the down and up coordinates, menu state, and item activation for each pass. Capture the platform separately for desktop-style release behavior.
3. Long-press the surface for about 510 milliseconds and tap the backdrop in the same `agent-device batch` without settling between actions. Use a snapshot after those two actions to verify the popup is still open. Tap the backdrop again after the snapshot. Confirm the trace shows the first contact ended within 500 milliseconds of opening and only the later contact dismissed the popup. The explicit backdrop sits above the built-in backdrop and below the popup so its touch timestamps are visible in the trace.

The modal hides the screen log from accessibility while it is open. Read the recent events after closing and pair them with a screenshot or snapshot of the open popup.

## Recorded iOS replay

On iPhone 17e with iOS 27.2 and the public package built at `7f699bf`, a single outside tap dismissed Share and its parent in the contained, detached and multiple variants. Tapping File in each disabled variant left the popup closed. In the first-disabled modes a tap on Edit opened its menu. Tab traversal and screen-reader activation still need device coverage.

The first tap on **Outside field** in the triggerless case closed the popup with `outside-press` while **Before menu** retained focus. A second tap focused **Outside field**.

A repeat comparison used the same simulator, fixture, and tap at `(195, 318)` on untouched `7f699bf` and the public package built from `251d3b4`. Both opened the triggerless menu with **Before menu** focused. The untouched package recorded one `outside-press` close and retained **Before menu** focus until the second tap. The patched package focused **Outside field** at 2233 ms, recorded one `outside-press` close at 2234 ms, and kept **Outside field** focused through the second tap.

The ContextMenu opened during a long press. The first backdrop touch started 371 milliseconds after opening and ended 449 milliseconds after opening. The popup stayed open in the post-press snapshot. The later touch closed it with `outside-press`. Secondary clicks and Tab chords remain unverified.
