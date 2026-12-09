import { definePatch } from "#patch";

import { addNativePopupEnter, addNativePopupRemovalFocus, createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const overlay = createOverlaysEdits(root, file);
    const { edits, one, replace, findKind, importFrom, addAfter, pair } = overlay;
    addNativePopupEnter(overlay);
    addNativePopupRemovalFocus(overlay, "useDialogRootContext");
    const focusManager = findKind(
      "jsx_opening_element",
      (node) => node.field("name")?.text() === "FloatingFocusManager",
      "Dialog focus manager",
    );
    addAfter(
      focusManager.field("name")!,
      " restoreItemTrigger defaultDialogPopup={defaultDialogPopup} menuModalFocusFallback={menuModalFocusFallback} selectInitiallyOpenFocus={focusProgrammaticModal || focusProgrammaticAlert || (initialFocus === undefined && modal === 'trap-focus' && store.initiallyOpenTrap)} initialFocusCandidates={focusCandidates} initialFocusViaScope={focusProgrammaticAlert ? true : (focusProgrammaticModal || (Platform.OS === 'android' && modal === true && openMethod === null && initialFocus !== undefined)) ? 'descendant' : false}",
    );
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useRenderedId } from '../../internals/resolveRenderedId';",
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
    addAfter(
      importFrom("../../utils/popups/focus/FloatingFocusManager"),
      `
import { Platform } from 'react-native';
import type { NativeOverlayFocus } from '../../utils/popups/focus/FloatingFocusManager.native';
import { NativeInitialFocusContext, registerNativeInitialFocusPopup, type NativeFocusTarget } from '../../utils/popups/focus/NativeOverlayFocusContext.native';`,
    );
    addAfter(
      one(
        "const resolvedInitialFocus = initialFocus === undefined ? createDefaultInitialFocus(store.context.popupRef) : initialFocus;",
      ),
      `
  const [focusCandidates] = React.useState(() => new Set<NativeFocusTarget>());
  const defaultProgrammaticFocus =
    Platform.OS === 'android' && initialFocus === undefined && openMethod === null;
  const focusProgrammaticAlert = defaultProgrammaticFocus && role === 'alertdialog';
  const focusProgrammaticModal = defaultProgrammaticFocus && modal === true;
  const stockPopup = render === undefined && elementProps.tabIndex === undefined &&
    (elementProps as { focusable?: boolean }).focusable === undefined;
  const defaultDialogPopup = stockPopup && initialFocus === undefined;
  const menuModalFocusFallback = modal === true && stockPopup
      ? initialFocus === undefined ? 'implicit' : 'resolved'
      : undefined;`,
    );
    const managerElement = findKind(
      "jsx_element",
      (node) => node.text().startsWith("<FloatingFocusManager"),
      "dialog focus manager",
    );
    const start = managerElement.range().start.index;
    edits.push({
      startPos: start,
      endPos: start,
      insertedText: "<NativeInitialFocusContext.Provider value={focusCandidates}>",
    });
    addAfter(managerElement, "</NativeInitialFocusContext.Provider>");
    for (const prop of ["initialFocus", "finalFocus"]) {
      const typedProp = findKind(
        "property_signature",
        (node) => node.field("name")?.text() === prop,
        prop,
      );
      edits.push(typedProp.replace(prop + "?: NativeOverlayFocus | undefined"));
    }
    const nestedOpen = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "nestedDialogOpen",
      "nestedDialogOpen",
    );
    edits.push(
      nestedOpen.replace(
        "nestedDialogOpen: boolean;\n  /** The number of open dialogs nested within this popup. */\n  nestedOpenDialogCount: number",
      ),
    );
    addAfter(
      findKind(
        "shorthand_property_identifier",
        (node) => node.text() === "nestedDialogOpen",
        "nestedDialogOpen state",
      ),
      ",\n    nestedOpenDialogCount",
    );

    addAfter(
      one("const titleElementId = store.useState('titleElementId');"),
      `
  const nativeTitle = store.useState('nativeTitle');
  const nativeDescription = store.useState('nativeDescription');
  const labelledBy = Object.hasOwn(elementProps, 'aria-labelledby')
    ? elementProps['aria-labelledby']
    : titleElementId;
  const describedBy = Object.hasOwn(elementProps, 'aria-describedby')
    ? elementProps['aria-describedby']
    : descriptionElementId;`,
    );
    edits.push(
      pair("aria-describedby", "descriptionElementId").replace(
        `'aria-describedby': descriptionElementId,
        // iOS does not resolve the ID references. Label the container while leaving its children
        // individually accessible.
        accessibilityLabel: nativeTitle?.id === labelledBy ? nativeTitle?.text : undefined,
        accessibilityHint: nativeDescription?.id === describedBy ? nativeDescription?.text : undefined`,
      ),
    );
    return root.commitEdits(edits);
  },
});
