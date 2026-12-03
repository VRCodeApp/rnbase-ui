import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, after, find, from, method } = createComboboxesEdits(root, file);
    after(
      from("react"),
      "\nimport { focusNativeOverlayTarget } from '../../utils/popups/focus/FloatingFocusManager.native';\nimport { nativeComboboxKeyEvent } from '../utils/nativeCombobox.native';",
    );
    replace(
      "chipsRef.current[nextIndex]?.focus();",
      "focusNativeOverlayTarget(chipsRef.current[nextIndex]);",
    );
    after(
      find("const selectedValue = store.useState('selectedValue');"),
      `
  const inputElement = store.useState('inputElement');
  const focusInputOnMount = React.useRef(false);

  React.useLayoutEffect(() => {
    if (disabled || readOnly) {
      focusInputOnMount.current = false;
    } else if (inputElement && focusInputOnMount.current) {
      focusInputOnMount.current = false;
      inputElement.focus();
    }
  }, [disabled, inputElement, readOnly]);`,
    );
    replace(
      "ReactDOM.flushSync(() => { store.setOpen(true, createChangeEventDetails(REASONS.listNavigation, event.nativeEvent)); });",
      `const details = createChangeEventDetails(REASONS.listNavigation, event.nativeEvent);
      store.setOpen(true, details);
      focusInputOnMount.current = !details.isCanceled && store.context.inputRef.current == null;`,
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
        onBlur() {
          focusInputOnMount.current = false;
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
