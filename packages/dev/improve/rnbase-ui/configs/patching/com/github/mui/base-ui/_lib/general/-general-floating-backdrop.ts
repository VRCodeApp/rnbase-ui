import { definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, findKind, importFrom, addAfter } = createOverlaysEdits(root, file);
    const presentational = file.startsWith("preview-card/");
    const hoverSensitive = file.startsWith("popover/");
    const interactive = hoverSensitive ? "open && openReason !== REASONS.triggerHover" : "open";
    addAfter(
      importFrom("../../internals/useRenderElement"),
      `\nimport { NativeBackdropStyle${presentational ? "" : ", useNativeBackdropProps"} } from '../../utils/popups/InternalBackdrop.native';`,
    );
    if (!presentational) {
      addAfter(
        one("const open = store.useState('open');"),
        "\n  const backdropProps = useNativeBackdropProps(store);",
      );
    }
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
        presentational
          ? "style: NativeBackdropStyle, accessible: false, 'aria-hidden': true, pointerEvents: 'none'"
          : `style: NativeBackdropStyle, accessible: false, 'aria-hidden': true, ...(${interactive} ? backdropProps : undefined), pointerEvents: ${interactive} ? 'auto' : 'none'`,
      ),
    );
    return root.commitEdits(edits);
  },
});
