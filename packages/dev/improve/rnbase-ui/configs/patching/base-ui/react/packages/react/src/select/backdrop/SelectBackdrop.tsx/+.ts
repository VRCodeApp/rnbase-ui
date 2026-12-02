import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createSelectsEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, from, after, pair } = createSelectsEdits(root, file);
    after(
      from("react"),
      "\nimport { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';",
    );
    after(
      find("const store = useSelectRootContext();"),
      "\n  const backdropProps = useNativeBackdropProps(store);",
    );
    edits.push(
      pair("style", "{ userSelect: 'none', WebkitUserSelect: 'none' }").replace(
        "style: NativeBackdropStyle, 'aria-hidden': true, ...(open ? backdropProps : undefined), pointerEvents: open ? 'auto' : 'none'",
      ),
    );
    return root.commitEdits(edits);
  },
});
