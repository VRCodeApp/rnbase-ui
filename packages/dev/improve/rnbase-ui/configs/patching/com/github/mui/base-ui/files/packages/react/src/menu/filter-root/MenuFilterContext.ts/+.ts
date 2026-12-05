import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importFrom, after } = createMenusEdits(root, file);
    after(
      importFrom("@base-ui/utils/useMergedRefs"),
      "\nimport { useNativeFilteredMenuItemOrder } from './nativeFilteredMenuOrder.native';\nimport { useNativeFilterItemNameRef } from '../../filter-dropdown/item/nativeFilterItemName.native';",
    );
    replace(
      "const ref = useMergedRefs(forwardedRef, item.ref);",
      "const orderRef = useNativeFilteredMenuItemOrder();\n  const nameRef = useNativeFilterItemNameRef(props, impl != null);\n  const ref = useMergedRefs(forwardedRef, item.ref, orderRef, nameRef);",
    );
    return root.commitEdits(edits);
  },
});
