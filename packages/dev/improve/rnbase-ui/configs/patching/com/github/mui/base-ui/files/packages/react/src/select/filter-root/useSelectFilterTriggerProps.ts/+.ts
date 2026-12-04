import { definePatch } from "#patch";

import { createSelectsEdits } from "#selects";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, from, removeImports, after, method } = createSelectsEdits(root, file);
    removeImports("../../utils/popups/element");
    replace(
      "const positionerElement = store.useState('positionerElement');",
      "const popupId = store.useState('popupNativeId');",
    );
    replace("getFloatingFocusElement(positionerElement)?.id", "popupId || undefined");
    replace(
      "[open, positionerElement, store, focusOwnerRef, virtualPressRef, handleInputKeyDown]",
      "[open, popupId, store, focusOwnerRef, virtualPressRef, handleInputKeyDown]",
    );
    after(
      method("onKeyDown").field("body").children()[0],
      "\n        event = normalizeSelectKeyboardEvent(event);",
    );
    after(
      from("react"),
      "\nimport { normalizeSelectKeyboardEvent } from '../utils/nativeSelect.native';\nimport { relayNativeFilterTyping } from '../../internals/NativeHardwareKeyScope.native';",
    );
    replace(
      "if (isTypingKey(event)) { focusOwner.focus({ preventScroll: true }); }",
      "if (isTypingKey(event)) { relayNativeFilterTyping(event, focusOwner); }",
    );
    return root.commitEdits(edits);
  },
});
