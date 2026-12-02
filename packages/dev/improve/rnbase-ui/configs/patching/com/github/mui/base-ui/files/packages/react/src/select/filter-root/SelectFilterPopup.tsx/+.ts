import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createSelectsEdits(root, file);
    replace(
      "const triggerElement = store.useState('triggerElement');",
      "const triggerId = store.useState('triggerId');",
    );
    replace("triggerElement?.id", "triggerId");
    return root.commitEdits(edits);
  },
});
