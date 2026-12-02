import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom } = createCollectionsEdits(root, file);
    const anchor = importFrom("../../internals/useBaseUiId");
    edits.push(
      anchor.replace(
        `${anchor.text()}\nimport { useNativeCollapsibleTransition } from './useNativeCollapsibleTransition.native';`,
      ),
    );
    edits.push(
      one("useTransitionStatus(open, true, true)").replace("useNativeCollapsibleTransition(open)"),
    );
    return root.commitEdits(edits);
  },
});
