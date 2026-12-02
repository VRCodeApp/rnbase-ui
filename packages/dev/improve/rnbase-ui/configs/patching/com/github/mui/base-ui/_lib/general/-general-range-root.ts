import { definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, prop, nativeRenderProps } = createRangesEdits(root, file);
    nativeRenderProps("View");
    prop("role", (property) => property + ", accessible: true");
    prop("children", "children");
    return root.commitEdits(edits);
  },
});
