import { requireNode, definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, removeImports, after, method } =
      createMenusEdits(root, file);
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useNativeMenuDefaultInitialFocus } from '../utils/nativeMenuHardware.native';\nimport { hasNativeHardwareMenu } from '../../internals/NativeHardwareKeyScope.native';",
    );
    const manager = kind(
      "jsx_opening_element",
      (node) => node.field("name")?.text() === "FloatingFocusManager",
      "Menu FocusManager",
    );
    after(
      requireNode(manager.field("name"), "name"),
      `
      restoreOnUnmount={
        (parent.type === undefined && activeTriggerElement == null) ||
        (hasNativeHardwareMenu && Boolean(store.context.virtualFocusRef))
      }`,
    );
    replace(
      "finalFocus ?? dynamicReturnFocus ?? returnFocus",
      "finalFocus ?? (lastOpenChangeReason === REASONS.siblingOpen ? false : dynamicReturnFocus ?? returnFocus)",
    );
    after(
      find("const isContextMenu = parent.type === 'context-menu';"),
      `
  const secondaryContextPress = isContextMenu && (store.context.openEvent as MouseEvent | undefined)?.button === 2;
  const focusPopupOnPointerOpen = secondaryContextPress ||
    ((parent.type === undefined || parent.type === 'menubar') && openMethod === 'mouse');`,
    );
    replace(
      "initialFocusProp === undefined && listElement && parent.type !== 'menu'",
      "initialFocusProp === undefined && (listElement || focusPopupOnPointerOpen) && parent.type !== 'menu'",
    );
    replace(
      "return listElement;",
      "return store.select('listElement') ?? store.context.popupRef.current;",
    );
    const popupKeys = method("onKeyDown", "submenuRootContext?.onPopupKeyDown?.(event)");
    const startPos = popupKeys.range().start.index;
    edits.push({
      startPos,
      endPos: startPos,
      insertedText:
        "focusable: focusPopupOnPointerOpen && !listElement ? true : undefined,\n        ",
    });
    after(
      find("const listElement = store.useState('listElement');"),
      "\n  useNativeMenuDefaultInitialFocus(store, initialFocusProp === undefined || initialFocusProp === true);",
    );
    after(
      importFrom("../../internals/useRenderElement"),
      "\nimport { nativeListHost, useNativeListViewport } from '../../utils/popups/viewport/nativeListViewport.native';",
    );
    after(
      find("const listElement = store.useState('listElement');"),
      "\n  const viewport = useNativeListViewport(store, true);",
    );
    const render = find("useRenderElement('div', componentProps, $OPTIONS)");
    const tag = requireNode(render.field("arguments"), "arguments")
      .children()
      .find((node) => node.is("string"))!;
    edits.push(tag.replace("nativeListHost(style)"));
    replace(
      "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef]",
      "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef, viewport.ref]",
    );
    const hover = find("useHoverPopupInteraction(store, $$$ARGS);");
    edits.push(hover.replace(`const nativeHoverProps = ${hover.text()}`));
    const props = kind(
      "identifier",
      (node) => node.text() === "popupProps" && node.parent()?.is("array") === true,
      "popup render props",
    );
    edits.push(props.replace("viewport.props, popupProps, nativeHoverProps"));
    replace(
      "const activeTriggerId = store.useState('activeTriggerId');",
      "const activeTriggerId = store.useState('activeTriggerLabelId');",
    );
    replace(
      "resolvePopupLabel(componentProps, activeTriggerElement, activeTriggerId)",
      "resolvePopupLabel(componentProps, null, activeTriggerId)",
    );
    replace("getDisabledMountTransitionStyles(transitionStatus)", "undefined");
    removeImports("../../internals/getDisabledMountTransitionStyles");
    return root.commitEdits(edits);
  },
});
