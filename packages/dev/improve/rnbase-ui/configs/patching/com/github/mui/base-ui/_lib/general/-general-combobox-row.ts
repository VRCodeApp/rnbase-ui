import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";

export default definePatch({
  native(root, file) {
    const { edits, after, find, kind, replace } = createComboboxesEdits(root, file);
    if (/ComboboxRowContext(?:\.native)?\.ts$/.test(file)) {
      replace("React.createContext(false)", "React.createContext<object | null>(null)");
    } else {
      after(
        find("const { render, className, style, ...elementProps } = componentProps;"),
        "\n  const row = React.useRef({}).current;",
      );
      edits.push(
        kind("jsx_attribute", (node) => node.text() === "value", "row provider value").replace(
          "value={row}",
        ),
      );
    }
    return root.commitEdits(edits);
  },
});
