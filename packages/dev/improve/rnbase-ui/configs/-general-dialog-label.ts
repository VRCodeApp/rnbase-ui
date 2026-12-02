import { definePatch } from "#patch";

import { createOverlaysEdits } from "#rules/overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, findKind, importFrom, addAfter } = createOverlaysEdits(root, file);
    const title = file.startsWith("dialog/title/");
    addAfter(
      importFrom("../root/DialogRootContext"),
      "\nimport { useNativeDialogLabel } from '../utils/useNativeDialogLabel.native';",
    );
    const original = findKind(
      "return_statement",
      (node) =>
        node.children().some((child) =>
          child.matches({
            rule: {
              pattern: `useRenderElement('${title ? "h2" : "p"}', componentProps, {
          ref: forwardedRef, props: [{ id }, elementProps],
        })`,
            },
          }),
        ),
      "dialog label render",
    );
    const returnKeyword = original.children().find((node) => node.is("return"))!;
    edits.push(returnKeyword.replace("const element ="));
    addAfter(
      original,
      `\n  useNativeDialogLabel(store, '${title ? "nativeTitle" : "nativeDescription"}', id, element);\n  return element;`,
    );
    return root.commitEdits(edits);
  },
});
