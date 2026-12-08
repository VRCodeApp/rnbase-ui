import { definePatch } from "#patch";
import { createMenusEdits } from "#menus";

export default definePatch({
  native: (root, file) => {
    const { edits, after, find, importFrom, replace } = createMenusEdits(root, file);
    after(
      importFrom("react"),
      "\nimport { Platform } from 'react-native';\nimport { useMergedRefs } from '@base-ui/utils/useMergedRefs';\nimport { useNativeHostFocusRef } from '../../internals/NativeHardwareKeyScope.native';",
    );
    // Upstream's popup has tabIndex -1: a ref can focus it, and Tab skips it.
    after(
      find("const interactionProps = useFilterDropdownPopup(orientation, 'Menu');"),
      "\n  const popupRef = useMergedRefs(forwardedRef, useNativeHostFocusRef(true, true));",
    );
    // Grouping the searchable popup into one UIKit element hides its editor and results.
    replace(
      '<MenuPopupPlain {...popupProps} role="dialog" initialFocus={initialFocus} ref={forwardedRef} />',
      '<MenuPopupPlain accessible={Platform.OS === "ios" ? false : undefined} {...popupProps} role="dialog" initialFocus={initialFocus} ref={popupRef} />',
    );
    return root.commitEdits(edits);
  },
});
