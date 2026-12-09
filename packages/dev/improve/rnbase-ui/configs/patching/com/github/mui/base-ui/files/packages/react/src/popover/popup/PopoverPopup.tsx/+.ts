import type { Edit } from "#patch";
import type { Node } from "#patch";
import { definePatch } from "#patch";

import { addNativePopupEnter, addNativePopupRemovalFocus, createOverlaysEdits } from "#overlays";
function patchPopoverKeyboardFocus(root: Node, file: string, edits: Edit[]) {
  function requireOne(matches: Node[], description: string) {
    const [match, duplicate] = matches;
    if (!match || duplicate) {
      throw new Error(`Popover keyboard focus patch drift in ${file}: expected one ${description}`);
    }
    return match;
  }

  function insert(position: number, insertedText: string) {
    edits.push({ startPos: position, endPos: position, insertedText });
  }

  if (file === "popover/popup/PopoverPopup.tsx") {
    const interaction = requireOne(
      root.findAll({
        rule: {
          pattern: {
            context: "<FloatingFocusManager openInteractionType={openMethod} />",
            selector: "jsx_attribute",
            strictness: "cst",
          },
        },
      }),
      "Popover focus manager interaction prop",
    );
    if (
      !interaction
        .parent()
        ?.children()
        .some((node) => node.text().startsWith("prioritizeKeyboardInitialFocus="))
    ) {
      insert(
        interaction.range().end.index,
        "\n      prioritizeKeyboardInitialFocus={openReason === REASONS.triggerPress && openMethod === 'keyboard'}",
      );
    }
    return;
  }
}
export default definePatch({
  shared(root, file, context) {
    patchPopoverKeyboardFocus(root, file, context.edits);
  },
  native: (root, file) => {
    const overlay = createOverlaysEdits(root, file);
    const { edits, one, replace, findKind, importFrom, removeImport, addAfter, pair } = overlay;
    addNativePopupEnter(overlay);
    addNativePopupRemovalFocus(overlay, "usePopoverRootContext");
    addAfter(
      importFrom("../../utils/popups/focus/FloatingFocusManager"),
      `
import { Platform } from 'react-native';
import { NativePopupTabContext, nativeHardwareMenuTag } from '../../internals/NativeHardwareKeyScope.native';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { getNativeFocusTarget, NativeInitialFocusContext, NativeOverlayFocusContext, registerNativeInitialFocusPopup, type NativeFocusTarget } from '../../utils/popups/focus/NativeOverlayFocusContext.native';
import { dismissNativeKeyboardEscape, getNativeDismissalStore, nativeOverlayDescendantContains, nativeOverlayOwnsStore } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { PreviewCardStore } from '../../preview-card/store/PreviewCardStore';
import { isNativePopupTriggerHost } from '../../rn-host.native';
import { nativeHoverClose, nativeHoverOpenEvents } from '../../utils/popups/interactions/useHoverTriggerInteraction.native';
import { nativePopoverHoverPresses } from '../trigger/PopoverTrigger';
import { nativeInitiallyOpenPopovers } from '../root/PopoverRoot';
import { NativePortalDestinationContext, nativePortalContains } from '../../utils/popups/portal/NativePortalHost.native';`,
    );
    addAfter(
      one("const disabled = store.useState('disabled');"),
      `
  const destination = React.useContext(NativePortalDestinationContext);
  const focusScope = React.useContext(NativeOverlayFocusContext);
  const focusedWithin = React.useRef(false);
  React.useLayoutEffect(() => {
    focusedWithin.current = false;
    if (Platform.OS !== 'android' || !destination || !open || disabled ||
        (modal !== false && hasClosePart) ||
        openReason === REASONS.triggerHover) {
      return undefined;
    }
    const isActiveTrigger = (target: NativeFocusTarget | null) =>
      target != null && nativePortalContains(store.select('activeTriggerElement'), target);
    let focusedTrigger = isActiveTrigger(focusScope?.current.focused ?? null);
    let triggerDeparture: object | undefined;
    const unsubscribeFocus = destination.subscribeToAcceptedFocus((event, owner) => {
      const target = getNativeFocusTarget(event.target);
      // Only the immediately following accepted focus can leave the open trigger.
      triggerDeparture = focusedTrigger ? event : undefined;
      focusedTrigger = isActiveTrigger(target);
      if (target && (nativeOverlayOwnsStore(store, owner) ||
          nativeOverlayDescendantContains(store, (host) => nativePortalContains(host, target)))) {
        focusedWithin.current = true;
      }
    });
    const unsubscribeUnderlay = destination.subscribeToUnderlayFocus((event) => {
      const target = getNativeFocusTarget(event.target);
      if (!target || !store.select('open')) {
        return;
      }
      // Backward traversal can move onto the trigger before leaving the owner.
      const onTrigger = store.context.triggerElements.hasMatchingElement(
        (trigger) => nativePortalContains(trigger, target),
      );
      // Focus can leave the open trigger before anyone has focused the popup.
      if ((focusedWithin.current || triggerDeparture === event) && !onTrigger) {
        focusedWithin.current = false;
        store.setOpen(
          false,
          createChangeEventDetails(REASONS.focusOut, event.nativeEvent as unknown as FocusEvent),
        );
      }
    });
    return () => {
      unsubscribeFocus();
      unsubscribeUnderlay();
    };
  }, [destination, disabled, focusScope, hasClosePart, modal, open, openReason, store]);`,
    );
    addAfter(pair("role", "'dialog'"), ",\n        onFocus() { focusedWithin.current = true; }");
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useRenderedId } from '../../internals/resolveRenderedId';",
    );
    addAfter(
      importFrom("../../internals/composite/composite"),
      "\nimport { CompositeRootContext } from '../../internals/composite/root/CompositeRootContext';",
    );
    replace(
      "<ClosePartContext.Provider value={closePartContext}>{element}</ClosePartContext.Provider>",
      `<ClosePartContext.Provider value={closePartContext}>
        {insideToolbar ? (
          // A native Button can relay navigation directly through context before bubbling.
          <CompositeRootContext.Provider value={undefined}>{element}</CompositeRootContext.Provider>
        ) : element}
      </ClosePartContext.Provider>`,
    );
    addAfter(
      one("const defaultPopupId = store.useState('defaultPopupId');"),
      `
  const setRenderedPopupId = store.useStateSetter('renderedPopupId');
  const [id, registerIdRef] = useRenderedId({ id: idProp, render }, defaultPopupId, setRenderedPopupId);`,
    );
    edits.push(pair("id", "idProp ?? defaultPopupId").replace("id"));
    replace(
      "[forwardedRef, store.context.popupRef, setPopupElement]",
      "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef, registerNativeInitialFocusPopup]",
    );
    const key = file.startsWith("dialog/") ? "titleElementId" : "titleId";
    edits.push(
      pair("aria-labelledby", key).replace(
        "'aria-modal': open && focusManagerModal && openReason !== REASONS.triggerHover, 'aria-labelledby': " +
          key,
      ),
    );
    addAfter(
      importFrom("../../utils/popups/focus/FloatingFocusManager"),
      "\nimport type { NativeOverlayFocus } from '../../utils/popups/focus/FloatingFocusManager.native';",
    );
    for (const prop of ["initialFocus", "finalFocus"]) {
      const typedProp = findKind(
        "property_signature",
        (node) => node.field("name")?.text() === prop,
        prop,
      );
      edits.push(typedProp.replace(prop + "?: NativeOverlayFocus | undefined"));
    }

    removeImport("@floating-ui/utils/dom");
    const focusManager = findKind(
      "jsx_opening_element",
      (node) => node.field("name")?.text() === "FloatingFocusManager",
      "Popover focus manager",
    );
    addAfter(
      focusManager.field("name")!,
      ` restorePreviousTrigger restoreProgrammaticKeyboardClose={modal === false} restoreEscapeReference hiddenFocusPopup={popupElement} selectInitiallyOpenFocus={initialFocus === undefined && programmaticFocus} initialFocusCandidates={focusCandidates}
      initialFocusViaScope={keyboardPopupFocus ? 'popover' : nativeToolbar ? 'descendant' : undefined}
      focusPopupWithoutTabStop={modal === false && initialFocus === undefined}
      retainedEscapeStore={modal === false && finalFocus === undefined ? store : undefined}`,
    );
    addAfter(
      one(
        "const resolvedInitialFocus = initialFocus === undefined ? createDefaultInitialFocus(store.context.popupRef) : initialFocus;",
      ),
      `
  // A controlled reopen can start after the last trigger has lost Window focus.
  const programmaticFocus = nativeInitiallyOpenPopovers.has(store) ||
    (Platform.OS === 'android' && modal === false ? 'after-trigger' : false);
  const defaultKeyboardFocus = initialFocus === undefined && openMethod === 'keyboard';
  // The portal can render outside the Toolbar context. Follow the active trigger's native host.
  let nativeToolbar = defaultKeyboardFocus ? activeTriggerElement?.parentElement : null;
  while (nativeToolbar && nativeToolbar.tagName !== 'RN:RnbaseToolbarFocus') {
    nativeToolbar = nativeToolbar.parentElement;
  }
  // An empty Toolbar popup keeps keyboard ownership on its composite trigger.
  const keyboardPopupFocus = Platform.OS === 'android' && !nativeToolbar && defaultKeyboardFocus &&
    modal === false && elementProps.tabIndex == null;
  const [focusCandidates] = React.useState(() => new Set<NativeFocusTarget>());
  const popupElement = store.useState('popupElement');
  const tabBoundary = React.useContext(NativePopupTabContext);
  const controlled = store.state.openProp !== undefined;
  const focusEmptyPopup = keyboardPopupFocus || (modal === false && initialFocus === false && elementProps.tabIndex == null);
  const pendingTabReturn = React.useRef<(() => void) | null>(null);
  React.useLayoutEffect(() => {
    function finishIfClosed() {
      if (store.select('open')) return;
      const finish = pendingTabReturn.current;
      pendingTabReturn.current = null;
      if (store.select('openChangeReason') === REASONS.focusOut) finish?.();
    }
    finishIfClosed();
    return finishIfClosed;
  }, [open, store]);
  React.useLayoutEffect(() => {
    if (!tabBoundary || !open || disabled || openReason === REASONS.triggerHover ||
        (modal !== false && hasClosePart)) return undefined;
    const popupTag = nativeHardwareMenuTag(popupElement);
    const triggerTag = nativeHardwareMenuTag(activeTriggerElement);
    if (popupTag == null || triggerTag == null) return undefined;

    return tabBoundary.register({
      popupTag,
      triggerTag,
      backwardOnly: false,
      focusEmptyPopup,
      resolveCommittedOrder: modal === false && controlled,
      onTab(event, moveFocus, controlledExit) {
        const owner = getNativeDismissalStore();
        if (pendingTabReturn.current || !store.select('open') || (owner && owner !== store)) return;
        const details = createChangeEventDetails(REASONS.focusOut, event as KeyboardEvent);
        const interactions = focusScope?.current.interactions;
        store.setOpen(false, details);
        if (details.isCanceled) return;
        if (controlledExit) {
          requestAnimationFrame(() => {
            if (!store.select('open')) moveFocus();
          });
          return;
        }
        if (finalFocus !== undefined) return;

        function finishClose() {
          queueMicrotask(() => {
            if (!store.select('open') && focusScope?.current.interactions === interactions) moveFocus();
          });
        }

        // An accepted controlled close may wait for the next open prop.
        if (store.select('open')) pendingTabReturn.current = finishClose;
        else finishClose();
      },
    });
  }, [activeTriggerElement, controlled, disabled, finalFocus, focusEmptyPopup, focusScope, hasClosePart, modal, open, openReason, popupElement, store, tabBoundary]);
`,
    );
    const managerElement = findKind(
      "jsx_element",
      (node) => node.text().startsWith("<FloatingFocusManager"),
      "Popover focus manager element",
    );
    const managerStart = managerElement.range().start.index;
    edits.push({
      startPos: managerStart,
      endPos: managerStart,
      insertedText: "<NativeInitialFocusContext.Provider value={focusCandidates}>",
    });
    addAfter(managerElement, "</NativeInitialFocusContext.Provider>");
    addAfter(
      focusManager.field("name")!,
      " preserveFocusOnFocusOut={Platform.OS === 'android' && (modal === false || finalFocus === undefined)}",
    );
    replace(
      "isHTMLElement(activeTriggerElement) ? activeTriggerElement : undefined",
      "activeTriggerElement ?? undefined",
    );

    const hover = one("useHoverPopupInteraction(store, $$$ARGS);");
    edits.push(hover.replace("const nativeHoverProps = " + hover.text()));
    addAfter(
      hover,
      `
  const nativeHoverInteractions = nativeHoverProps && {
    ...nativeHoverProps,
    onPointerLeave(event: React.PointerEvent<HTMLElement>) {
      const openEvent = store.context.openEvent;
      if (!openEvent || !nativePopoverHoverPresses.get(store)?.has(openEvent)) {
        nativeHoverProps.onPointerLeave(event);
      }
    },
  };
  const nativePopupProps = {
    ...popupProps,
    onPointerDownCapture(event: React.PointerEvent<HTMLElement>) {
      const openEvent = store.context.openEvent;
      if (!openEvent || !nativeHoverOpenEvents.has(openEvent)) return;
      if (isNativePopupTriggerHost(event.target)) {
        nativePopoverHoverPresses.set(store, new WeakSet([openEvent]));
        nativeHoverClose.get(store)?.();
      } else {
        nativePopoverHoverPresses.delete(store);
      }
    },
    onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      if ((event.key ?? event.nativeEvent.key) === 'Escape') {
        const layer = getNativeDismissalStore();
        const popup = store.context.popupRef.current;
        const target = event.target as Node;
        // An unfocused, hover-opened PreviewCard should not take Escape from
        // the enclosing Popover. A key from its own trigger or portal still
        // goes to the PreviewCard.
        if (layer instanceof PreviewCardStore && layer.state.openChangeReason === REASONS.triggerHover) {
          const anchor = layer.select('activeTriggerElement');
          if (anchor && popup?.contains?.(anchor) && popup.contains(target) &&
              target !== anchor && !anchor.contains?.(target)) {
            dismissNativeKeyboardEscape(event, store);
            return;
          }
        }
      }
      popupProps.onKeyDown?.(event);
    },
  };`,
    );
    const popupProps = findKind(
      "identifier",
      (node) => (node.text() === "popupProps" && node.parent()?.is("array")) ?? false,
      "rendered popup props",
    );
    edits.push(popupProps.replace("nativePopupProps, nativeHoverInteractions"));
    return root.commitEdits(edits);
  },
});
