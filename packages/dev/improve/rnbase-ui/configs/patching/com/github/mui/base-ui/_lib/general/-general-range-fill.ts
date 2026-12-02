import { definePatch } from "#patch";

import { createRangesEdits } from "#ranges";
export default definePatch({
  native: (root, file) => {
    const { edits, prop } = createRangesEdits(root, file);
    prop("insetInlineStart", "start: 0");
    prop("height", "height: '100%'");
    return root.commitEdits(edits);
  },
});
