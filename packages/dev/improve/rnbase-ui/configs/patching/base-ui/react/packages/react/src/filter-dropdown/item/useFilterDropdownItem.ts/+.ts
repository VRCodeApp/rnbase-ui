import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createMenusEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, replace } = createMenusEdits(root, file);
    replace(
      "return ref.current.textContent ?? '';",
      "return ref.current.textContent ?? fromChildren;",
    );
    replace(
      "registeredTextRef.current = ref.current.textContent ?? '';",
      "registeredTextRef.current = ref.current.textContent ?? childrenTextRef.current;",
    );
    return root.commitEdits(edits);
  },
});
