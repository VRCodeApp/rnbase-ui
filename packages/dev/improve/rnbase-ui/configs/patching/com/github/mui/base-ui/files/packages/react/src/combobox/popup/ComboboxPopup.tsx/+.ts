import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, find, from, removeImports, method, kind } =
      createComboboxesEdits(root, file);
    removeImports("@base-ui/utils/shadowDom");
    after(
      from("react"),
      `
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { nativeComboboxContains } from '../utils/nativeCombobox.native';`,
    );
    after(
      find("const inputElement = store.useState('inputElement');"),
      `
  const blurFrame = useAnimationFrame();
  useIsoLayoutEffect(() => () => blurFrame.cancel(), [blurFrame, open]);`,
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
    edits.push(
      method("onFocus").replace(`onFocus() {
          blurFrame.cancel();
        },
        onBlur(event) {
          // A bubbling editor blur does not establish that the popup itself lost focus.
          if (event.target == null || event.target !== event.currentTarget ||
            !inputInsidePopup || !store.select('open')) {
            return;
          }
          const target = (event.relatedTarget ?? event.nativeEvent.relatedTarget) as Element | null;
          if (target && (target === store.state.triggerElement ||
            target === store.context.inputRef.current ||
            nativeComboboxContains(store.state.positionerElement, target))) {
            return;
          }
          const details = createChangeEventDetails(REASONS.focusOut, event.nativeEvent);
          const close = () => {
            if (store.select('open')) store.setOpen(false, details);
          };
          if (target) {
            close();
          } else {
            // Fabric omits relatedTarget. A focus event inside the popup can cancel the exit.
            blurFrame.request(close);
          }
        }`),
    );
    after(
      kind(
        "jsx_attribute",
        (node) => node.text() === "returnFocus={resolvedFinalFocus}",
        "popup return-focus prop",
      ),
      "\n      preserveFocusOnFocusOut={finalFocus == null}",
    );
    return root.commitEdits(edits);
  },
});
