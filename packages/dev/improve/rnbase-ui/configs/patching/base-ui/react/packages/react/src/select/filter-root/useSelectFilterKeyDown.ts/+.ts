import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, replace, from, removeImports, after } = createSelectsEdits(root, file);
    removeImports("../../utils/dispatchClickWithModifiers");
    after(
      from("../../internals/reasons"),
      `
import { activateNativeSelectItem, normalizeSelectKeyboardEvent } from '../utils/nativeSelect.native';
import { dismissNativeBack } from '../../utils/popups/portal/NativeOverlayLayer.native';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';`,
    );
    after(
      find("const activeItem = store.state.highlightedItem;"),
      `
    event = normalizeSelectKeyboardEvent(event);
    if (isNativeEventPrevented(event) || event.nativeEvent?.isComposing) return;
    if (event.key === 'Escape') {
      if (dismissNativeBack(event.nativeEvent)) stopEvent(event);
      return;
    }`,
    );
    replace(
      "dispatchClickWithModifiers(activeItem!, event);",
      "if (activeItem) activateNativeSelectItem(activeItem, event);",
    );
    replace("store.state.triggerElement?.focus();", "store.state.triggerElement?.focus?.();");
    return root.commitEdits(edits);
  },
});
