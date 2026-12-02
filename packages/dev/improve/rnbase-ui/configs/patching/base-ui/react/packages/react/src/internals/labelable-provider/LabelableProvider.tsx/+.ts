import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createPatchEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, importFrom, after, wrapProviderChild } = createPatchEdits(root, file);
    after(
      importFrom("./LabelableContext"),
      "\nimport { NativeLabelProvider } from './NativeLabelContext.native';",
    );
    wrapProviderChild("LabelableContext.Provider", "props.children", "NativeLabelProvider");
    return root.commitEdits(edits);
  },
});
