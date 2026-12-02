import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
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
