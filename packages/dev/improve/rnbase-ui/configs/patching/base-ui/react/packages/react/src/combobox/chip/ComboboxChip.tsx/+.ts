import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, from, method } = createComboboxesEdits(root, file);
    after(
      from("react"),
      "\nimport { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';\nimport { nativeComboboxKeyEvent } from '../utils/nativeCombobox.native';",
    );
    replace(
      "chipsRef.current[nextIndex]?.focus();",
      "focusNativeOverlayTarget(chipsRef.current[nextIndex]);",
    );
    const keyDown = method("onKeyDown");
    after(
      keyDown.field("body").children()[0],
      "\n          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);",
    );
    return root.commitEdits(edits);
  },
});
