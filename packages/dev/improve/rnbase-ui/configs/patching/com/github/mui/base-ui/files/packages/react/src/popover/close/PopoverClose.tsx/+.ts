import { definePatch } from "#patch";
import { createOverlaysEdits } from "#overlays";

export default definePatch({
  native(root, file) {
    const { edits, addAfter, importFrom, one, findKind } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useNativePopupClosePressProps } from '../../utils/popups/interactions/nativePopupItemMetadata.native';",
    );
    addAfter(
      one("const store = usePopoverRootContext();"),
      "\n  const closePressProps = useNativePopupClosePressProps();",
    );
    const elementProps = findKind(
      "identifier",
      (node) => node.text() === "elementProps" && node.parent()?.is("array") === true,
      "close button props",
    );
    edits.push(elementProps.replace("closePressProps, elementProps"));
    return root.commitEdits(edits);
  },
});
