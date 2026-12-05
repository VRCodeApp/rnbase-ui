import { requireNode, definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, findKind, importFrom, addAfter, replace } = createOverlaysEdits(root, file);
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
    const resetSignatures = root
      .findAll({ rule: { kind: "method_signature" } })
      .filter((node) => node.field("name")?.text() === "resetOnUnmount");
    if (resetSignatures.length !== 2)
      throw new Error("Expected both popup Root reset signatures in " + file);
    for (const reset of resetSignatures) {
      edits.push(
        requireNode(reset.field("parameters"), "reset parameters").replace("(mounted?: boolean)"),
      );
    }
    replace(
      "store.resetOnUnmount();",
      `// The Root commits mounted with its transition state after the completion callback.
      // Keep the current host until a same-batch reopen or a committed unmount settles.
      store.resetOnUnmount(store.state.mounted);`,
    );
    return root.commitEdits(edits);
  },
});
