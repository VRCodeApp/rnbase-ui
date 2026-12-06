import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, findKind, removeImport, addAfter, callOptions, importFrom } =
      createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/useRenderElement"),
      `\nimport { PATIENT_CLICK_THRESHOLD } from '../../internals/constants';
import { NativeHardwarePopupTrigger } from '../../internals/NativeHardwareKeyScope.native';
import { REASONS } from '../../internals/reasons';
import { useNativePortalTouchScrollLock } from '../../utils/popups/portal/NativePortalHost.native';
import { createNullPopoverStore } from '../store/PopoverStore';

const inactiveTouchStore = createNullPopoverStore();`,
    );
    addAfter(
      one("const popupId = store.useState('triggerPopupId', thisTriggerId);"),
      `
  const touchStore = isOpenedByThisTrigger ? store : inactiveTouchStore;
  const modal = touchStore.useState('modal');
  const openMethod = touchStore.useState('openMethod');
  const openReason = touchStore.useState('openChangeReason');
  const activeTrigger = touchStore.useState('activeTriggerElement');
  const positioner = touchStore.useState('positionerElement');
  const touchScrollLockProps = useNativePortalTouchScrollLock(
    store,
    isOpenedByThisTrigger && modal === true &&
      openMethod === 'touch' && openReason !== REASONS.triggerHover,
    activeTrigger,
    positioner,
  );`,
    );
    addAfter(
      findKind(
        "identifier",
        (node) => node.text() === "getButtonProps" && node.parent()?.is("array") === true,
        "rendered trigger button props",
      ),
      ", touchScrollLockProps",
    );
    addAfter(
      importFrom("../../utils/popups/interactions/useHoverTriggerInteraction"),
      `
import type { PopoverStore } from '../store/PopoverStore';

export const nativePopoverHoverPresses = new WeakMap<PopoverStore, WeakSet<Event>>();`,
    );
    const hoverProps = one("const hoverProps = useHoverTriggerInteraction($$$ARGS);");
    addAfter(
      hoverProps,
      `
    const triggerHoverProps = hoverProps && {
      ...hoverProps,
      onPointerLeave(event: React.PointerEvent<HTMLElement>) {
        const openEvent = store.context.openEvent;
        if (openEvent && nativePopoverHoverPresses.get(store)?.has(openEvent) &&
            store.select('anchorElement') === triggerElementRef.current) {
          return;
        }
        hoverProps.onPointerLeave(event);
      },
    };`,
    );
    const hoverArgument = findKind(
      "identifier",
      (node) => node.text() === "hoverProps" && node.parent()?.is("array") === true,
      "rendered trigger hover props",
    );
    edits.push(hoverArgument.replace("triggerHoverProps"));
    addAfter(
      callOptions("hoverProps")
        .children()
        .find((node) => node.is("{"))!,
      `\n    closeOnHoverOnly: true,
    immediateHandoff: true,
    reopenWhileEnding: true,
    onHoverReenter() {
      store.context.stickIfOpen = true;
      store.context.stickIfOpenTimeout.start(PATIENT_CLICK_THRESHOLD, () => {
        store.context.stickIfOpen = false;
      });
    },`,
    );
    replace(
      "useClick(store, { stickIfOpen: getStickIfOpen })",
      "useClick(store, { stickIfOpen: getStickIfOpen, triggerElementRef, focusTriggerOnMouseDown: true })",
    );
    replace(
      "useButton({ disabled, native: nativeButton })",
      "useButton({ disabled, native: nativeButton, androidStockSpaceClick: 'non-composite' })",
    );
    const openMethod = one("useOpenMethodTriggerProps(() => store.select('open'), $SET_METHOD)");
    addAfter(openMethod.getMatch("SET_METHOD")!, ", true, true, true");
    removeImport("../../utils/popups/useTriggerFocusGuards");
    removeImport("../../utils/popups/focus/FocusGuard");
    replace("const hasFocusGuards = store.useState('hasTriggerFocusGuards', thisTriggerId);", "");
    replace(
      "const { handlePreFocusGuardFocus, handleFocusTargetFocus } = useTriggerFocusGuards($$$ARGS);",
      "",
    );
    replace("if (hasFocusGuards) { $$$BODY }", "");
    replace(
      "return keyedElement;",
      `return <NativeHardwarePopupTrigger active={isOpenedByThisTrigger && !disabled} excludeFromTab={elementProps.tabIndex === -1} targetRef={triggerElementRef}>
    {keyedElement}
  </NativeHardwarePopupTrigger>;`,
    );
    return root.commitEdits(edits);
  },
});
