import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createRangesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createRangesEdits(root, file);
    edits.push(
      requireNode(
        one("useRenderElement('span', componentProps, $OPTIONS)").field("arguments"),
        "arguments",
      )
        .children()
        .find((node) => node.is("string"))!
        .replace("'div'"),
    );
    return root.commitEdits(edits);
  },
});
