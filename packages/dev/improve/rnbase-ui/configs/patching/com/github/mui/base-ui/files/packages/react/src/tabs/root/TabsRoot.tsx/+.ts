import { definePatch } from "#patch";

import { createCollectionsEdits } from "#collections";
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
