import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createOverlaysEdits(root, file);
    replace("useClick(store)", "useClick(store, { triggerElementRef })");
    return root.commitEdits(edits);
  },
});
