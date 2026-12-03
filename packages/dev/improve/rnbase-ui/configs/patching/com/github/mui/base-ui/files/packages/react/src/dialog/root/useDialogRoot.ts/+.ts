import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, removeImport, callOptions, importFrom, addAfter } =
      createOverlaysEdits(root, file);
    addAfter(
      importFrom("react"),
      "\nimport { useNativeModalFocusParent } from '../../utils/popups/focus/NativeOverlayFocusContext.native';",
    );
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
          "dismissOnTouchDrag: !isDrawer && modal === false," +
          "outsidePress: () => isTopmost && !disablePointerDismissal && store.context.outsidePressEnabledRef.current," +
          "escapeKey: isTopmost," +
          "bubbles: { outsidePress: false }," +
          "}",
      ),
    );
    replace("useScrollLock(open && modal === true, popupElement);", "");
    replace("const popupElement = store.useState('popupElement');", "");
    addAfter(
      one("const open = store.useState('open');"),
      "\n  useNativeModalFocusParent(store, parentContext);",
    );
    return root.commitEdits(edits);
  },
});
