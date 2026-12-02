import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, after } = createSelectsEdits(root, file);
    after(
      from("react"),
      "\nimport { useNativeSelectFilterItemOrder } from '../utils/nativeSelect.native';",
    );
    replace(
      "const ref = useMergedRefs(forwardedRef, filterRef);",
      `const orderRef = useNativeSelectFilterItemOrder();
  const ref = useMergedRefs(forwardedRef, filterRef, orderRef);`,
    );
    return root.commitEdits(edits);
  },
});
