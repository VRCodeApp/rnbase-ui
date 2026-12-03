import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native: (root, file) => {
    const { edits, findKind } = createOverlaysEdits(root, file);
    for (const name of ["findLineIndex", "getInlineReferenceRect"]) {
      const declaration = findKind(
        "function_declaration",
        (node) => node.field("name")?.text() === name,
        name,
      );
      edits.push(declaration.replace("export " + declaration.text()));
    }
    return root.commitEdits(edits);
  },
});
