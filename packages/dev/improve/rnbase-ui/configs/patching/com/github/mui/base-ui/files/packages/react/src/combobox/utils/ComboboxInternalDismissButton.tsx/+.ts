import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, one, kind, after, from, replace, removeImports } = createComboboxesEdits(
      root,
      file,
    );
    removeImports("@base-ui/utils/visuallyHidden");
    after(
      from("react"),
      "\nimport { useNativeButtonKeyboard } from '../../internals/NativeHardwareKeyScope.native';",
    );
    replace(
      "const store = useComboboxRootContext();",
      `const store = useComboboxRootContext();
    const inputElement = store.useState('inputElement');
    const popupElement = store.useState('popupElement');`,
    );
    replace(
      "const mergedRef = useMergedRefs(forwardedRef, buttonRef);",
      `const dismissRef = React.useRef<HTMLSpanElement>(null);
    const traversal =
      forwardedRef === store.context.startDismissRef
        ? { before: inputElement }
        : forwardedRef === store.context.endDismissRef
          ? { after: popupElement }
          : undefined;
    const { registration } = useNativeButtonKeyboard(dismissRef, false, true, false, traversal);
    const mergedRef = useMergedRefs(forwardedRef, buttonRef, dismissRef);`,
    );
    const dismiss = kind(
      "jsx_self_closing_element",
      (node) => node.field("name")?.text() === "span",
      "dismiss button",
    );
    const start = dismiss.range().start.index;
    edits.push({ startPos: start, endPos: start, insertedText: "<>" });
    after(dismiss, "{registration}</>");
    const style = one(
      root.findAll({
        rule: {
          pattern: {
            context: "<button style={visuallyHiddenInput} />",
            selector: "jsx_attribute",
          },
        },
      }),
      "dismiss style",
    );
    edits.push(
      style.replace(
        "focusable={false} accessible style={{ position: 'absolute', width: 1, height: 1 }}",
      ),
    );
    return root.commitEdits(edits);
  },
});
