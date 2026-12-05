import { definePatch } from "#patch";

export default definePatch({
  native(root) {
    const roots = root.findAll({
      rule: {
        kind: "jsx_self_closing_element",
        has: { field: "name", pattern: "CompositeRoot" },
      },
    });
    if (roots.length !== 1) throw new Error("Expected ToggleGroup's CompositeRoot");
    const position = roots[0].field("name")!.range().end.index;
    return root.commitEdits([
      {
        startPos: position,
        endPos: position,
        insertedText: " nativeEndpointKeys nativeRovingTabs nativeCaptureAllArrows",
      },
    ]);
  },
});
