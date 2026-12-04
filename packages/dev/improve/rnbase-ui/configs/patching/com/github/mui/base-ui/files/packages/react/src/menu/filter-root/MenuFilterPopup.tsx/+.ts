import { definePatch } from "#patch";
import { createMenusEdits } from "#menus";

export default definePatch({
  native: (root, file) => {
    const { edits, after, importFrom, replace } = createMenusEdits(root, file);
    after(importFrom("react"), "\nimport { Platform } from 'react-native';");
    // Grouping the searchable popup into one UIKit element hides its editor and results.
    replace(
      '<MenuPopupPlain {...popupProps} role="dialog" initialFocus={initialFocus} ref={forwardedRef} />',
      '<MenuPopupPlain accessible={Platform.OS === "ios" ? false : undefined} {...popupProps} role="dialog" initialFocus={initialFocus} ref={forwardedRef} />',
    );
    return root.commitEdits(edits);
  },
});
