import { definePatch } from "#patch";
import { createPatchEdits } from "#forms";

export default definePatch({
  native(root, file) {
    const { after, edits, importFrom, one } = createPatchEdits(root, file);
    const keepMounted = one(
      root
        .findAll<"property_signature">({ rule: { kind: "property_signature" } })
        .filter((node) => node.field("name")?.text() === "keepMounted"),
      "keepMounted property",
    );
    after(
      importFrom("../../internals/types"),
      "\nimport type { NativeAnimation } from '../../internals/useNativeAnimation.native';",
    );
    after(
      keepMounted,
      `;
  /**
   * Runs while the scroll arrow exits. Call complete when the animation finishes.
   * Return a cleanup to stop the animation if the arrow shows again or unmounts.
   */
  onExit?: NativeAnimation | undefined`,
    );
    return root.commitEdits(edits);
  },
});
