import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createRangesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop } = createRangesEdits(root, file);
    replace(
      "const { cornerRef, cornerSize, hiddenState } = useScrollAreaRootContext();",
      "const { cornerSize, state } = useScrollAreaRootContext();",
    );
    replace("[forwardedRef, cornerRef]", "forwardedRef");
    replace("hiddenState.corner", "state.cornerHidden");
    prop("insetInlineEnd", "end: 0");
    return root.commitEdits(edits);
  },
});
