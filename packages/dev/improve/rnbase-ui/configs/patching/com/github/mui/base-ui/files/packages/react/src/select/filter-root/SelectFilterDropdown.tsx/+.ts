import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createSelectsEdits(root, file);
    replace("const triggerElement = store.useState('triggerElement');");
    replace(
      "store.useSyncedValue('navigateFromSelected', value === '' && !queryChanged);",
      "store.useSyncedValue('navigateFromSelected', value === '' && (!mounted || !queryChanged));",
    );
    replace(
      "const triggerId = triggerElement ? triggerElement.id || null : id;",
      "const triggerId = store.useState('triggerId') ?? id;",
    );
    return root.commitEdits(edits);
  },
});
