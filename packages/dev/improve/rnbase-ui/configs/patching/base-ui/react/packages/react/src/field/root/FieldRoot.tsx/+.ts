import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createPatchEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, importFrom, after, matching } = createPatchEdits(root, file);
    after(
      importFrom("../../internals/form-context/FormContext"),
      "\nimport { NativeFieldFormProvider } from '../../internals/form-context/NativeFieldFormProvider.native';",
    );
    const inner = matching("<FieldRootInner {...componentProps} ref={forwardedRef} />");
    edits.push(inner.replace(`<NativeFieldFormProvider>${inner.text()}</NativeFieldFormProvider>`));
    return root.commitEdits(edits);
  },
});
