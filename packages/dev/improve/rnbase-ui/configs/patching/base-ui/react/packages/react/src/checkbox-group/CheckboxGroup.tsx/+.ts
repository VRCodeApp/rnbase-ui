import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createPatchEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, importFrom, valueOf } = createPatchEdits(root, file);
    const originalImport = importFrom("../field/root/useFieldValidation");
    edits.push(
      originalImport.replace(
        "import { getNativeCheckedValues } from '../field/root/useFieldValidation.native';",
      ),
    );
    edits.push(
      valueOf("getFormValue", "useStableCallback").replace(`useStableCallback(() => {
    if (!elementRef.current) return value;
    const checkedValues = getNativeCheckedValues(validation);
    return checkedValues ? value.filter((item) => checkedValues.has(item)) : value;
  })`),
    );
    return root.commitEdits(edits);
  },
});
