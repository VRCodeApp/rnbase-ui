import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, after, from, pair, highlightReason } = createComboboxesEdits(root, file);
    highlightReason();
    after(
      from("react"),
      "\nimport { nativeComboboxBoundaryProps } from '../utils/nativeCombobox.native';",
    );
    after(
      pair("tabIndex", "-1"),
      ",\n        hidden: !visible,\n        ...nativeComboboxBoundaryProps(store)",
    );
    return root.commitEdits(edits);
  },
});
