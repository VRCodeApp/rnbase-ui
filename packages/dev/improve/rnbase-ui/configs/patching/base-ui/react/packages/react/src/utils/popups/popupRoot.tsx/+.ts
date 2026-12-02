import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, findKind, importFrom, addAfter } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("@base-ui/utils/useIsoLayoutEffect"),
      "\nimport { useNativeOverlayFocusOwner } from './focus/NativeOverlayFocusContext.native';",
    );
    const sync = findKind(
      "function_declaration",
      (node) => node.field("name")?.text() === "usePopupRootSync",
      "usePopupRootSync function",
    );
    const start = requireNode(sync.field("body"), "body").range().start.index + 1;
    edits.push({
      startPos: start,
      endPos: start,
      insertedText: "\n  useNativeOverlayFocusOwner(store, open);",
    });
    return root.commitEdits(edits);
  },
});
