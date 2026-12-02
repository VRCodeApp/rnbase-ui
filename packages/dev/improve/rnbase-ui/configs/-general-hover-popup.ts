import { definePatch } from "#patch";

import { createOverlaysEdits } from "#rules/overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, findKind } = createOverlaysEdits(root, file);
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
