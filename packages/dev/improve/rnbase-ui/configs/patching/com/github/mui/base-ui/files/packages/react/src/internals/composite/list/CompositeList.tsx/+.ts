import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createCollectionsEdits(root, file);
    edits.push(one("list.dirty").replace("list.dirty || list.hasNativeReorder()"));
    return root.commitEdits(edits);
  },
});
