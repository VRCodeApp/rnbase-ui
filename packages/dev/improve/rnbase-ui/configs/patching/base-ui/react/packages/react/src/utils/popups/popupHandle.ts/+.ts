import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, findKind, addParameter } = createOverlaysEdits(root, file);
    addParameter(
      findKind(
        "method_signature",
        (node) => node.field("name")?.text() === "setOpen",
        "handle store setOpen signature",
      ),
      "registeredTriggerId?: string",
    );
    // During root attachment the handle can resolve the element in another store's registry.
    // Carry that registry's ID into the open request because native refs don't expose a DOM id.
    replace(
      "attachedStore.setOpen(true, createChangeEventDetails(REASONS.imperativeAction, undefined, triggerElement))",
      `attachedStore.setOpen(
        true,
        createChangeEventDetails(REASONS.imperativeAction, undefined, triggerElement),
        triggerElement ? triggerId ?? undefined : undefined,
      )`,
    );
    return root.commitEdits(edits);
  },
});
