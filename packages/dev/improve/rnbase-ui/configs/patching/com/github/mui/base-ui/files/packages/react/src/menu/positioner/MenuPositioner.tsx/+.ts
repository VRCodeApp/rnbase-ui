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
      "\nimport { nativeMenuOrigin } from '../utils/nativeMenuAnchor.native';",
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
    const inert = kind(
      "jsx_attribute",
      (node) =>
        node
          .children()
          .some((child) => child.is("property_identifier") && child.text() === "inert"),
      "backdrop inert attribute",
    );
    edits.push(inert.replace("hidden={!open}"));
    return root.commitEdits(edits);
  },
});
