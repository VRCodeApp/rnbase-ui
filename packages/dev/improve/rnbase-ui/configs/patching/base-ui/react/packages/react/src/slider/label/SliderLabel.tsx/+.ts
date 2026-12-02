import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createRangesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createRangesEdits(root, file);
    replace(
      "function focusControl(event: React.MouseEvent, controlId: string | undefined) { $$$BODY }",
      "function focusControl() { if (state.values.length === 1) { thumbRefs.current[0]?.focus?.(); } }",
    );
    replace(
      "const { state, setLabelId, controlRef, rootLabelId } = useSliderRootContext();",
      "const { state, setLabelId, thumbRefs, rootLabelId } = useSliderRootContext();",
    );
    return root.commitEdits(edits);
  },
});
