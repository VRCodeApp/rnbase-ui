import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, after, from, removeImports } = createComboboxesEdits(root, file);
    removeImports(
      "@floating-ui/utils/dom",
      "@base-ui/utils/shadowDom",
      "../../utils/popups/element",
    );
    after(
      from("../../internals/reasons"),
      "\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';",
    );
    const handler = kind(
      "function_declaration",
      (node) => node.field("name").text() === "handleInputPress",
      "input group press handler",
    );
    edits.push(
      handler
        .field("parameters")
        .replace("(event: React.MouseEvent<HTMLElement>, store: ComboboxStore, disabled: boolean)"),
    );
    edits.push(
      handler.field("body").replace(`{
  if (disabled || isNativeEventPrevented(event)) {
    return;
  }
  const input = store.context.inputRef.current;
  input?.focus();
  if (store.state.openOnInputClick) {
    store.setOpen(true, createChangeEventDetails(REASONS.inputPress, event.nativeEvent, input ?? undefined));
  }
}`),
    );
    return root.commitEdits(edits);
  },
});
