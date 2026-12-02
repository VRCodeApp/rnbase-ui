import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createCollectionsEdits(root, file);
    for (const name of ["old", "new"]) {
      edits.push(
        one(`${name}Tab.getBoundingClientRect()[positionProp]`).replace(
          `${name}Tab.getBoundingClientRect?.()[positionProp] ?? tabMap.get(${name}Tab)!.index`,
        ),
      );
    }
    return root.commitEdits(edits);
  },
});
