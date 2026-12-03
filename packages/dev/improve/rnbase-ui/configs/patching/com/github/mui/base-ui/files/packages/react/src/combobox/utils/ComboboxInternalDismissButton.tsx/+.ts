import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, one, removeImports } = createComboboxesEdits(root, file);
    removeImports("@base-ui/utils/visuallyHidden");
    const style = one(
      root.findAll({
        rule: {
          pattern: {
            context: "<button style={visuallyHiddenInput} />",
            selector: "jsx_attribute",
          },
        },
      }),
      "dismiss style",
    );
    edits.push(
      style.replace(
        "focusable={false} accessible style={{ position: 'absolute', width: 1, height: 1 }}",
      ),
    );
    return root.commitEdits(edits);
  },
});
