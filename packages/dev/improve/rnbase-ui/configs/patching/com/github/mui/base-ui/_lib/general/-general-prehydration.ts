import { requireNode } from "#patch";
import { definePatch } from "#patch";
export default definePatch({
  native(root) {
    const declaration = root.find({
      rule: { kind: "variable_declarator", has: { field: "name", pattern: "script" } },
    });
    if (!declaration) throw new Error("Missing prehydration script export");
    return root.commitEdits([requireNode(declaration.field("value"), "value").replace('""')]);
  },
});
