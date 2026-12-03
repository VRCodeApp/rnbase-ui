import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, after, removeProperty, from, removeImports, method, pair } =
      createComboboxesEdits(root, file);
    removeImports(
      "@base-ui/utils/owner",
      "@base-ui/utils/shadowDom",
      "../../utils/getPseudoElementBounds",
    );
    after(
      from("react"),
      `
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useNativeLabelAction } from '../../internals/labelable-provider/NativeLabelContext.native';
import { NativePortalDestinationContext } from '../../utils/popups/portal/NativePortalHost.native';
import { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';
import { beginNativeComboboxOpeningDrag, clearNativeComboboxOpeningDrag, nativeComboboxBoundaryProps, nativeComboboxContains, nativeComboboxKeyEvent, releaseNativeComboboxDragTrigger, suppressNativeComboboxDragPress, useNativeComboboxTouchScrollLock } from '../utils/nativeCombobox.native';`,
    );
    replace(
      "const listElement = store.useState('listElement');",
      "const listId = store.useState('listId');",
    );
    replace("ariaControls = listElement?.id;", "ariaControls = listId;");
    after(
      find("const id = inputInsidePopup ? (idProp ?? rootId) : idProp;"),
      `
  const nativeDestination = React.useContext(NativePortalDestinationContext);
  const triggerLabel = store.useState('nativeLabel');
  const inputElement = store.useState('inputElement');
  const touchScrollLockProps = useNativeComboboxTouchScrollLock(store, 'trigger');
  const focusTrigger = useStableCallback(() => focusNativeOverlayTarget(triggerRef.current));
  const fieldLabel = useNativeLabelAction(id, inputInsidePopup && !disabled, focusTrigger);`,
    );
    after(
      pair("aria-labelledby", "ariaLabelledBy"),
      `,
        ...nativeComboboxBoundaryProps(store),
        ...touchScrollLockProps,
        'aria-label': inputInsidePopup ? fieldLabel ?? triggerLabel : undefined,
        'aria-hidden': open && inputElement != null && !inputInsidePopup ? true : undefined`,
    );
    replace("const currentPointerTypeRef = React.useRef<PointerEvent['pointerType']>('');");
    replace("function trackPointerType(event: React.PointerEvent) { $$$BODY }");
    for (const key of ["onPointerDown", "onPointerEnter"]) {
      removeProperty(pair(key, "trackPointerType"));
    }
    replace(
      "contains(positionerElement, event.relatedTarget)",
      "nativeComboboxContains(positionerElement, event.relatedTarget)",
    );
    edits.push(
      method("onMouseDown").replace(`onPointerDown(event) {
          if (disabled || !beginNativeComboboxOpeningDrag(store, event, inputInsidePopup ? nativeDestination : null)) return;
          store.context.forceMount();
          if (!inputInsidePopup) store.context.inputRef.current?.focus();
          const details = createChangeEventDetails(REASONS.triggerPress, event.nativeEvent, event.currentTarget);
          store.setOpen(true, details);
          if (details.isCanceled) clearNativeComboboxOpeningDrag(store);
        },
        onPointerUp(event) {
          releaseNativeComboboxDragTrigger(store, event);
        },
        onPointerCancel(event) {
          releaseNativeComboboxDragTrigger(store, event, true);
        },
        onClick(event) {
          if (suppressNativeComboboxDragPress(store, event)) {
            event.preventBaseUIHandler();
            return;
          }
          if (!disabled) {
            store.context.forceMount();
            if (!inputInsidePopup) {
              store.context.inputRef.current?.focus();
            }
          }
        }`),
    );
    edits.push(pair("enabled", "!comboboxDisabled").field("value").replace("!disabled"));
    // The trigger owns its opening drag and consumes the matching activation.
    edits.push(pair("event", "'mousedown'").field("value").replace("'click'"));
    after(
      pair("stickIfOpen", "false"),
      ",\n    singleAnchor: true,\n    triggerElementRef: triggerRef",
    );
    after(
      method("onKeyDown").field("body").children()[0],
      "\n          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);",
    );
    return root.commitEdits(edits);
  },
});
