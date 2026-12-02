import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importFrom, after } = createMenusEdits(root, file);
    after(
      importFrom("@base-ui/utils/useMergedRefs"),
      "\nimport { useNativeFilteredMenuItemOrder } from './nativeFilteredMenuOrder.native';",
    );
    replace(
      "const ref = useMergedRefs(forwardedRef, item.ref);",
      "const orderRef = useNativeFilteredMenuItemOrder();\n  const ref = useMergedRefs(forwardedRef, item.ref, orderRef);",
    );
    return root.commitEdits(edits);
  },
});
