import { definePatch } from "#patch";

import { createComboboxesEdits } from "#rules/comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, after, from, removeImports, method } = createComboboxesEdits(root, file);
    if (file.startsWith("combobox/input-group/")) {
      removeImports("@base-ui/utils/shadowDom");
    }
    after(
      from("react"),
      "\nimport { nativeComboboxBoundaryProps } from '../utils/nativeCombobox.native';",
    );
    const target = method("onMouseDown");
    edits.push(
      target.replace(`...nativeComboboxBoundaryProps(store),
        onClick(event) {
          handleInputPress(event, store, store.state.disabled);
        }`),
    );
    return root.commitEdits(edits);
  },
});
