import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, after, find, from, removeImports, method } = createComboboxesEdits(root, file);
    if (file.startsWith("combobox/input-group/")) {
      removeImports("@base-ui/utils/shadowDom");
    }
    after(
      from("react"),
      "\nimport { nativeComboboxBoundaryProps } from '../utils/nativeCombobox.native';",
    );
    const target = method("onMouseDown");
    if (file.startsWith("combobox/chips/")) {
      after(
        find("const hasSelectionChips = store.useState('hasSelectionChips');"),
        "\n  const openMethodProps = store.useState('triggerProps', true);",
      );
      after(target.parent()!, ",\n      openMethodProps");
    }
    edits.push(
      target.replace(`...nativeComboboxBoundaryProps(store),
        onClick(event) {
          handleInputPress(event, store, store.state.disabled);
        }`),
    );
    return root.commitEdits(edits);
  },
});
