import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";

export default definePatch({
  native(root, file) {
    const { after, from, replace, edits } = createComboboxesEdits(root, file);
    after(
      from("./GroupCollectionContext"),
      '\nimport { useNativeComboboxCollectionOrder } from "../utils/nativeCombobox.native";',
    );
    replace(
      "return <React.Fragment>{itemsToRender.map(children)}</React.Fragment>;",
      `const orderedItems = useNativeComboboxCollectionOrder(itemsToRender.map(children));
  return <React.Fragment>{orderedItems}</React.Fragment>;`,
    );
    return root.commitEdits(edits);
  },
});
