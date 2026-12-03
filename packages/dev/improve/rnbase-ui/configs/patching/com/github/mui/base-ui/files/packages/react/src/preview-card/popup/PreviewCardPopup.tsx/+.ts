import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native: (root, file) => {
    const { edits, importFrom, replace } = createOverlaysEdits(root, file);
    edits.push(
      importFrom("../../utils/popups/interactions/useHoverPopupInteraction").replace(
        "import { useNativePreviewCardPopupHover } from '../utils/useNativePreviewCardPopupHover.native';",
      ),
    );
    replace(
      "useHoverPopupInteraction(store, { closeDelay })",
      "useNativePreviewCardPopupHover(store, closeDelay)",
    );
    return root.commitEdits(edits);
  },
});
