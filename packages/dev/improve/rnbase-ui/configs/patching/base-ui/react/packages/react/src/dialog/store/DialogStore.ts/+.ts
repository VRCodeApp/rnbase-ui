import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, findKind, importFrom, addAfter, pair } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("../root/DialogRoot"),
      "\nimport type { NativeDialogLabel } from '../utils/useNativeDialogLabel.native';",
    );
    const titleId = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "titleElementId",
      "dialog title ID state",
    );
    addAfter(
      titleId,
      ";\n  nativeTitle: NativeDialogLabel | undefined;\n  nativeDescription: NativeDialogLabel | undefined",
    );
    edits.push(
      pair("titleElementId", "undefined").replace(
        "titleElementId: undefined,\n    nativeTitle: undefined,\n    nativeDescription: undefined",
      ),
      pair("titleElementId", "(state: State<unknown>) => state.titleElementId").replace(
        "titleElementId: (state: State<unknown>) => state.titleElementId,\n" +
          "  nativeTitle: (state: State<unknown>) => state.nativeTitle,\n" +
          "  nativeDescription: (state: State<unknown>) => state.nativeDescription",
      ),
    );
    return root.commitEdits(edits);
  },
});
