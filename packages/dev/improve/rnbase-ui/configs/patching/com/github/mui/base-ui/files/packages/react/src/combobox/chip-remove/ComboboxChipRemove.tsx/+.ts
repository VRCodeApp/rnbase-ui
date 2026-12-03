import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, highlightReason, pair } = createComboboxesEdits(root, file);
    highlightReason();
    edits.push(
      pair("tabIndex", "-1").replace(
        "...(readOnly && !disabled ? { focusable: true, tabIndex: undefined } : { tabIndex: -1 })",
      ),
    );
    return root.commitEdits(edits);
  },
});
