import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, after } = createSelectsEdits(root, file);
    after(
      from("react"),
      "\nimport { useNativeSelectFilterItemOrder } from '../utils/nativeSelect.native';\nimport { useNativeFilterItemNameRef } from '../../filter-dropdown/item/nativeFilterItemName.native';",
    );
    replace(
      "const ref = useMergedRefs(forwardedRef, filterRef);",
      `const orderRef = useNativeSelectFilterItemOrder();
  const nameRef = useNativeFilterItemNameRef(props);
  const ref = useMergedRefs(forwardedRef, filterRef, orderRef, nameRef);`,
    );
    return root.commitEdits(edits);
  },
});
