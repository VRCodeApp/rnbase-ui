import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, after, from } = createComboboxesEdits(root, file);
    after(
      from("../root/ComboboxRootContext"),
      `
import { activateNativeComboboxItem } from './nativeCombobox.native';`,
    );
    const handler = kind(
      "function_declaration",
      (node) => node.field("name").text() === "clickHighlightedItem",
      "highlighted item activation",
    );
    edits.push(
      handler
        .field("parameters")
        .replace("(store: ComboboxStore, activeIndex: number, event: React.KeyboardEvent)"),
    );
    edits.push(
      handler.field("body").replace(`{
  const listItem = store.context.listRef.current[activeIndex];
  if (listItem) {
    activateNativeComboboxItem(listItem, event);
  }
}`),
    );
    return root.commitEdits(edits);
  },
});
