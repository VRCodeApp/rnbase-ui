# Remaining Dialog and Popover assertions

This inventory uses Base UI revision `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. It records the three unported Dialog declarations and 32 unported Popover declarations after this focus pass. Counts refer to the original parameter rows.

## Dialog

- `src/dialog/root/DialogRoot.test.tsx:50` · `<Dialog.Root /> › ignores a native click whose pointerdown opened the dialog` · 1 row
  - The original requires a Blink-generated click retargeted after pointer-down opens a modal. The iPhone tap replay did not dispatch the DOM pointer-down or document click sequence. Probe a native mouse press that moves the owning surface during pointer-down.
- `src/dialog/root/DialogRoot.test.tsx:687` · `<Dialog.Root /> › when using $name › outside press event with backdrops › closes when the outside press targets the document` · 3 rows
  - The original dispatches a pressless click directly to Document while the modal backdrop exists. Native has an owning backdrop and a hosted touch route. A backdrop tap on the iPhone verifies outside dismissal and leaves this document-target predicate unresolved.
- `src/dialog/root/DialogRoot.test.tsx:2125` · `<Dialog.Root /> › keeps focus trapped when dialog content contains a non-scrollable scroll area` · 1 row
  - Probe Tab and Shift+Tab with a hardware keyboard around a non-scrollable RN ScrollArea in a native modal. The iPhone automation can tap and type but supplied no physical Tab sequence.

## Popover

- `src/popover/popup/PopoverPopup.test.tsx:111` · `<Popover.Popup /> › focuses the popup when the active element becomes display:none` · 1 row
  - The active field becomes display:none while its Fabric host stays mounted. The new removal repair checks actual host detachment. A native hide experiment needs to distinguish loss of eligibility, blur delivery, and the popup focus request.
- `src/popover/root/PopoverRoot.detached-triggers.test.tsx:468` · `<Popover.Root /> › dismisses a keyboard-reopened popup on a virtual outside click after a touch session` · 1 row
  - Keyboard-reopen followed by a pressless outside activation needs a physical Enter/Escape and virtual activation sequence. The new touch identity check covers an older touch crossing an opening cycle without supplying that virtual activation path.
- `src/popover/root/PopoverRoot.detached-triggers.test.tsx:816` · `<Popover.Root /> › multiple detached triggers › does not restore the trigger-change instant after a reopen on the same trigger` · 1 row
  - The assertion waits for an in-flight 500 ms positioner-switch animation to finish after a 400 ms exit is interrupted. Native Popup onEnter does not observe the positioner animation lifecycle.
- `src/popover/root/PopoverRoot.detached-triggers.test.tsx:846` · `<Popover.Root /> › multiple detached triggers › does not apply the trigger-change instant to a prop-driven close after a switch` · 1 row
  - The controlled trigger switch and closing prop change bypass action callbacks. Verify a real native ending frame while its application-controlled positioning animation is pending.
- `src/popover/root/PopoverRoot.detached-triggers.test.tsx:973` · `<Popover.Root /> › multiple detached triggers › does not restore the trigger-change instant when a controlled close commits late` · 1 row
  - The original requires trigger-change to return during a 400 ms close delay and disappear again during every later exit frame. An explicit native positioner completion transport remains needed.
- `src/popover/root/PopoverRoot.detached-triggers.test.tsx:1110` · `<Popover.Root /> › multiple detached triggers › does not restore the trigger-change instant after a hover close has started` · 1 row
  - The original holds the exit while an earlier positioner animation actually finishes. Native needs the positioner completion signal to test the stale callback.
- `src/popover/root/PopoverRoot.detached-triggers.test.tsx:1137` · `<Popover.Root /> › multiple detached triggers › renders focus guards around the active detached trigger and reports it on close` · 1 row
  - The original counts DOM focus guards around the active detached trigger and checks that trigger in close details. Native guard order requires a hardware traversal trace.
- `src/popover/root/PopoverRoot.test.tsx:44` · `<Popover.Root /> › closing before the popup attaches › waits for the closing animation once the popup attaches` · 1 row
  - A popup that attaches after closing needs an exit animation registration associated with the actual later host. Native onEnter and the event-driven exit action cover already mounted popup entry and exit.
- `src/popover/root/PopoverRoot.test.tsx:192` · `<Popover.Root /> › hover intent across opens › closes a later hover open on leave after a press inside an earlier one` · 1 row
  - Check a mouse press inside the first hover-open, expiry after leaving the trigger, Escape, and leave on the second hover-open. The iPhone tap driver did not deliver a pointer-down event for this gesture class.
- `src/popover/root/PopoverRoot.test.tsx:553` · `<Popover.Root /> › when using $name › controlled open › cleans up the safe polygon handler after a hover-opened popup becomes click-sticky` · 3 rows
  - The original checks the exact document mousemove listener is removed after a sticky click. Native uses Fabric input and a hover-close timer. A mouse replay must traverse the original gap before and after the sticky click.
- `src/popover/root/PopoverRoot.test.tsx:731` · `<Popover.Root /> › when using $name › nested menu interactions › keeps the popover content tabbable after closing a nested menu with $name using a shared container` · 6 rows
  - In each shared-container arrangement, close the nested Menu by both input methods and traverse to the Popover control with physical Tab. The device Menu tap replay tested Dialog source return and leaves this traversal unobserved.
- `src/popover/root/PopoverRoot.test.tsx:1058` · `<Popover.Root /> › when using $name › focus management › restores temporarily disabled focus before focusing a reopened keepMounted popover` · 3 rows
  - Capture native focus eligibility through keepMounted hide, reopen, and the resulting focus acquisition. The current kept-mounted animation fixture checks host identity and lifecycle without native Tab eligibility.
- `src/popover/root/PopoverRoot.test.tsx:1162` · `<Popover.Root /> › when using $name › focus management › with the popup following immediately the only trigger › moves focus to the element following the trigger, excluding the popup, when tabbing forward from the open popup` · 3 rows
  - Probe forward Tab from the popup to the control following the trigger while the popup appears immediately after the trigger.
- `src/popover/root/PopoverRoot.test.tsx:1187` · `<Popover.Root /> › when using $name › focus management › with the popup following immediately the only trigger › closes a nested combobox popup when tabbing out of the popover` · 3 rows
  - Probe forward Tab out of the parent Popover and check the nested Combobox closes and the outside control owns focus.
- `src/popover/root/PopoverRoot.test.tsx:1238` · `<Popover.Root /> › when using $name › focus management › with the popup following immediately the only trigger › closes a nested combobox popup when tabbing backward to the trigger` · 3 rows
  - Probe Shift+Tab from the nested Combobox to the parent trigger and verify nested popup closure.
- `src/popover/root/PopoverRoot.test.tsx:1287` · `<Popover.Root /> › when using $name › focus management › with the popup following immediately the only trigger › moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward` · 3 rows
  - Probe Shift+Tab back to the single trigger followed by Tab into the popup with the adjacent placement.
- `src/popover/root/PopoverRoot.test.tsx:1325` · `<Popover.Root /> › when using $name › focus management › with focusable elements between the trigger and the popup › closes and moves focus before the trigger when tabbing backward from the focused trigger` · 3 rows
  - With controls between trigger and popup, probe Shift+Tab from the focused trigger and verify both popup closure and the preceding focus target.
- `src/popover/root/PopoverRoot.test.tsx:1351` · `<Popover.Root /> › when using $name › focus management › with focusable elements between the trigger and the popup › moves focus to the element following the trigger when tabbing forward from the open popup` · 3 rows
  - With intervening controls, probe forward Tab from the popup to the element immediately after the trigger.
- `src/popover/root/PopoverRoot.test.tsx:1378` · `<Popover.Root /> › when using $name › focus management › with focusable elements between the trigger and the popup › moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward` · 3 rows
  - With intervening controls, probe Shift+Tab back to the trigger and Tab back into the popup.
- `src/popover/root/PopoverRoot.test.tsx:1416` · `<Popover.Root /> › when using $name › focus management › with focusable elements between the trigger and the popup › moves focus to the element preceding the trigger when tabbing backward from the trigger while open` · 3 rows
  - With intervening controls, probe Shift+Tab from the trigger and identify the preceding focus target without skipping the two original placement conditions.
- `src/popover/root/PopoverRoot.test.tsx:1458` · `<Popover.Root /> › when using $name › focus management › with the popup preceding immediately the only trigger › moves focus to the element following the trigger, excluding the popup, when tabbing forward from the open popup` · 3 rows
  - With the popup immediately before its trigger in declaration order, probe forward Tab to the element after the trigger.
- `src/popover/root/PopoverRoot.test.tsx:1484` · `<Popover.Root /> › when using $name › focus management › with the popup preceding immediately the only trigger › moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward` · 3 rows
  - With the popup before its trigger, probe Shift+Tab back to the trigger and Tab forward into the popup.
- `src/popover/root/PopoverRoot.test.tsx:1647` · `<Popover.Root /> › when using $name › non-modal focus transitions › closes as soon as focus leaves the popup on pointer down outside` · 3 rows
  - The original requires closure as focus leaves on outside pointer-down. iPhone events show touch end, then inside blur, outside focus, and outside-press closure. Mouse timing remains unresolved in all three arrangements.
- `src/popover/root/PopoverRoot.test.tsx:1680` · `<Popover.Root /> › when using $name › non-modal focus transitions › moves focus to the next element when tabbing out of a nested menu inside the popover` · 3 rows
  - Probe native Tab leaving a nested Menu inside a nonmodal Popover and capture both dismissals and the next focusable host.
- `src/popover/root/PopoverRoot.test.tsx:1734` · `<Popover.Root /> › when using $name › non-modal focus transitions › during the exit animation › moves focus to the element following the trigger when tabbing forward from the trigger` · 3 rows
  - Probe forward Tab from the trigger while an actual retained native exit is running. Capture the native focus destination and the popup's retained phase.
- `src/popover/root/PopoverRoot.test.tsx:1800` · `<Popover.Root /> › when using $name › non-modal focus transitions › with no other tabbable element on the page › does not loop focus between guards when tabbing out of the popup` · 3 rows
  - With no other eligible control, probe Tab out of the nonmodal popup and detect any native traversal loop.
- `src/popover/root/PopoverRoot.test.tsx:1823` · `<Popover.Root /> › when using $name › non-modal focus transitions › with no other tabbable element on the page › does not loop focus between guards when shift-tabbing out of the trigger` · 3 rows
  - With no other eligible control, probe Shift+Tab from the nonmodal trigger and detect any native traversal loop.
- `src/popover/root/PopoverRoot.test.tsx:2399` · `` <Popover.Root /> › when using $name › prop: modal › should only render focus guards inside the popup when `true` `` · 3 rows
  - The original inspects browser focus guard nodes. Native hosted accessibility isolation has coverage with a Close part. Physical keyboard traversal across this boundary remains unobserved.
- `src/popover/root/PopoverRoot.test.tsx:2428` · ``<Popover.Root /> › when using $name › prop: modal › should keep trigger focus guards when `true` without a close part`` · 3 rows
  - The original inspects trigger-side browser guards without a Close part. Hosted native accessibility has a no-Close control, while physical key order at the trigger remains unobserved.
- `src/popover/root/PopoverRoot.test.tsx:3478` · `<Popover.Root /> › nested popups from other families › currently closes the popover along with a hover-opened preview card inside it on Escape from the popover` · 1 row
  - The existing native replay closes the hover PreviewCard and leaves the parent Popover open after Escape. The original pins both closing together. This is an observed behavioral difference.
- `src/popover/trigger/PopoverTrigger.test.tsx:460` · `<Popover.Trigger /> › opened by hover › tabs $direction from the trigger in native order` · 2 rows
  - Probe both hardware Tab directions from a hover-open trigger and check its open state and neighboring native focus.
- `src/popover/trigger/PopoverTrigger.test.tsx:474` · `<Popover.Trigger /> › opened by hover › tabs $result` · 2 rows
  - Probe hardware Tab with both original tab-index values and verify focus skips the untabbable trigger while the hover popup stays open.

## Newly exercised removal cases

- `src/dialog/root/DialogRoot.test.tsx:1185` · `<Dialog.Root /> › when using $name › pointerdown removal › moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses` · 3 partial rows
  - The three native trigger arrangements reproduce removal during pointer down, the popup focus request, and the first outside press. The iPhone 17e Dialog run reproduces the sequence on touch start and records the popup focus request before dismissal. UIKit focus on the fallback View remains unobserved.
- `src/popover/root/PopoverRoot.test.tsx:1853` · `<Popover.Root /> › when using $name › pointerdown removal › moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses` · 3 partial rows
  - The three native trigger arrangements reproduce removal during pointer down, the popup focus request, and the first outside press. The iPhone 17e Dialog run reproduces the sequence on touch start and records the popup focus request before dismissal. UIKit focus on the fallback View remains unobserved.
