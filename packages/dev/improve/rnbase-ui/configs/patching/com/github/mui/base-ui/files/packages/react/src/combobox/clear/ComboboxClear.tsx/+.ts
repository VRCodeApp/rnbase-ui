import { definePatch } from "#patch";

import { createComboboxesEdits } from "#comboboxes";
export default definePatch({
  native: (root, file) => {
    const { edits, after, from, pair, kind, replace, property, highlightReason } =
      createComboboxesEdits(root, file);
    highlightReason();
    after(
      from("react"),
      "\nimport { nativeComboboxBoundaryProps } from '../utils/nativeCombobox.native';",
    );
    const transitionImport = kind(
      "import_statement",
      (node) =>
        node.field("source")?.text().slice(1, -1) === "../../internals/useTransitionStatus" &&
        Boolean(node.find({ rule: { kind: "import_specifier", regex: "^useTransitionStatus$" } })),
      "useTransitionStatus value import",
    );
    edits.push(
      transitionImport.replace(
        "import { useNativeAnimatedPresence, type NativeAnimation } from '../../internals/useNativeAnimation.native';",
      ),
    );
    const rest = kind(
      "rest_pattern",
      (node) => node.text() === "...elementProps",
      "clear host props",
    );
    edits.push(rest.replace("onEnter, onExit, ...elementProps"));
    replace(
      "useTransitionStatus(visible)",
      "useNativeAnimatedPresence(visible, store.context.clearRef, onEnter, onExit)",
    );
    after(pair("ref", "store.context.clearRef"), ", enabled: !visible && onExit == null");
    replace(
      "if (disabled || readOnly) { return; }",
      "if (disabled || readOnly || (!visible && mounted && onExit != null)) { return; }",
    );
    after(
      property("keepMounted"),
      `;
  /** Starts the native entry animation when the clear button becomes visible. */
  onEnter?: NativeAnimation | undefined;
  /** Keeps the clear button mounted and visible until the native exit completes. */
  onExit?: NativeAnimation | undefined`,
    );
    after(
      pair("tabIndex", "-1"),
      ",\n        hidden: !visible && (!onExit || !mounted),\n        'aria-hidden': !visible || undefined,\n        ...nativeComboboxBoundaryProps(store)",
    );
    return root.commitEdits(edits);
  },
});
