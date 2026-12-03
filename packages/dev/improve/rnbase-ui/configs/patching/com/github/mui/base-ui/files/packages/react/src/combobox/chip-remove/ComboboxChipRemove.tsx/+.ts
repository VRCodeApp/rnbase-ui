import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, highlightReason, pair, method, one, after } = createComboboxesEdits(root, file);
    highlightReason();
    edits.push(
      pair("tabIndex", "-1").replace(
        "...(readOnly && !disabled ? { focusable: true, tabIndex: undefined } : { tabIndex: -1 })",
      ),
    );
    const removeOnKeyDown = one(
      method("onKeyDown").findAll({ rule: { pattern: "const eventDetails = removeChip(event);" } }),
      "chip removal in the key handler",
    );
    // Keep the original key available to ancestors and suppress the button's extra activation.
    after(removeOnKeyDown, "\n            event.preventDefault();");
    return root.commitEdits(edits);
  },
});
