import { definePatch } from "#patch";
import { createOverlaysEdits } from "#overlays";

export default definePatch({
  native(root, file) {
    const { edits, replace } = createOverlaysEdits(root, file);
    replace(
      "usePopupPositioner(store, componentProps, { forwardedRef, keepMounted })",
      "usePopupPositioner(store, componentProps, { forwardedRef, keepMounted, allowUnanchored: true })",
    );
    return root.commitEdits(edits);
  },
});
