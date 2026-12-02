import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createOverlaysEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, removeImport, callOptions } = createOverlaysEdits(root, file);
    for (const source of [
      "@floating-ui/utils/dom",
      "@base-ui/utils/useScrollLock",
      "@base-ui/utils/shadowDom",
    ]) {
      removeImport(source);
    }
    edits.push(
      callOptions("dismiss").replace(
        "{" +
          "backdropOnly: modal === true," +
          "outsidePress: () => isTopmost && !disablePointerDismissal && store.context.outsidePressEnabledRef.current," +
          "escapeKey: isTopmost," +
          "}",
      ),
    );
    replace("useScrollLock(open && modal === true, popupElement);", "");
    replace("const popupElement = store.useState('popupElement');", "");
    return root.commitEdits(edits);
  },
});
