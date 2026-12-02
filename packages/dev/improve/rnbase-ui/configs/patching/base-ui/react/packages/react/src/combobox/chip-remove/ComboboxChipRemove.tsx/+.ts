import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, highlightReason } = createComboboxesEdits(root, file);
    highlightReason();
    return root.commitEdits(edits);
  },
});
