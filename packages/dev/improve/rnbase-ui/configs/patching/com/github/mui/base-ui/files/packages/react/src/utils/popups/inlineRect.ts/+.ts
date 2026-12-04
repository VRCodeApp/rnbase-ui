import { createOverlaysEdits } from "#overlays";
import { definePatch } from "#patch";

export default definePatch({
  native: (root, file) => {
    const { edits, findKind, findOne } = createOverlaysEdits(root, file);
    for (const name of ["findLineIndex", "getLineRects", "getInlineReferenceRect"]) {
      const declaration = findKind(
        "function_declaration",
        (node) => node.field("name")?.text() === name,
        name,
      );
      const start = declaration.range().start.index;
      edits.push({ startPos: start, endPos: start, insertedText: "export " });
      if (name === "getInlineReferenceRect") {
        const coords = findOne(
          declaration.findAll({ rule: { kind: "type_identifier", regex: "^InlineRectCoords$" } }),
          "line selection coordinates",
        );
        edits.push(coords.replace('Pick<InlineRectCoords, "x" | "y" | "lineIndex">'));
      }
    }
    return root.commitEdits(edits);
  },
});
