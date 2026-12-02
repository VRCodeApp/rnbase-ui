import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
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
