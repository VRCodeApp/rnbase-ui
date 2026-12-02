import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createRangesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop } = createRangesEdits(root, file);
    replace(
      "const { computeThumbPosition } = useScrollAreaViewportContext();",
      "useScrollAreaViewportContext();",
    );
    replace(
      "const { hasMeasuredScrollbar, viewportState } = useScrollAreaRootContext();",
      "const { state: viewportState } = useScrollAreaRootContext();",
    );
    replace("const computeOnInitialResizeRef = React.useRef(hasMeasuredScrollbar);");
    replace("useIsoLayoutEffect(() => { $$$BODY }, [computeThumbPosition]);");
    prop("minWidth", "minWidth: '100%'");
    return root.commitEdits(edits);
  },
});
