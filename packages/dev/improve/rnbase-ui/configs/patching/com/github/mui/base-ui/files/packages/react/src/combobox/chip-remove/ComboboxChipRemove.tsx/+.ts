import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, highlightReason } = createComboboxesEdits(root, file);
    highlightReason();
    return root.commitEdits(edits);
  },
});
