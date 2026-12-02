import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, after } = createComboboxesEdits(root, file);
    const handler = find(
      "function handleValueChange(nextValue: string, eventDetails: AutocompleteRoot.ChangeEventDetails) { $$$BODY }",
    );
    const body = handler.field("body");
    const callback = find("onValueChange?.(nextValue, eventDetails);");
    edits.push(callback.replace(""));
    after(
      body!.children()[0],
      `
    onValueChange?.(nextValue, eventDetails);
    if (eventDetails.isCanceled) {
      return;
    }`,
    );
    return root.commitEdits(edits);
  },
});
