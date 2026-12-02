import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createCollectionsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one } = createCollectionsEdits(root, file);
    const props = one("render ? { disabled } : EMPTY_OBJECT").parent();
    const getter = requireNode(props, "props")
      .children()
      .find((child) => child.text() === "getButtonProps");
    if (!getter) throw new Error("Native toolbar button patch is missing its props getter");
    edits.push(
      getter.replace(`(merged) => {
          const { role, ...buttonProps } = getButtonProps({
            ...merged,
            onKeyDown: disabled ? undefined : merged.onKeyDown,
          });
          const rendersComponent = React.isValidElement(render) && typeof render.type !== 'string';
          return {
            ...buttonProps,
            // The rendered control needs the logical state before it maps its own host props.
            ...(rendersComponent && disabled ? { disabled } : {}),
            ...(rendersComponent && merged.role === undefined ? {} : { role }),
          };
        }`),
    );
    return root.commitEdits(edits);
  },
});
