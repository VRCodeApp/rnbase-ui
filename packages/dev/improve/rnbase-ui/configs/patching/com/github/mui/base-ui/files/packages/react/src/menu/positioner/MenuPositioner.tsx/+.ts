import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, replace, importFrom, removeImports, after, prop } = createMenusEdits(
      root,
      file,
    );
    removeImports("@base-ui/utils/inertValue");
    after(
      importFrom("./MenuPositionerContext"),
      "\nimport { nativeMenuOrigin } from '../utils/nativeMenuAnchor.native';\nimport { cancelNativeMenuHeldMouse, releaseNativeMenuHeldBackdrop, takeNativeMenuHeldRelease } from '../utils/useNativeMenuOpenMethod.native';\nimport { useNativeMenuSubmenuHoverBoundary } from '../utils/useNativeMenuHoverBoundary.native';",
    );
    replace(
      "let anchor = componentProps.anchor;",
      "let anchor = componentProps.anchor ?? (domReference == null && parent.type !== 'context-menu' ? nativeMenuOrigin : undefined);",
    );
    replace(
      "const menubarModal = parent.type === 'menubar' && parent.context.modal;",
      "const menubarModal = parent.type === 'menubar' && parent.context.modal && triggerElement != null;",
    );
    replace(
      "const shouldRenderBackdrop = mounted && parent.type !== 'menu' && ((parent.type !== 'menubar' && modal && lastOpenChangeReason !== REASONS.triggerHover) || (parent.type === 'menubar' && parent.context.modal));",
      "const shouldRenderBackdrop = mounted && parent.type !== 'menu' && (menubarModal || popupModal);",
    );
    after(
      prop("positionMethod", "contextMenuContext ? $FIXED : $PROP"),
      `,
      disableAnchorTracking: componentProps.disableAnchorTracking ??
        (anchor === nativeMenuOrigin || (contextMenu && anchor === contextMenuContext?.anchor))`,
    );
    after(
      kind(
        "lexical_declaration",
        (node) =>
          node.children().some(
            (child) =>
              child.is("variable_declarator") &&
              child.field("value")?.matches({
                rule: { pattern: "usePopupPositioner(store, componentProps, $OPTIONS)" },
              }),
          ),
        "Menu positioner state",
      ),
      `
  useNativeMenuSubmenuHoverBoundary(
    store, parent.type === 'menu' ? parent.store : undefined, triggerElement, open, lastOpenChangeReason,
  );`,
    );
    const inert = kind(
      "jsx_attribute",
      (node) =>
        node
          .children()
          .some((child) => child.is("property_identifier") && child.text() === "inert"),
      "backdrop inert attribute",
    );
    edits.push(
      inert.replace(`hidden={!open}
          onPointerUp={(event) => releaseNativeMenuHeldBackdrop(store, event)}
          onPointerCancel={(event) => cancelNativeMenuHeldMouse(store, event.nativeEvent)}`),
    );
    const positionerProps = root
      .find({
        rule: { pattern: "usePopupPositioner(store, componentProps, $OPTIONS)" },
      })
      ?.field("arguments")
      ?.children()
      .find((child) => child.text() === "componentProps");
    if (!positionerProps) {
      throw new Error(`Native Menu positioner pointer patch drift in ${file}`);
    }
    edits.push(
      positionerProps.replace(`{
    ...componentProps,
    onPointerUp(event) {
      componentProps.onPointerUp?.(event);
      takeNativeMenuHeldRelease(store, event.nativeEvent);
    },
    onPointerCancel(event) {
      componentProps.onPointerCancel?.(event);
      cancelNativeMenuHeldMouse(store, event.nativeEvent);
    },
  }`),
    );
    return root.commitEdits(edits);
  },
});
