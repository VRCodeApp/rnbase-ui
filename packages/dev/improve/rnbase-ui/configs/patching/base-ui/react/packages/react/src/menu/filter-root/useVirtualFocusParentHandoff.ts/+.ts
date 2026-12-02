import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, importFrom, removeImports, after } = createMenusEdits(root, file);
    removeImports("@base-ui/utils/owner", "@base-ui/utils/shadowDom");
    after(
      importFrom("@base-ui/utils/useStableCallback"),
      "\nimport { TextInput } from 'react-native';",
    );
    replace(
      "contains(store.context.popupRef.current, activeElement(ownerDocument(focusOwner)))",
      "!TextInput.State.currentlyFocusedInput() || store.context.popupRef.current?.contains?.(TextInput.State.currentlyFocusedInput() as unknown as HTMLElement)",
    );
    return root.commitEdits(edits);
  },
});
