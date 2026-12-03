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
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { getNativeFocusTarget } from '../../utils/popups/focus/NativeOverlayFocusContext.native';
import { NativePortalDestinationContext } from '../../utils/popups/portal/NativePortalHost.native';`,
    );
    addAfter(
      one("const disabled = store.useState('disabled');"),
      `
  const destination = React.useContext(NativePortalDestinationContext);
  const focusedWithin = React.useRef(false);
  React.useLayoutEffect(() => {
    focusedWithin.current = false;
    if (Platform.OS !== 'android' || !destination || !open || disabled || modal !== false ||
        openReason === REASONS.triggerHover) {
      return undefined;
    }
    return destination.subscribeToUnderlayFocus((event) => {
      const target = getNativeFocusTarget(event.target) as unknown as Element | null;
      if (!target || !store.select('open')) {
        return;
      }
      // Backward traversal can move onto the trigger before leaving the owner.
      const onTrigger = store.context.triggerElements.hasMatchingElement(
        (trigger) => trigger === target || trigger.contains?.(target),
      );
      if (focusedWithin.current && !onTrigger) {
        focusedWithin.current = false;
        store.setOpen(
          false,
          createChangeEventDetails(REASONS.focusOut, event.nativeEvent as unknown as FocusEvent),
        );
      }
    });
  }, [destination, disabled, modal, open, openReason, store]);`,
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
      "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef]",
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
    addAfter(focusManager.field("name")!, " restorePreviousTrigger");
    addAfter(
      focusManager.field("name")!,
      " preserveFocusOnFocusOut={Platform.OS === 'android' && finalFocus === undefined}",
    );
    replace(
      "isHTMLElement(activeTriggerElement) ? activeTriggerElement : undefined",
      "activeTriggerElement ?? undefined",
    );

    const hover = one("useHoverPopupInteraction(store, $$$ARGS);");
    edits.push(hover.replace("const nativeHoverProps = " + hover.text()));
    const popupProps = findKind(
      "identifier",
      (node) => (node.text() === "popupProps" && node.parent()?.is("array")) ?? false,
      "rendered popup props",
    );
    edits.push(popupProps.replace("popupProps, nativeHoverProps"));
    return root.commitEdits(edits);
  },
});
