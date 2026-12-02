import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createOverlaysEdits(root, file);
    replace("useClick(store)", "useClick(store, { triggerElementRef })");
    return root.commitEdits(edits);
  },
});
