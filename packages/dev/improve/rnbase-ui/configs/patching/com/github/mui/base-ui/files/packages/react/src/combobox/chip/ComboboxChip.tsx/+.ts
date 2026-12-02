import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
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
    edits.push({
      startPos: keyDown.range().start.index,
      endPos: keyDown.range().start.index,
      insertedText: `onFocus(event) {
          if (event.target === event.currentTarget && store.state.open && !store.state.inline) {
            store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));
          }
        },
        `,
    });
    after(
      keyDown.field("body").children()[0],
      "\n          event = nativeComboboxKeyEvent(event, event.key ?? event.nativeEvent.key);",
    );
    return root.commitEdits(edits);
  },
});
