import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createOverlaysEdits(root, file);
    replace("return fn;", "return Object.assign(fn, { cancel: timeout.clear });");
    return root.commitEdits(edits);
  },
});
