import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, importFrom, addAfter, pair } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/constants"),
      "\nimport { mergeProps } from '../../merge-props';",
    );
    edits.push(
      pair("props", "elementProps").replace(
        "props: mergeProps(elementProps, { onLayout: positioning.onLayout, collapsable: false, pointerEvents: (options.inert ?? !open) ? 'none' : 'box-none' })",
      ),
    );
    return root.commitEdits(edits);
  },
});
