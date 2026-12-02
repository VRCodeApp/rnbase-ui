import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createComboboxesEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, find, after, from, pair } = createComboboxesEdits(root, file);
    after(
      from("react"),
      "\nimport { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';",
    );
    after(
      find("const store = useComboboxRootContext();"),
      "\n  const backdropProps = useNativeBackdropProps(store.interactions);",
    );
    edits.push(
      pair("style", "{ userSelect: 'none', WebkitUserSelect: 'none' }").replace(
        "style: NativeBackdropStyle, accessible: false, 'aria-hidden': true, ...(open ? backdropProps : undefined), pointerEvents: open ? 'auto' : 'none'",
      ),
    );
    return root.commitEdits(edits);
  },
});
