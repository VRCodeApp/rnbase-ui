import { definePatch } from "#patch";

import { createOverlaysEdits } from "#rules/overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, findKind, importFrom, addAfter } = createOverlaysEdits(root, file);
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';",
    );
    addAfter(
      one("const open = store.useState('open');"),
      "\n  const backdropProps = useNativeBackdropProps(store);",
    );
    edits.push(
      findKind(
        "pair",
        (node) => {
          const value = node.field("value");
          const object = value?.is("as_expression")
            ? value.children().find((child) => child.is("object"))
            : value;
          return (
            node.field("key")?.text() === "style" &&
            !!object
              ?.children()
              .some((child) => child.is("pair") && child.field("key").text() === "WebkitUserSelect")
          );
        },
        "backdrop styles",
      ).replace(
        "style: NativeBackdropStyle, accessible: false, 'aria-hidden': true, ...(open ? backdropProps : undefined), pointerEvents: open ? 'auto' : 'none'",
      ),
    );
    return root.commitEdits(edits);
  },
});
