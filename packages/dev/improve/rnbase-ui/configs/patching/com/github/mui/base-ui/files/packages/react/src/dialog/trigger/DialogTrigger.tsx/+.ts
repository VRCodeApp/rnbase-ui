import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createOverlaysEdits(root, file);
    replace(
      "useClick(store)",
      "useClick(store, { triggerElementRef, focusTriggerOnMouseDown: true })",
    );
    replace(
      "useOpenMethodTriggerProps(() => store.select('open'), ($METHOD) => { $$$BODY })",
      `useOpenMethodTriggerProps(() => store.select('open'), (interactionType) => {
        store.set('openMethod', interactionType);
      }, true, true)`,
    );
    return root.commitEdits(edits);
  },
});
