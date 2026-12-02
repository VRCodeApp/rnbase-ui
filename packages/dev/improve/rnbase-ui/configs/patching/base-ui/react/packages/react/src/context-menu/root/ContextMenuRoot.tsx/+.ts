import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importFrom, after } = createMenusEdits(root, file);
    after(
      importFrom("./ContextMenuRootContext"),
      "\nimport { nativeMenuOrigin } from '../../menu/utils/nativeMenuAnchor.native';",
    );
    replace(
      "React.useState<ContextMenuRootContext['anchor']>($ANCHOR)",
      "React.useState<ContextMenuRootContext['anchor']>(nativeMenuOrigin)",
    );
    return root.commitEdits(edits);
  },
});
