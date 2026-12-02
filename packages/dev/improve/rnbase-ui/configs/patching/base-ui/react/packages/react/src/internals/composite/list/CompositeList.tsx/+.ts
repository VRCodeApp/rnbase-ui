import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createCollectionsEdits(root, file);
    edits.push(one("list.dirty").replace("list.dirty || list.hasNativeReorder()"));
    return root.commitEdits(edits);
  },
});
