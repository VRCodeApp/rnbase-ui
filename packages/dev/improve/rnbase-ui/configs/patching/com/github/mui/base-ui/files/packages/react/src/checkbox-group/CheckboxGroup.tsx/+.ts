import { definePatch } from "#patch";

import { createPatchEdits } from "#forms";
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
