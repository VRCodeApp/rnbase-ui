import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, kind, find, from, after, pair } = createSelectsEdits(root, file);
    after(
      from("react"),
      `
import type { TextInputKeyPressEvent, TextInputSubmitEditingEvent } from 'react-native';
import { nativeKeyboardEvent } from '../../internals/nativeKeyboardEvent.native';
import { normalizeSelectKeyboardEvent } from '../utils/nativeSelect.native';`,
    );
    edits.push(
      from("../../filter-dropdown/root/FilterDropdownRootContext").replace(
        "import { useFilterDropdownRootContext, useFilterDropdownValueContext } from '../../filter-dropdown/root/FilterDropdownRootContext';",
      ),
    );
    after(
      find("const value = useFilterDropdownValueContext();"),
      "\n  const { setKeyboardModality } = useFilterDropdownRootContext();",
    );
    edits.push(
      pair("onKeyDown", "handleKeyDown").replace(`onKeyDown: handleKeyDown,
      submitBehavior: 'submit',
      onSubmitEditing(event: TextInputSubmitEditingEvent) {
        setKeyboardModality(true);
        inputProps.onKeyDown?.(nativeKeyboardEvent(event, 'Enter'));
      },
      onKeyPress(event: TextInputKeyPressEvent) {
        const key = event.nativeEvent.key;
        // The native return key emits submitEditing as well.
        if (key !== 'Enter') {
          setKeyboardModality(true);
          inputProps.onKeyDown?.(nativeKeyboardEvent(event, key));
        }
      }`),
    );
    const input = kind(
      "jsx_self_closing_element",
      (node) => node.field("name")?.text() === "FilterDropdownInput",
      "filter dropdown input",
    );
    const fields = one(
      input.children().filter((node) => node.kind() === "jsx_expression"),
      "input props spread",
    );
    after(
      fields,
      "\n      onKeyDown={(event) => inputProps.onKeyDown?.(normalizeSelectKeyboardEvent(event))}",
    );
    return root.commitEdits(edits);
  },
});
