import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, removeProperty, from, removeImports, method } =
      createComboboxesEdits(root, file);
    removeImports("@base-ui/utils/shadowDom");
    after(
      from("react"),
      "\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';",
    );
    replace(
      "const popupId = elementProps.id ?? (inputInsidePopup ? getComboboxPopupId(rootId) : undefined);",
      "const popupId = resolveRenderedId(componentProps, inputInsidePopup ? getComboboxPopupId(rootId) : undefined);",
    );
    replace("store.context.popupRef.current?.id || popupId", "popupId || undefined");
    replace(
      "interactionType === 'touch' ? store.context.popupRef.current : inputElement",
      "interactionType === 'touch' ? store.context.popupRef.current : (inputElement ?? store.context.popupRef.current)",
    );
    removeProperty(method("onFocus"));
    return root.commitEdits(edits);
  },
});
