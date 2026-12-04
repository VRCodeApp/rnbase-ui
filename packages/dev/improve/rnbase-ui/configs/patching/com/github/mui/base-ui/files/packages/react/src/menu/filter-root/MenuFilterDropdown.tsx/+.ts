import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, after, method } = createMenusEdits(root, file);
    after(
      importFrom("../root/MenuRootContext"),
      "\nimport { normalizeMenuKeyEvent } from '../item/useNativeMenuItemProps.native';",
    );
    after(
      importFrom("../root/MenuRootContext"),
      `
import { Platform } from 'react-native';
import { relayNativeFilterTyping } from '../../internals/NativeHardwareKeyScope.native';
import { getNativeFocusTarget, getPreviousNativeOverlayFocus, useNativeOverlayFocusOwner } from '../../utils/popups/focus/NativeOverlayFocusContext.native';
import { NativePortalDestinationContext } from '../../utils/popups/portal/NativePortalHost.native';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';`,
    );
    after(
      find("const disabled = store.useState('disabled');"),
      `
  useNativeOverlayFocusOwner(store, open);
  const destination = React.useContext(NativePortalDestinationContext);
  const parent = store.useState('parent');
  React.useLayoutEffect(() => {
    // Android MenuRoot handles accepted focus for enabled menus outside ContextMenu.
    const rootHandlesFocus = Platform.OS === 'android' && !disabled && parent.type !== 'context-menu';
    if (!open || !destination || parent.type === 'menu' || rootHandlesFocus) {
      return undefined;
    }
    return destination.subscribeToUnderlayFocus((event) => {
      const previous = getPreviousNativeOverlayFocus(event) as unknown as HTMLElement | undefined;
      const target = getNativeFocusTarget(event.target) as unknown as HTMLElement | null;
      if (!previous || !target || !store.select('open')) {
        return;
      }
      const isTrigger = store.context.triggerElements.hasMatchingElement(
        (trigger) => trigger === target || trigger.contains?.(target),
      );
      const popup = store.context.popupRef.current;
      const descendants = store.select('popupTree').descendants(store.select('popupNodeId'));
      const ownsFocus = (element: HTMLElement) =>
        popup === element || popup?.contains?.(element) || descendants.some(({ context }) => {
          const positioner = context?.elements.floating;
          return positioner === element || positioner?.contains?.(element);
        });
      if (!isTrigger && ownsFocus(previous) && !ownsFocus(target)) {
        store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent as unknown as FocusEvent));
      }
    });
  }, [destination, disabled, open, parent.type, store]);`,
    );
    replace("const activeTriggerElement = store.useState('activeTriggerElement');");
    replace(
      "const activeTriggerId = store.useState('activeTriggerId');",
      "const activeTriggerId = store.useState('activeTriggerLabelId');",
    );
    replace("useFilterTriggerProps(value !== '')", "useFilterTriggerProps(value)");
    replace("useMenuFilterKeyDown(hasValue)", "useMenuFilterKeyDown(value)");
    const triggerProps = kind(
      "function_declaration",
      (node) => node.field("name").text() === "useFilterTriggerProps",
      "filter trigger handler",
    );
    edits.push(triggerProps.field("parameters").replace("(value: string)"));
    replace(
      "const triggerId = activeTriggerElement ? activeTriggerElement.id || null : activeTriggerId;",
      "const triggerId = activeTriggerId;",
    );
    const keyDown = method("onKeyDown", "const focusOwner = $VALUE;");
    replace(
      "if (isTypingKey(event)) { focusOwner.focus({ preventScroll: true }); }",
      "if (isTypingKey(event)) { relayNativeFilterTyping(event, focusOwner); }",
    );
    after(
      keyDown
        .field("body")
        .children()
        .find((node) => node.is("{"))!,
      "\n        event = normalizeMenuKeyEvent(event);",
    );
    return root.commitEdits(edits);
  },
});
