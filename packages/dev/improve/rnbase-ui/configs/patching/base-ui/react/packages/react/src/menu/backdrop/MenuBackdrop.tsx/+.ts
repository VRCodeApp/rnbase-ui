import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, importFrom, after } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/useRenderElement"),
      `
import { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';`,
    );
    after(
      find("const open = store.useState('open');"),
      "\n  const backdropProps = useNativeBackdropProps(store);",
    );
    edits.push(
      kind(
        "pair",
        (node) =>
          node.field("key").text() === "style" &&
          node
            .field("value")
            .children()
            .some((child) => child.is("pair") && child.field("key").text() === "WebkitUserSelect"),
        "backdrop styles",
      ).replace(`style: NativeBackdropStyle,
        pointerEvents: open && lastOpenChangeReason !== REASONS.triggerHover ? 'auto' : 'none',
        ...(open ? backdropProps : undefined)`),
    );
    return root.commitEdits(edits);
  },
});
